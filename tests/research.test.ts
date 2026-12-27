import { afterAll, describe, expect, it, vi } from 'vite-plus/test'

import { useAnalysisState } from '../src/hooks/useAnalysis'
import { useNav } from '../src/hooks/useNav'
import { adjust } from '../src/lib/calculates/adjust'
import { pearsonAnalysis } from '../src/lib/calculates/analysisReports'
import {
  mcnemarReport,
  partialAnalysis,
  shapiroReport,
  compareCorrelations,
} from '../src/lib/calculates/associations'
import { crossReport, spearmanAnalysis } from '../src/lib/calculates/categoricalReports'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { logisticReport } from '../src/lib/calculates/logistic'
import { itemReport, kappaReport, iccReport } from '../src/lib/calculates/measurement'
import { powerReport } from '../src/lib/calculates/power'
import { closeIdleR } from '../src/lib/calculates/r/runtime'
import { repeatedAnalysis, welchAnalysis } from '../src/lib/calculates/robustAnova'
import { rocReport } from '../src/lib/calculates/roc'
import { LinearRegressionStandard } from '../src/lib/statistics'
import { Funcs } from '../src/tools/enum'
import { executeTool } from '../src/tools/executeTool'

vi.mock('../src/hooks/useStates', () => ({ useStates: { getState: () => ({ disabled: false }) } }))
vi.mock('webr', async (original) => {
  const w = await original<typeof import('webr')>()
  return {
    ...w,
    WebR: class extends w.WebR {
      constructor(opts: ConstructorParameters<typeof w.WebR>[0]) {
        super({ ...opts, channelType: w.ChannelType.PostMessage })
      }
    },
  }
})
const signal = new AbortController().signal
afterAll(closeIdleR)
const data = Array.from({ length: 60 }, (_, i) => {
  const g = i % 3,
    x = Math.sin(i * 0.31) + i / 30
  return {
    x,
    g,
    y: 0.4 * x + Math.cos(i * 0.71) + (g + 1) * 0.23,
    z: Math.sin(i * 1.2) + x / 8,
    d: Number(i % 5 < 2),
    category: i % 4,
  }
})
const pairs = Array.from({ length: 71 }, (_, i) => ({
  a: Number(i >= 27),
  b: Number((i >= 20 && i < 27) || i >= 40),
}))

describe('统计方法与分析报告', () => {
  it('HC3、Cook 距离与本机 R 矩阵公式一致', () => {
    const fit = new LinearRegressionStandard(
      data.map(({ x, z }) => [x, z]),
      data.map(({ y }) => y),
    )
    const d = fit.diagnostics()
    ;[0.16104759327, 0.128672756153, 0.139576585147].forEach((v, i) =>
      expect(d?.errors[i]).toBeCloseTo(v, 10),
    )
    expect(d?.observations[44].cook).toBeCloseTo(0.0845603488615, 10)
  })
  it('控制相关矩阵的多重比较族', () => {
    const ps = [0.04, 0.01, 0.6, 0.04]
    expect(adjust(ps, 'holm')).toEqual([0.12, 0.04, 0.6, 0.12])
    expect(adjust(ps, 'BH')[0]).toBeCloseTo(0.053333333)
    expect(adjust(ps, 'bonferroni')).toEqual([0.16, 0.04, 1, 0.16])
    expect(
      pearsonAnalysis(data, { variable: ['x', 'y', 'z'], alpha: 0.05, correction: 'holm' }).report,
    ).toContain('Holm p')
    expect(
      spearmanAnalysis(data, { variables: ['x', 'y', 'z'], correction: 'BH' }).report,
    ).toContain('Benjamini–Hochberg p')
    expect(compareCorrelations(data, { x: 'x', y: 'y', group: 'd' })).toContain('Fisher z')
  })
  it('校正题总相关、反向题、删除后信度及同分边界', () => {
    const opts = { variables: ['a', 'b', 'c'], reverse: ['b'], lower: 1, upper: 5 }
    const items = [1, 2, 3, 3, 4, 5].map((a, i) => ({ a, b: 6 - a, c: i < 4 ? 1 : 3 }))
    const report = itemReport(items, opts)
    expect(itemReport(items.toReversed(), opts)).toBe(report)
    expect(report).toContain('反向')
    expect(report).toContain('CITC')
    expect(report).toContain('1.000')
    expect(items[0].b).toBe(5)
    expect(() => itemReport(items, { ...opts, upper: 4 })).toThrow('范围')
  })
  it('配对分类一致性和独立分类优势比', () => {
    const report = kappaReport(pairs, { variables: ['a', 'b'], weight: 'none' })
    expect(report).toContain('.718')
    expect(crossReport(pairs, { row: 'a', column: 'b' })).toContain('6.813')
    expect(kappaReport(pairs, { variables: ['a', 'b'], weight: 'quadratic' })).toContain('二次加权')
    expect(() =>
      kappaReport([{ a: 'x', b: 'y' }], { variables: ['a', 'b'], weight: 'linear' }),
    ).toThrow('数值')
  })
  it('ROC 对同分给一半权重，可反转方向或指定阈值', () => {
    const obs = [1, 2, 2, 3].map((s, i) => ({ s, y: Number(i > 1) }))
    const opts = { score: 's', y: 'y' }
    const result = rocReport(obs, { ...opts, direction: 'high', cutoff: 2 })
    expect(result.report).toContain('.875')
    expect(result.chart.series[0].data).toEqual([
      [0, 0],
      [0, 0.5],
      [0.5, 1],
      [1, 1],
    ])
    expect(rocReport(obs, { ...opts, direction: 'low' }).report).toContain('.125')
  })
  it('复核 GG、HF 和 Holm 配对比较', async () => {
    const rows = Array.from({ length: 16 }, (_, i) => {
      const [s, a, b, c] = [1, 2, 4, 8].map((h) => (i & h ? 1 : -1))
      return {
        a: 48 + 2 * s + 4 * a + c,
        b: 50 + 2 * s - 4 * a + c,
        c: 50 + 2 * s + b - c,
        d: 52 + 2 * s - b - c,
      }
    })
    const result = await repeatedAnalysis(rows, { value: ['a', 'b', 'c', 'd'] }, signal)
    for (const v of ['.034*', '.126', '.079', '.075', '20.747', '22.175', 'Holm'])
      expect(result).toContain(v)
    expect(await repeatedAnalysis(rows, { value: ['a', 'b'] }, signal)).not.toContain('Mauchly')
  }, 30000)
  it('Welch 和 Games–Howell 按组间不等方差计算', async () => {
    const result = await welchAnalysis(data, { value: 'y', group: 'g' }, signal)
    expect(result).toContain('37.996')
    expect(result).toContain('1.591')
    expect(result).toContain('Games–Howell')
    expect(result).not.toContain('—')
    await expect(welchAnalysis(pairs, { value: 'a', group: 'b' }, signal)).resolves.toContain(
      'Welch',
    )
  })
  it('极小自由度的两组比较等价于 Welch t 检验，三组标明可计算范围', async () => {
    const rows = [0, 100, 1, 2, 3, 4].map((y, i) => ({ y, g: Math.floor(i / 2) }))
    const opts = { value: 'y', group: 'g' }
    expect(await welchAnalysis(rows.slice(0, 4), opts, signal)).not.toContain('—')
    expect(await welchAnalysis(rows, opts, signal)).toContain('自由度小于 2')
  })
  it('测量列等于逐人均值时，改变列顺序也应识别协方差矩阵奇异', async () => {
    const singular = data.map(({ x, y }) => ({ x, y, z: 2 * x - y }))
    for (const value of [
      ['x', 'y', 'z'],
      ['z', 'x', 'y'],
      ['y', 'z', 'x'],
    ]) {
      expect(await repeatedAnalysis(singular, { value }, signal)).toContain('协方差矩阵奇异')
    }
  })
  it('ANCOVA 使用共同斜率模型的残差项，MANCOVA 先控制协变量', async () => {
    const conf = { group: 'g', controls: ['x'] }
    const one = await ancovaReport(data, { ...conf, value: 'y', correction: 'holm' }, signal)
    expect(one).toContain('1.651')
    expect(one).toContain('.984')
    expect(one).toContain('共同取值范围')
    const multi = await manovaReport(data, { ...conf, variables: ['y', 'z'] }, signal)
    expect(multi).toContain('.813')
    expect(multi).toContain('112')
  })
  it('偏相关自由度、正态性与 McNemar', async () => {
    const r = (await partialAnalysis(data, { variables: ['x', 'y'], controls: ['z'] }, signal))
      .report
    expect(r).toContain('.346')
    expect(r).toContain('df = 57')
    expect(await shapiroReport(data, { variables: ['y'] }, signal)).toContain('.979')
    expect(mcnemarReport(pairs, { variables: ['a', 'b'] }, signal)).toContain('.264')
  })
  it('二元 Logistic 自动编码参照组，拒绝分离', async () => {
    const v = { kind: 'binary' as const, y: 'd', x: ['x', 'y'], factor: 'g' }
    const fit = await logisticReport(data, v, signal)
    expect(fit).toContain('-.160')
    expect(fit).toContain('-.047')
    expect(await logisticReport(data, { ...v, event: '0', reference: '2' }, signal)).toContain(
      '事件为 0',
    )
    await expect(
      logisticReport(
        data.map((r) => ({ ...r, d: Number(r.x > 1) })),
        v,
        signal,
      ),
    ).rejects.toThrow('分离')
  })
  it('无需导入数据即可使用检验力工具，事前人数向上取整', async () => {
    const opts = {
      kind: 'independent' as const,
      mode: 'size' as const,
      effect: 0.5,
      target: 0.8,
      alpha: 0.05,
      loss: 10,
    }
    const result = await executeTool(
      {
        type: 'function',
        id: 'a',
        function: { name: Funcs.POWER, arguments: JSON.stringify(opts) },
      },
      signal,
      () => Promise.resolve(false),
    )
    expect(useNav.getState().activeToolsViewSubPage).toContain('检验力')
    expect(useAnalysisState.getState().report).toContain('64 | 128')
    expect(result.content).toContain('144 人')
    expect(
      await powerReport([], { ...opts, kind: 'anova', groups: 3, effect: 0.25 }, signal),
    ).toContain('53 | 159')
    expect(await powerReport([], { ...opts, kind: 'correlation', effect: 0.3 }, signal)).toContain(
      '85',
    )
    expect(
      await powerReport(
        [],
        { ...opts, kind: 'regression', tested: 1, predictors: 1, effect: 0.15 },
        signal,
      ),
    ).toContain('55')
    expect(
      await powerReport([], { ...opts, kind: 'paired', mode: 'sensitivity', number: 34 }, signal),
    ).toContain('0.49')
  })
})
it('组内相关六种模型不需要加载 psych', () => {
  const icc = iccReport(data, { variables: ['x', 'y', 'z'] }, signal)
  expect(icc).toContain('ICC(3,k)')
  expect(icc).not.toContain('NaN')
})
it.runIf(process.env.TEST_WEBR_PACKAGES === '1')(
  '真实 MASS、nnet 包与运行时兼容',
  async () => {
    for (const kind of ['ordinal', 'multinomial'] as const) {
      const out = await logisticReport(data, { kind, y: 'category', x: ['x', 'y'] }, signal)
      expect(out).toContain('似然比')
      expect(out).not.toContain('NaN')
    }
  },
  180000,
)
