import { describe, it, expect, vi } from 'vite-plus/test'

import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { rankData } from './fixtures/rankData'
vi.mock(import('../src/lib/calculates/runBootstrap'), () => import('./fixtures/bootstrap'))

const signal = new AbortController().signal
const sample = Array.from({ length: 160 }, (_, i) => {
  const x = Math.sin(i * 0.73),
    z = Math.cos(i * 0.31)
  const a = 0.85 * x + 0.25 * z + Math.cos(i * 0.4),
    b = 0.5 * a + 0.45 * x + Math.sin(i * 0.27)
  return { x, z, a, b, y: 0.6 * b + 0.5 * a - 0.3 * x + Math.cos(i * 0.7), g: i % 2 }
})
describe('中介分析报告和参数校验', () => {
  it('简单中介逐路径报告自由度和区间，明确排除样本及间接效应的推断方法', () => {
    const { report, tables } = buildMediationReport({
      x: 'x',
      m: 'a',
      y: 'y',
      B: 100,
      N: sample.length,
      total: sample.length + 3,
      xData: sample.map((r) => r.x),
      mData: sample.map((r) => r.a),
      yData: sample.map((r) => r.y),
    })
    expect(report).toContain('因缺失排除 3 条')
    expect(report).toContain('逐项 Bootstrap 百分位区间')
    expect(report).toContain('df = 158')
    expect(report).toContain('df = 157')
    expect(report).toContain('间接效应 ab 仅用区间推断')
    expect(tables[0].rows[4].slice(2, 4)).toEqual(['—', '—'])
  })
  it('中介模型检查组内常数和重复控制变量', async () => {
    const options = {
      x: 'a',
      y: 'b',
      mediators: ['x'],
      controls: ['a'],
      model: 'parallel' as const,
      B: 100,
      seed: 19,
    }
    await expect(multipleMediationAnalysis(rankData, options, signal)).rejects.toThrow('重复')
    await expect(
      multipleMediationAnalysis(
        rankData.map((r) => ({ ...r, z: 1 })),
        { ...options, controls: ['z'] },
        signal,
      ),
    ).rejects.toThrow('变异')
  })
  it('重复运行链式、并行和分组中介，随机种子复现区间', async () => {
    const cfg = {
      x: 'x',
      y: 'y',
      controls: ['z'],
      mediators: ['a', 'b'],
      model: 'serial' as const,
      group: 'g',
      B: 150,
      seed: 2026,
    }
    const first = (await multipleMediationAnalysis(sample, cfg, signal)).report
    expect(first).toContain('x → a → b → y')
    expect(first).toContain('组间效应差异')
    expect(first).toContain('z → b')
    expect(first).not.toMatch(/undefined|NaN/)
    expect((await multipleMediationAnalysis(sample, cfg, signal)).report).toEqual(first)
    const parallel = (
      await multipleMediationAnalysis(sample, { ...cfg, model: 'parallel' }, signal)
    ).report
    expect(parallel).not.toContain('x → a → b → y')
    expect(parallel).toContain('x → a → y')
  })

  it('按完整行取数，组内常数、共线、完全拟合和内存上限均有提示', async () => {
    const job = {
      x: 'x',
      y: 'y',
      mediators: ['a', 'b'],
      controls: ['z'],
      model: 'serial' as const,
      B: 100,
      seed: 42,
    }
    const run = (d: typeof sample) => multipleMediationAnalysis(d, job, signal)
    const result = await run(sample)
    expect(result.tables.map((t) => t.id)).toEqual(['paths-1', 'effects-1'])
    expect((await multipleMediationAnalysis([...sample, { x: 3 }], job, signal)).tables).toEqual(
      result.tables,
    )
    await expect(run(sample.map((d) => ({ ...d, b: d.a * 2 })))).rejects.toThrow('共线')
    await expect(run(sample.map((d) => ({ ...d, y: d.b - 2 * d.x })))).rejects.toThrow('完全拟合')
    const many = Array.from({ length: 8 }, (_, i) => 'm' + i)
    const wide = sample.map((r) => ({
      ...r,
      ...Object.fromEntries(many.map((k, i) => [k, r.x + i])),
    }))
    await expect(
      multipleMediationAnalysis(wide, { ...job, B: 100000, mediators: many }, signal),
    ).rejects.toThrow('重抽样结果过大')
    await expect(
      multipleMediationAnalysis(wide, { ...job, mediators: [...many, 'x'] }, signal),
    ).rejects.toThrow('八个')
  })
  it('稀疏调节变量使九成门槛生效，取消后能重新计算', async () => {
    const job = {
      x: 'x',
      y: 'y',
      m: 'a',
      w: 'g',
      stage: 'first' as const,
      kind: 'categorical' as const,
      B: 100,
      seed: 42,
    }
    await expect(
      conditionalAnalysis(
        sample.map((d, i) => ({ ...d, g: Number(i < 2) })),
        job,
        signal,
      ),
    ).rejects.toThrow('90%')
    await expect(conditionalAnalysis(sample, job, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    })
    const result = await conditionalAnalysis(sample, job, signal)
    expect(result.tables.map((t) => t.id)).toEqual([
      'regression-M',
      'regression-Y',
      'levels',
      'index',
    ])
    expect(result.report).toContain('100 / 100')
    expect(result.report).toContain('第 1 组减第 0 组')
    expect(result.report).not.toContain('线性变化')
  })
})
