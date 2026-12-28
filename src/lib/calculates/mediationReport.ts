import * as pub from '../publication/table'
import { generator } from '../random'
import { SimpleMediationModel } from '../statistics/mediation/simple'
import { reportLabel } from './reportLabel'

export type MediationInput = {
  x: string
  m: string
  y: string
  B: number
  seed?: number
  N: number
  xData: number[]
  mData: number[]
  yData: number[]
}
function path(name: string, b: number, t: number, p: number, ci: number[]) {
  return [name, pub.estimate(b), pub.value(t, p), pub.probability(p), pub.bounds(ci[0], ci[1])]
}
export function buildMediationReport(config: MediationInput) {
  const { B, N, xData, mData, yData } = config
  const [x, m, y] = [config.x, config.m, config.y].map(reportLabel)
  const model = new SimpleMediationModel(xData, mData, yData)
  const seed = config.seed ?? 2026
  const bs = model.bootstrap(B, 0.05, generator(seed))
  const es = model.effectSize
  const includeZero = bs.ab[0] <= 0 && bs.ab[1] >= 0
  const opposing = model.cPrime * model.ab < 0
  const unstable = bs.c[0] <= 0 && bs.c[1] >= 0
  const caution =
    opposing || unstable
      ? `> ${opposing ? '直接效应与间接效应方向相反。' : ''}${unstable ? '总效应的置信区间包含零。' : ''}已省略中介占比 ab/c。`
      : ''
  const sample = '完整记录。X = ' + config.x + '，M = ' + config.m + '，Y = ' + config.y + '。'
  const method = 'Bootstrap 百分位法，有效抽样 ' + B + ' 次，种子 ' + seed + '。'
  const tables: pub.ResultTable[] = [
    {
      id: 'effects',
      title: '简单中介效应模型',
      sample,
      n: N,
      confidence: 95,
      headers: ['参数', '值', '统计量 (t)', '显著性 (p)', '95%置信区间'],
      rows: [
        path('c (总效应)', model.c, model.cT, model.cP, bs.c),
        path('c′ (直接效应)', model.cPrime, model.cPrimeT, model.cPrimeP, bs.cPrime),
        path('a (X → M)', model.a, model.aT, model.aP, bs.a),
        path('b (M → Y，控制 X)', model.b, model.bT, model.bP, bs.b),
        ['ab (间接效应)', pub.estimate(model.ab), '-', '-', pub.bounds(bs.ab[0], bs.ab[1])],
      ],
      notes: [method, '间接效应区间' + (includeZero ? '包含零。' : '不包含零。')],
    },
    {
      id: 'sizes',
      title: '中介效应的效应量',
      sample,
      n: N,
      headers: ['方法', '结果'],
      rows: [
        [
          'Pₘ = ab / c (中介效应占总效应的比例)',
          opposing || unstable || !Number.isFinite(es.PM) ? '—' : pub.value(es.PM),
        ],
        ["Rₘ = ab / c' (中介效应与直接效应之比)", Number.isFinite(es.RM) ? pub.value(es.RM) : '—'],
        ['v² = a²b²', pub.value(es.v2)],
        ['标准化的 ab', pub.value(es.standarizedAB())],
      ],
      notes: caution ? [method, caution.slice(2)] : [method],
    },
  ]
  const report = `
## 简单中介分析

X = “${x}”，M = “${m}”，Y = “${y}”，样本量为 ${N}。${method}间接效应的 95% 区间${includeZero ? '包含零' : '不包含零'}。

${pub.tableMarkdown(tables[0])}

### 效应量

${caution}

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}
