import { WelchTTest } from 'psychpen/tests'
import { describe, expect, it, vi } from 'vite-plus/test'

import { buildMediationReport, type MediationInput } from '../src/lib/calculates/mediationReport'
import type { WorkerReply } from '../src/lib/calculates/task'
import {
  ksReport,
  kurtosisReport,
  leveneReport,
  mediationAnalysis,
  oneLinearAnalysis,
} from '../src/lib/calculates/testReports'
import { tTestReport } from '../src/lib/calculates/tTest'
import { sheetText } from '../src/lib/publication/book'
import { reportHTML } from '../src/lib/reportMarkdown'
import type { DataRow } from '../src/types'

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
const m = [3, 1, 7, 8, 6, 17, 8, 12]
const rows: DataRow[] = [
  ...x.map((v, i) => ({ x: v, y: y[i], m: m[i] })),
  { x: 18, m: 20 },
  { y: 19 },
  { y: 20 },
]

const grouped: DataRow[] = [
  ...[10, 12, 18, 19, 21].map((v) => ({ score: v, group: 10 })),
  ...[1, 2, 3, 4, 5].map((v) => ({ score: v, group: 2 })),
  { score: 100 },
  { group: 2 },
]
const byGroup = { type: 'independent', variable: 'score', group: 'group' } as const

describe('手动提交与助手共用的统计报告', () => {
  it.each([ksReport, kurtosisReport, leveneReport])(
    '%s 按列独立删除缺失值，按组忽略无效记录',
    (report) => {
      const { report: columns } = report(rows, { type: 'paired', variables: ['y', 'x'] })
      expect(columns).toContain('各列分别排除缺失值')
      expect(columns).toContain('| y | 10 |')
      expect(columns).toContain('| x | 9 |')
      expect(columns.indexOf('| y |')).toBeLessThan(columns.indexOf('| x |'))
      const { report: result } = report(grouped, byGroup)
      expect(result).toContain('| 2 | 5 |')
      expect(result).toContain('| 10 | 5 |')
      expect(result.indexOf('| 2 |')).toBeLessThan(result.indexOf('| 10 |'))
      expect(result).not.toMatch(/NaN|Infinity|undefined/)
      const html = reportHTML(result)
      expect(html.match(/<table>/g)).toHaveLength(report === leveneReport ? 2 : 1)
      expect(() => report(rows, { type: 'paired', variables: ['x', 'x'] })).toThrow('重复')
      expect(() => report(rows, { type: 'independent', variable: 'x', group: 'x' })).toThrow('不同')
    },
  )

  it('Levene 依据所选中心计算离差并拒绝不可估计的检验', () => {
    const median = leveneReport(grouped, { ...byGroup, center: 'median' })
    expect(median.report).toContain('| 1, 8 | 2.40')
    expect(sheetText(median.tables[0], true).split('\n')[1]).toMatch(/^1\t8\t/)
    expect(leveneReport(grouped, { ...byGroup, center: 'mean' }).report).toContain('| 1, 8 | 12.25')
    expect(() => leveneReport(grouped.slice(0, 5), byGroup)).toThrow('两个')
    expect(() =>
      leveneReport(
        [
          { a: 1, b: 4 },
          { a: 1, b: 4 },
          { a: 1, b: 4 },
        ],
        { type: 'paired', variables: ['a', 'b'] },
      ),
    ).toThrow('变异')
  })

  it.each(['mean', 'median'] as const)(
    'Levene 使用 %s 时不能将舍入误差报告为显著差异',
    (center) => {
      const options = { type: 'paired' as const, variables: ['x', 'y'], center }
      for (const offset of [0, 1e10, -1e10]) {
        const a = { x: offset + 0.1, y: offset + 0.2 }
        const b = { x: offset + 0.2, y: offset + 0.4 }
        for (const sample of [
          [a, b],
          [a, a, a, b, b, b],
        ]) {
          expect(() => leveneReport(sample, options)).toThrow('绝对离差缺少变异')
        }
        const separate = [a, b].flatMap(({ x: first, y: second }) => [
          { score: first, group: 'A' },
          { score: second, group: 'B' },
        ])
        expect(() => leveneReport(separate, { ...byGroup, center })).toThrow('绝对离差缺少变异')
      }
    },
  )

  it('四种 t 检验区分有效记录和配对记录并沿用分组顺序', () => {
    const options = { alpha: 0.05, alternative: 'less', expect: 0 } as const
    const { report: one } = tTestReport(rows, { ...options, kind: 'one', variable: 'x' })
    expect(one).toContain('| 9 | 8 |')
    const { report: paired } = tTestReport(rows, {
      ...options,
      kind: 'paired',
      variable1: 'x',
      variable2: 'y',
    })
    expect(paired).toContain('纳入 8 条完整记录，因缺失排除 3 条')
    expect(paired).toContain('均值差按“x”减“y”计算')
    expect(paired.match(/\| 8 \| 7 \|/g)).toHaveLength(2)
    for (const kind of ['independent', 'welch'] as const) {
      const { report } = tTestReport(grouped, {
        ...options,
        kind,
        dataVar: 'score',
        groupVar: 'group',
      })
      expect(report).toContain('均值差按“2”减“10”计算')
      expect(report).toContain('纳入 10 条完整记录，因缺失排除 2 条')
      expect(report).toContain('左尾')
      expect(report).toContain('(−∞,')
    }
  })

  it('Welch 检验复制原始自由度、显著性和单侧区间端点', () => {
    const { tables } = tTestReport(grouped, {
      kind: 'welch',
      alpha: 0.05,
      alternative: 'less',
      expect: 0,
      dataVar: 'score',
      groupVar: 'group',
    })
    const test = new WelchTTest([1, 2, 3, 4, 5], [10, 12, 18, 19, 21], 'less', 0, 0.05)
    const saved = JSON.parse(JSON.stringify(tables[0]))
    expect(sheetText(saved, true).split('\n')[1].split('\t')).toEqual(
      [test.meanDiff, test.df, test.t, test.p, '−∞', test.ci[1], test.cohenD, test.r2].map(String),
    )
  })

  it('一元回归只使用成对有效样本并给出模型细节', () => {
    const result = oneLinearAnalysis(rows, { x: 'x', y: 'y' }).report
    expect(result).toContain('8 条完整记录，因缺失排除 3 条')
    expect(result).toContain('<i>F</i>(1, 6) | <i>t</i>(6)')
    expect(result).toContain('| 0.370 | 0.969 |')
    expect(result).toContain('残差 (E) | 6')
    expect(() => oneLinearAnalysis(rows, { x: 'x', y: 'x' })).toThrow('相同')
    expect(() => oneLinearAnalysis(rows.slice(0, 2), { x: 'x', y: 'y' })).toThrow('三条')
    expect(() =>
      oneLinearAnalysis(
        rows.map((row) => ({ ...row, y: 1 })),
        { x: 'x', y: 'y' },
      ),
    ).toThrow('变异')
  })

  it('一元回归小斜率保留在方程和表格中，完全拟合时不推断显著性', () => {
    const values = [1.2, 1.9, 5, 4.3, 4.9].map((v, i) => ({ x: (i + 1) * 1e5, y: v }))
    const fitted = oneLinearAnalysis(values, { x: 'x', y: 'y' }).report
    expect(fitted).toContain('y = 0.52 + 0.0000098 × x')
    expect(fitted).toContain('| 9.800e-6 |')
    const perfect = oneLinearAnalysis(
      [1, 2, 3, 4, 5].map((v) => ({ x: 1e12 + v * 1e5, y: 6 - v })),
      { x: 'x', y: 'y' },
    ).report
    expect(perfect).toContain('y = 10000006 − 0.00001 × x')
    expect(perfect).toContain('模型完全拟合')
    expect(perfect).toContain('| -0.00001 | (无) | (无) | (无) |')
    expect(perfect).not.toMatch(/\*\*\*|∞|NaN/)
  })

  it('表头内的 Markdown 标记和换行不会改变报告结构', () => {
    const name = '前|测\n<i>得分</i> *A*'
    const values = x.map((value) => ({ [name]: value }))
    const { report: result, tables } = ksReport(values, { type: 'paired', variables: [name] })
    expect(sheetText(tables[0], true)).toContain('前|测 <i>得分</i> *A*\t8\t')
    const html = reportHTML(result)
    expect(html).toContain('>前|测 &lt;i&gt;得分&lt;/i&gt; *A*</td>')
    expect(html.match(/<\/td>/g)).toHaveLength(6)
  })
})

describe('中介分析 Worker', () => {
  const config = { x: 'x', m: 'm', y: 'y', B: 100 }
  it('完整行成对进入 Worker，成功时释放计算资源', async () => {
    const terminate = vi.fn()
    let input: MediationInput | undefined
    let i = 0
    const random = vi.spyOn(Math, 'random').mockImplementation(() => (i++ % x.length) / x.length)
    class TestWorker extends EventTarget {
      terminate = terminate
      postMessage(value: MediationInput) {
        input = value
        const data: WorkerReply<ReturnType<typeof buildMediationReport>> = {
          result: buildMediationReport(value),
        }
        this.dispatchEvent(new MessageEvent('message', { data }))
      }
    }
    vi.stubGlobal('Worker', TestWorker)
    try {
      const result = (await mediationAnalysis(rows, config, new AbortController().signal)).report
      expect(input).toEqual({ ...config, total: rows.length, N: 8, xData: x, mData: m, yData: y })
      expect(result).toContain('样本量为 8')
      expect(result).toContain('| 0.362 |')
      expect(terminate).toHaveBeenCalledOnce()
    } finally {
      random.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('拒绝重复变量和非法抽样次数，中断时终止 Worker', async () => {
    const controller = new AbortController()
    const { signal } = controller
    expect(() => mediationAnalysis(rows, { ...config, y: 'x' }, signal)).toThrow('相同')
    expect(() => mediationAnalysis(rows, { ...config, B: 0 }, signal)).toThrow('抽样次数')
    expect(() => mediationAnalysis(rows.slice(0, 3), config, signal)).toThrow('四行')
    const constant = rows.map((row) => ({ ...row, m: 1 }))
    expect(() => mediationAnalysis(constant, config, signal)).toThrow('变异')
    const terminate = vi.fn()
    class PendingWorker extends EventTarget {
      terminate = terminate
      postMessage = vi.fn()
    }
    vi.stubGlobal('Worker', PendingWorker)
    try {
      const pending = mediationAnalysis(rows, config, signal)
      controller.abort()
      await expect(pending).rejects.toBe(signal.reason)
      expect(terminate).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
