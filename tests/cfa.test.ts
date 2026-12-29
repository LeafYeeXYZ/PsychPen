import { describe, expect, it, vi } from 'vite-plus/test'

import { cfaReport } from '../src/lib/calculates/cfaReport'
import { rankData } from './fixtures/rankData'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
const signal = new AbortController().signal

describe('模型输入检查', () => {
  it('CFA 区分估计方法和缺失模式，拒绝未识别的单因子模型', async () => {
    const options = {
      factors: [{ name: 'a', items: ['a', 'b'] }],
      estimator: 'WLSMV' as const,
      missing: 'listwise' as const,
    }
    await expect(cfaReport(rankData, { ...options, missing: 'fiml' }, signal)).rejects.toThrow(
      '整行删除',
    )
    await expect(cfaReport(rankData, options, signal)).rejects.toThrow('3 道题')
  })
})

describe('原生验证性因素分析', () => {
  const variables = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
  let state = 21
  function noise() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296 - 0.5
  }
  const sample = Array.from({ length: 480 }, (_, i) => {
    const x = noise(),
      z = noise(),
      a = 0.85 * x + 0.25 * z + noise(),
      b = 0.5 * a + 0.45 * x + noise(),
      y = 0.6 * b + 0.5 * a - 0.3 * x + noise()
    const items = Object.fromEntries(variables.map((v, j) => [v, (j < 3 ? a : b) + noise()]))
    return { x, y, z, a, b, g: i % 2, ...items }
  })
  const factors = [
    { name: 'A', items: variables.slice(0, 3) },
    { name: 'B', items: variables.slice(3) },
  ]
  it('等载荷构造数据的 CR、AVE、HTMT 与潜均值差符合解析值', async () => {
    const fixture = Array.from({ length: 512 }, (_, i) => {
      const bit = (j: number) => (i & (1 << j) ? 1 : -1)
      const g = Number(i >= 256),
        a = bit(0),
        b = 0.5 * a + Math.sqrt(0.75) * bit(1)
      return {
        g,
        ...Object.fromEntries(
          variables.map((key, j) => [key, 0.8 * (j < 3 ? a + 0.4 * g : b) + 0.6 * bit(j + 2)]),
        ),
      }
    })
    const result = await cfaReport(
      fixture,
      { factors, group: 'g', estimator: 'ML', missing: 'listwise', invariance: 'scalar' },
      signal,
    )
    const plain = result.replaceAll(/<\/?i>/g, '')
    expect(plain).toContain('| 0 | A | .842 | .640 | .800 |')
    expect(plain).toContain('| 0 | A | B | .500 |')
    expect(plain).toContain('| 1 | A | .320 |')
  })
  it('单因子比较与测量等价性的自由度逐级变化，FIML 保留部分缺失', async () => {
    const options = {
      factors,
      estimator: 'MLR' as const,
      compare: true,
      missing: 'listwise' as const,
      group: 'g',
    }
    // Group 1 comes first and is larger, exposing labels assigned by order of appearance.
    const report = await cfaReport(sample.slice(1), options, signal)
    expect(report).toContain('0 n = 239，1 n = 240')
    for (const [label, df] of [
      ['形态等价', 16],
      ['单因子竞争模型', 18],
      ['弱等价', 20],
      ['强等价', 24],
      ['严格等价', 30],
    ] as const) {
      expect(report.split('\n').find((line) => line.startsWith('| ' + label))).toContain(
        '| ' + df + ' |',
      )
    }
    expect(report).not.toMatch(/NaN|undefined|拟合失败/)
    for (const key of ['潜均值差', '组合信度 CR', 'HTMT', '√AVE']) expect(report).toContain(key)
    const missing = sample.map((row, i) => (i % 10 ? row : { ...row, a2: undefined }))
    const fiml = await cfaReport(missing, { factors, estimator: 'MLR', missing: 'fiml' }, signal)
    expect(fiml).toContain('使用 480 条记录')
    expect(fiml).toContain('HTMT')
    expect(fiml).toContain(' | AIC | BIC |')
    expect(fiml).not.toMatch(/组别|全样本|排除 0 条/)
    expect(fiml).not.toContain('潜均值差')
    const one = await cfaReport(
      sample,
      { factors: factors.slice(0, 1), estimator: 'ML', missing: 'listwise' },
      signal,
    )
    expect(one).toContain('恰好识别')
    expect(one).not.toContain('因子间允许相关')
    expect(one).not.toContain('Delta 参数化')
  })
  it('多组 WLSMV 先检验阈值约束，二分类题联合约束，保留组序', async () => {
    const opts = { factors, group: 'g', estimator: 'WLSMV' as const, missing: 'listwise' as const }
    const ordered = sample.slice(1).map((r) => ({
      ...Object.fromEntries(
        Object.entries(r).map(([k, v]) => [
          k,
          Number(v > -0.25) + Number(v > 0) + Number(v > 0.25),
        ]),
      ),
      g: r.g,
    }))
    const single = await cfaReport(ordered, { ...opts, group: undefined }, signal)
    expect(single).toContain('总方差固定为 1（Delta 参数化）')
    const report = await cfaReport(ordered, opts, signal)
    expect(report).toContain('theta 参数化')
    expect(report).not.toContain('Delta 参数化')
    expect(report).toContain('0 n = 239，1 n = 240')
    expect(report).toContain('阈值等价')
    expect(report).toContain('| 组别 | 因子 | 题目 |')
    expect(report).not.toMatch(/AIC|BIC|三分类|排除 0 条/)
    expect(report).toContain('潜均值差')
    expect(report).toContain('HTMT')
    expect(report).toContain('强等价（阈值、载荷、截距）')
    expect(report).not.toMatch(/NaN|undefined|拟合失败/)
    expect(
      report
        .split('\n')
        .filter((l) => l.includes(' | 收敛 | '))
        .map((l) => Number(l.split('|')[4])),
    ).toEqual([16, 22, 26, 30, 36])
    const three = ordered.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.min(v, 2)])),
    )
    const threeReport = await cfaReport(three, opts, signal)
    expect(threeReport).toContain('所有题均为三分类')
    expect(threeReport).not.toContain('| 阈值等价 |')
    const binary = ordered.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v > 0)])),
    )
    await expect(cfaReport(binary, { ...opts, invariance: 'metric' }, signal)).rejects.toThrow(
      '联合约束',
    )
  })
})
