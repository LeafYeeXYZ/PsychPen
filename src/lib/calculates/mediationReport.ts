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
      ? `> ${opposing ? '直接效应与间接效应方向相反，可能相互抵消。' : ''}${unstable ? '总效应的置信区间包含零。' : ''}请优先报告间接效应及其区间，避免将 ab/c 解释为中介百分比。`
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
        path('c (x 对 y 的总效应)', model.c, model.cT, model.cP, bs.c),
        path(
          "c' (控制 m 后 x 对 y 的效应 / x 对 y 的直接效应)",
          model.cPrime,
          model.cPrimeT,
          model.cPrimeP,
          bs.cPrime,
        ),
        path('a (x 对 m 的效应)', model.a, model.aT, model.aP, bs.a),
        path('b (控制 x 后 m 对 y 的效应)', model.b, model.bT, model.bP, bs.b),
        [
          'ab (x 对 y 的中介效应)',
          pub.estimate(model.ab),
          '-',
          '-',
          pub.bounds(bs.ab[0], bs.ab[1]),
        ],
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
## 1 简单中介效应模型

以“${x}”为自变量，“${m}”为中介变量，“${y}”为因变量构建简单中介效应模型，样本量为 ${N}。置信区间通过 Bootstrap 百分位法获得，剔除共线或无变异的重抽样后，有效抽样次数为 ${B}，随机种子为 ${seed}。中介效应的置信区间${includeZero ? '包含零' : '不包含零'}，中介效应${includeZero ? '不显著' : '显著'}。

> 表 1 - 简单中介效应模型

${pub.tableMarkdown(tables[0])}

## 2 中介效应的效应量

${caution}

> 表 2 - 中介效应的效应量

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}
