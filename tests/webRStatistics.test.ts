import { afterAll, describe, expect, it, vi } from 'vite-plus/test'

import { cfaReport } from '../src/lib/calculates/cfaReport'
import { efaReport, possibleFactors } from '../src/lib/calculates/efaReport'
import { factorialReport } from '../src/lib/calculates/factorialReport'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { closeIdleR, runR } from '../src/lib/calculates/r/runtime'
import { rankReport } from '../src/lib/calculates/rankReports'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { intraclass } from '../src/lib/statistics/reliability/icc'

// 与常规浏览器一样使用 PostMessage，防止 Node 默认的共享内存通道掩盖二进制传输问题。
vi.mock('webr', async (importOriginal) => {
  const module = await importOriginal<typeof import('webr')>()
  return {
    ...module,
    WebR: class extends module.WebR {
      constructor(options: ConstructorParameters<typeof module.WebR>[0]) {
        super({ ...options, channelType: module.ChannelType.PostMessage })
      }
    },
  }
})
const signal = new AbortController().signal
afterAll(closeIdleR)

const rankData = Array.from({ length: 12 }, (_, i) => ({
  x: i < 6 ? i + 1 : i < 9 ? 4 : 6,
  g: i < 6 ? 'A' : 'B',
  g3: i % 3,
  a: i % 6,
  b: i % 3,
  c: i % 4,
}))

const cells = Array.from({ length: 25 }, (_, i) => {
  const g = Number(i > 13),
    h = i % 3
  return { g, h, y: g + h + Math.sin(i * 7), t2: g + Math.cos(i * 2), t3: 3 * g + Math.cos(i * 3) }
})

describe('webR 内置 stats', () => {
  it('独立秩和、配对符号秩处理并列组和零差记录', async () => {
    const independent = await rankReport(rankData, { value: 'x', group: 'g' }, 'mann', signal)
    expect(independent).toContain('| A | B | <i>9.000</i> | <i>.175</i>')
    const paired = await rankReport(rankData, { variables: ['a', 'b'] }, 'wilcoxon', signal)
    expect(paired).toContain('21.000')
    expect(paired).toContain('.031*')
    expect(paired).toContain('| 6 | 6 | 精确 |')
    const oneSide = await rankReport(
      rankData,
      { variables: ['a', 'b'], alternative: 'greater' },
      'wilcoxon',
      signal,
    )
    expect(oneSide).toContain('.016*')
    await expect(
      rankReport(
        rankData.map((r) => ({ ...r, b: r.a })),
        { variables: ['a', 'b'] },
        'wilcoxon',
        signal,
      ),
    ).rejects.toThrow('均为零')
  }, 20000)
  it('多组秩检验按完整样本计算，Holm 校正后的 p 与 R 一致', async () => {
    const k = await rankReport(rankData, { value: 'x', group: 'g3' }, 'kruskal', signal)
    expect(k).toContain('H(2) = <i>.507</i>')
    const f = await rankReport(
      [...rankData, { a: 0, b: 0 }],
      { variables: ['a', 'b', 'c'] },
      'friedman',
      signal,
    )
    expect(f).toContain('因缺失排除 1 条')
    expect(f).toContain('5.688')
    expect(f).toContain('| <i>.031*</i> | <i>.094</i>')
  })
  it('不平衡 2×3 组间设计使用 III 型平方和和共同误差项', async () => {
    const opt = { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' as const }
    const { report, chart } = await factorialReport(cells, opt, signal)
    expect(report).toContain('4.241')
    expect(report).toContain('15.275') // 独立按各水平调和平均样本量加权得到 15.275471623447
    expect(report).toContain('.947')
    expect(chart.categories).toEqual(['0', '1', '2'])
    expect(chart.series).toHaveLength(2)
    await expect(
      factorialReport(
        cells.filter(({ g, h }) => !g || h !== 2),
        opt,
        signal,
      ),
    ).rejects.toThrow('空单元格')
  })
  it('混合设计的球形性、时间和交互项参考多元线性模型的正交对比', async () => {
    const options = { group: 'g', variables: ['y', 't2', 't3'], correction: 'holm' as const }
    const { report } = await factorialReport(cells, options, signal)
    expect(report).toContain('69.234')
    expect(report).toContain('8.828')
    expect(report).toContain('9.971')
    expect(report).toContain('W = <i>.778</i>')
    expect(report).toContain('ε = <i>.818</i>')
    const two = await factorialReport(cells, { ...options, variables: ['y', 't2'] }, signal)
    expect(two.report).not.toContain('球形性')
  })
  it('组内没有变异或每次测量相差常数时，不把舍入误差当成可检验的效应', async () => {
    const deterministic = cells.map(({ g, h }, i) => {
      const x = (i % 4) * 0.1 + g
      return { g, h, y: 2 * g + h + (g + 1) * (h + 1), x, x2: x + 1, x3: x + 2 }
    })
    const between = await factorialReport(
      deterministic,
      { factorA: 'g', factorB: 'h', value: 'y', correction: 'holm' },
      signal,
    )
    expect(between.report).toContain('误差项缺少变异')
    expect(between.report).not.toMatch(/e\+\d+|NaN|Infinity/)
    const repeated = await factorialReport(
      deterministic,
      { group: 'g', variables: ['x', 'x2', 'x3'], correction: 'holm' },
      signal,
    )
    expect(repeated.report).toContain('误差项缺少变异')
    expect(repeated.report).toContain('W = —')
    expect(repeated.report).not.toMatch(/e\+\d+|NaN|Infinity/)
  })
  it('取消正在运行的 R 任务后可以重新初始化，数据中的缺失值不会变成零', async () => {
    const controller = new AbortController()
    const job = { columns: [[15, NaN, 8]], params: {}, failure: '计算未完成' }
    const interrupted = runR(
      { ...job, script: 'Sys.sleep(10); output <- list(v=1)' },
      controller.signal,
    )
    setTimeout(() => controller.abort(), 50)
    await expect(interrupted).rejects.toMatchObject({ name: 'AbortError' })
    const result = await runR({ ...job, script: 'output <- list(v = dat[[1]])' }, signal)
    expect(result.row('v')).toEqual([15, NaN, 8])
  }, 15000)
})

describe('模型输入检查', () => {
  it('限制 EFA 的自由度，防止空类别和重复题', async () => {
    expect(possibleFactors(3)).toEqual([1])
    expect(possibleFactors(6)).toEqual([1, 2, 3])
    const options = {
      variables: ['a', 'b', 'c'],
      extraction: 'ml' as const,
      rotation: 'none' as const,
      seed: 1,
      iterations: 10,
      ordinal: false,
    }
    await expect(efaReport(rankData, { ...options, factors: 2 }, signal)).rejects.toThrow('自由度')
    await expect(
      efaReport(rankData, { ...options, variables: ['a', 'a', 'c'] }, signal),
    ).rejects.toThrow('重复')
  })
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
})

// 常规 CI 离线运行。设置 TEST_WEBR_PACKAGES=1 时在临时 WASM 文件系统安装真实 R 包。
describe.runIf(process.env.TEST_WEBR_PACKAGES === '1')('webR 的 psych 与 lavaan 集成', () => {
  it('六类 ICC 的估计、F 检验和置信限与 psych::ICC 的方差分析法一致', async () => {
    let max = 0
    for (const k of [2, 3, 4, 6])
      for (const n of [6, 9, 18, 40, 80]) {
        const columns = Array.from({ length: k }, (_, j) =>
          Array.from(
            { length: n },
            (_row, i) => Math.sin(i * (j + 1) + n) + Math.cos(i * 0.37) * (n % 3) + j * 0.31,
          ),
        )
        const result = await runR(
          {
            columns,
            params: {},
            dependency: 'psych',
            script:
              'res <- psych::ICC(dat, lmer=FALSE, check.keys=FALSE)$results; output <- list(test=as.matrix(res[,2:8]))',
            failure: 'psych::ICC 对照失败',
          },
          signal,
        )
        const reference = result.matrix('test')
        intraclass(columns).forEach(({ icc, f, df1, df2, p, low, high }, i) => {
          const values = [icc, f, df1, df2, p, low, high]
          values.forEach((v, j) => {
            const expected = reference[i][j]
            max = Math.max(max, Math.abs(v - expected) / Math.max(1, Math.abs(expected)))
          })
        })
      }
    expect(max).toBeLessThan(1e-8)
  }, 120000)
  it('Omega 复用可取消的会话，按整行输入题目矩阵', async () => {
    const items = Array.from({ length: 150 }, (_, i) => {
      const f = Math.sin(i * 0.37)
      return {
        a: f + Math.cos(i * 0.57),
        b: f + Math.sin(i * 0.67),
        c: f + Math.cos(i * 0.83),
        d: f + Math.sin(i * 0.91),
      }
    })
    const result = await homoReliabilityReport(
      items,
      { variables: ['a', 'b', 'c', 'd'], calculateOmega: true, manualNFactors: 1 },
      signal,
    )
    expect(result).toMatch(/150 \| <i>\.\d+<\/i> \| <i>\.(79|80|81)\d<\/i>/)
  }, 120000)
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
  it('EFA 提取、旋转、模型比较与多分相关均可运行', async () => {
    const options = {
      variables,
      ordinal: false,
      extraction: 'ml' as const,
      rotation: 'geominQ' as const,
      factors: 2,
      compare: [1],
      iterations: 25,
      seed: 42,
    }
    const first = await efaReport(sample, options, signal)
    expect(first.chart.series[0].data).toHaveLength(6)
    expect(first.report).toContain('结构矩阵')
    expect(first.report).toContain('因子相关')
    expect(first.report).not.toMatch(/NaN|undefined/)
    const ordered = sample.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          Number(v > -0.25) + Number(v > 0) + Number(v > 0.25),
        ]),
      ),
    )
    const fit = await efaReport(
      ordered,
      { ...options, ordinal: true, extraction: 'minres' },
      signal,
    )
    expect(fit.report).toContain('多分相关')
    expect(fit.chart.series[1].data).toHaveLength(6)
  }, 140000)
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
  }, 160000)
  it('单因子比较与测量等价性的自由度逐级变化，FIML 保留部分缺失', async () => {
    const options = {
      factors,
      estimator: 'MLR' as const,
      compare: true,
      missing: 'listwise' as const,
      group: 'g',
    }
    // 第一条来自第 1 组，人数多于第 0 组，不能按首次出现的顺序标注载荷或样本量。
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
    expect(fiml).not.toContain('潜均值差')
    const one = await cfaReport(
      sample,
      { factors: factors.slice(0, 1), estimator: 'ML', missing: 'listwise' },
      signal,
    )
    expect(one).toContain('恰好识别')
  }, 180000)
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
    const report = await cfaReport(ordered, opts, signal)
    expect(report).toContain('0 n = 239，1 n = 240')
    expect(report).toContain('阈值等价')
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
    const binary = ordered.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Number(v > 0)])),
    )
    await expect(cfaReport(binary, { ...opts, invariance: 'metric' }, signal)).rejects.toThrow(
      '联合约束',
    )
  }, 180000)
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
  }, 140000)
})
