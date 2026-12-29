import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { estimateProfiles } from '../packages/psychpen/src/core/profiles'
import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'
import { runWorker, trackTask } from '../src/lib/calculates/task'
const rows = Array.from({ length: 180 }, (_, i) => {
  const g = Number(i > 69)
  return {
    secret: '不可传给 Worker',
    x: 1.65 * g + Math.sin(0.77 * i) + Math.cos(0.22 * i) * 0.55,
    y: 1.87 * g + Math.sin(0.55 * i) * 0.81 + Math.cos(0.13 * i) * 0.7,
  }
})
const opt = {
  variables: ['x', 'y'],
  starts: 12,
  seed: 80,
  maxClasses: 2,
  variance: 'equal' as const,
  scale: 'raw' as const,
}
describe('潜在剖面分析', () => {
  it.each([
    ['equal', 2],
    ['varying', 2],
    ['equal', 3],
    ['varying', 3],
  ] as const)('%s %i 类解的后验概率能重现拟合参数', (variance, selected) => {
    const input = profileInput(rows, { ...opt, variance, maxClasses: selected, selected })
    const { chosen } = estimateProfiles(input)
    const { k, posterior, prior, means, variances } = chosen
    const p = input.columns.length
    const pooled = new Float64Array(p)
    for (let c = 0; c < k; c++) {
      const weights = rows.map((_, i) => posterior[i * k + c])
      const count = weights.reduce((a, b) => a + b, 0)
      expect(count / rows.length).toBeCloseTo(prior[c], 12)
      input.columns.forEach((column, j) => {
        const index = c * p + j
        const mean = column.reduce((s, x, i) => s + weights[i] * x, 0) / count
        const ss = column.reduce((s, x, i) => s + weights[i] * (x - mean) ** 2, 0)
        expect(mean).toBeCloseTo(means[index], 12)
        if (variance === 'varying') expect(ss / count).toBeCloseTo(variances[index], 12)
        pooled[j] += ss / rows.length
      })
    }
    if (variance === 'equal') variances.forEach((v, i) => expect(v).toBeCloseTo(pooled[i % p], 12))
  })

  it.each([
    [
      'equal',
      -515.66202994,
      1067.67475783,
      1045.32405988,
      1045.50572987,
      0.80437968,
      60,
      0.5692712,
    ],
    ['varying', -515.1577579, 1077.0521274, 1048.3155157, 1048.5490915, 0.8237431, 57, 0.503542],
  ] as const)(
    '似然与后验匹配 R optim 的直接极大化结果 %s',
    (variance, ll, bic, aic, sabic, entropy, n, z) => {
      const fit = estimateProfiles(profileInput(rows, { ...opt, variance }))
      const model = fit.candidates[1]
      expect(model.ll).toBeCloseTo(ll, 4)
      expect(model.bic).toBeCloseTo(bic, 4)
      expect(model.aic).toBeCloseTo(aic, 4)
      expect(model.sabic).toBeCloseTo(sabic, 4)
      expect(model.entropy).toBeCloseTo(entropy, 3)
      expect(model.minCount).toBe(n)
      expect(fit.chosen.posterior[fit.order[0]]).toBeCloseTo(z, 3)
      expect(fit.bestK).toBe(2)
      expect(model.repeated).toBeGreaterThan(1)
      expect(fit.chosen.prior[0] + fit.chosen.prior[1]).toBeCloseTo(1, 8)
    },
  )
  it('确定性拟合和标准化的雅可比修正，手选模型独立于最低 BIC', () => {
    const input = profileInput(rows, opt)
    const fit = estimateProfiles(input)
    const standardized = estimateProfiles(profileInput(rows, { ...opt, scale: 'z' }))
    expect(fit.membership).toEqual(standardized.membership)
    expect(fit.candidates[1].ll).toBeCloseTo(
      standardized.candidates[1].ll -
        rows.length * fit.scales.reduce((sum, s) => sum + Math.log(s.sd), 0),
      8,
    )
    expect(estimateProfiles(profileInput(rows, opt)).chosen.posterior).toEqual(fit.chosen.posterior)
    const single = estimateProfiles(profileInput(rows, { ...opt, selected: 1 }))
    expect(single.chosen.k).toBe(1)
    expect(single.bestK).toBe(2)
    expect(single.candidates[0].parameters).toBe(4)
    expect(single.candidates[0].entropy).toBeNaN()
  })
  it('下载文件只含筛选后行号、类别及概率，按原序跳过缺失，每行后验和为 1', async () => {
    const job = profileInput([{ x: 1 }, ...rows], opt)
    expect(JSON.stringify(job)).not.toContain('secret')
    const { report, attachment, chart } = buildProfileReport(job)
    expect(report).not.toMatch(/NaN|Infinity|undefined|secret/)
    expect(report).toContain('排除 1 条')
    expect(chart.series[0].data[0]).toBeCloseTo(-0.05522, 3)
    const lines = (await attachment.text()).trim().split('\r\n')
    expect(lines.length).toBe(181)
    expect(lines[0]).toBe('筛选后行号,最可能类别,类别 1 后验概率,类别 2 后验概率')
    lines.slice(1).forEach((line, i) => {
      const [row, cls, a, b] = line.split(',').map(Number)
      expect(row).toBe(i + 2)
      expect(cls).toBe(a >= b ? 1 : 2)
      expect(a + b).toBeCloseTo(1, 11)
    })
  })
  it('退化解不会进入类别选择，缺变异和不合理参数有明确提示', () => {
    const binary = rows.map((_, i) => ({ x: i % 2, y: i % 2 }))
    const { report } = buildProfileReport(profileInput(binary, opt))
    expect(report).toContain('解退化')
    expect(report).toContain('BIC 最小的是 1 类模型')
    expect(report).not.toContain('类别 2 |')
    expect(() => buildProfileReport(profileInput(binary, { ...opt, selected: 2 }))).toThrow(
      '有效解',
    )
    expect(() => profileInput(rows, { ...opt, variables: ['x', 'x'] })).toThrow('重复')
    expect(() => profileInput(rows, { ...opt, selected: 3 })).toThrow('候选范围')
    expect(() => profileInput(rows, { ...opt, seed: -1 })).toThrow('随机种子')
    expect(() => profileInput(rows.slice(0, 8), opt)).toThrow('不足')
    expect(() =>
      estimateProfiles(
        profileInput(
          rows.map((r) => ({ ...r, y: 1 })),
          opt,
        ),
      ),
    ).toThrow('变异')
  })
})

class TestWorker extends EventTarget {
  postMessage = vi.fn()
  terminate = vi.fn()
  send(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }))
  }
}
afterEach(() => {
  vi.unstubAllGlobals()
})
describe('计算 Worker 的生命周期', () => {
  it.each([
    'abort',
    'success',
    'messageerror',
    'error',
    'post',
    'malformed',
    'empty',
    'crash',
    'pagehide',
  ] as const)('%s 时均移除进度监听并释放 Worker', async (mode) => {
    const view = new EventTarget()
    vi.stubGlobal('window', view)
    const worker = new TestWorker()
    const controller = new AbortController()
    const progress = vi.fn()
    const untrack = trackTask(controller.signal, progress)
    if (mode === 'post')
      worker.postMessage.mockImplementation(() => {
        throw new Error('clone failed')
      })
    const job = runWorker<number>(
      () => Object.assign(worker, { onerror: null, onmessage: null, onmessageerror: null }),
      {},
      controller.signal,
    )
    worker.send({ progress: '进度' })
    if (mode === 'malformed') worker.send({ report: 1 })
    if (mode === 'empty') worker.send(null)
    if (mode === 'crash') worker.dispatchEvent(new Event('error'))
    if (mode === 'pagehide') view.dispatchEvent(new Event('pagehide'))
    if (mode === 'abort') controller.abort()
    if (mode === 'success') worker.send({ result: 1 })
    if (mode === 'messageerror') worker.dispatchEvent(new Event('messageerror'))
    if (mode === 'error') worker.send({ error: '出错' })
    if (mode === 'success') await expect(job).resolves.toBe(1)
    else await expect(job).rejects.toThrow()
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    worker.send({ progress: '已停止' })
    expect(progress).toHaveBeenCalledTimes(mode === 'post' ? 0 : 1)
    untrack()
  })
})
