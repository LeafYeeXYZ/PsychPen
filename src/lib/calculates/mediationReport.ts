import { SimpleMediationModel } from 'psychpen/mediation'

import { tx } from '../locale'
import * as pub from '../publication/table'
import { generator } from '../random'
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
export function buildMediationReport(
  config: MediationInput,
  intervals?: ReturnType<SimpleMediationModel['bootstrap']>,
) {
  const { B, N, xData, mData, yData } = config
  const [x, m, y] = [config.x, config.m, config.y].map(reportLabel)
  const model = new SimpleMediationModel(xData, mData, yData)
  const seed = config.seed ?? 2026
  const bs = intervals ?? model.bootstrap(B, 0.05, generator(seed))
  const es = model.effectSize
  const includeZero = bs.ab[0] <= 0 && bs.ab[1] >= 0
  const opposing = model.cPrime * model.ab < 0
  const unstable = bs.c[0] <= 0 && bs.c[1] >= 0
  const caution =
    opposing || unstable
      ? tx(
          '> {0}{1}已省略中介占比 ab/c。',
          '> {0}{1}Proportion mediated (ab/c) omitted.',
          opposing
            ? tx(
                '直接效应与间接效应方向相反。',
                'Direct and indirect effects have opposite signs. ',
              )
            : '',
          unstable
            ? tx(
                '总效应的置信区间包含零。',
                'The confidence interval for the total effect includes zero. ',
              )
            : '',
        )
      : ''
  const sample = tx(
    '完整记录。X = {0}，M = {1}，Y = {2}。',
    'Complete cases. X = {0}, M = {1}, Y = {2}.',
    config.x,
    config.m,
    config.y,
  )
  const method = tx(
    'Bootstrap 百分位法，有效抽样 {0} 次，种子 {1}。',
    'Percentile bootstrap with {0} valid samples and seed {1}.',
    B,
    seed,
  )
  const tables: pub.ResultTable[] = [
    {
      id: 'effects',
      title: tx('简单中介效应模型', 'Simple mediation model'),
      sample,
      n: N,
      confidence: 95,
      headers: [
        tx('参数', 'Parameter'),
        tx('值', 'Value'),
        tx('统计量 (t)', 't'),
        tx('显著性 (p)', 'p'),
        tx('95%置信区间', '95% CI'),
      ],
      rows: [
        path(tx('c (总效应)', 'c (total effect)'), model.c, model.cT, model.cP, bs.c),
        path(
          tx('c′ (直接效应)', 'c′ (direct effect)'),
          model.cPrime,
          model.cPrimeT,
          model.cPrimeP,
          bs.cPrime,
        ),
        path('a (X → M)', model.a, model.aT, model.aP, bs.a),
        path(
          tx('b (M → Y，控制 X)', 'b (M → Y, adjusting for X)'),
          model.b,
          model.bT,
          model.bP,
          bs.b,
        ),
        [
          tx('ab (间接效应)', 'ab (indirect effect)'),
          pub.estimate(model.ab),
          '-',
          '-',
          pub.bounds(bs.ab[0], bs.ab[1]),
        ],
      ],
      notes: [
        method,
        tx(
          '间接效应区间{0}',
          'The indirect effect interval {0}',
          includeZero ? tx('包含零。', 'includes zero.') : tx('不包含零。', 'excludes zero.'),
        ),
      ],
    },
    {
      id: 'sizes',
      title: tx('中介效应的效应量', 'Mediation effect sizes'),
      sample,
      n: N,
      headers: [tx('方法', 'Method'), tx('结果', 'Result')],
      rows: [
        [
          tx('Pₘ = ab / c (中介效应占总效应的比例)', 'Pₘ = ab / c (proportion mediated)'),
          opposing || unstable || !Number.isFinite(es.PM) ? '—' : pub.value(es.PM),
        ],
        [
          tx("Rₘ = ab / c' (中介效应与直接效应之比)", 'Rₘ = ab / c′ (indirect to direct ratio)'),
          Number.isFinite(es.RM) ? pub.value(es.RM) : '—',
        ],
        ['v² = a²b²', pub.value(es.v2)],
        [tx('标准化的 ab', 'Standardized ab'), pub.value(es.standarizedAB())],
      ],
      notes: caution ? [method, caution.slice(2)] : [method],
    },
  ]
  const report = `
## ${tx('简单中介分析', 'Simple mediation')}

${tx('X = “{0}”，M = “{1}”，Y = “{2}”，样本量为 {3}。{4}间接效应的 95% 区间{5}。', 'X = “{0}”, M = “{1}”, Y = “{2}”. N = {3}. {4} The 95% CI for the indirect effect {5}.', x, m, y, N, method, includeZero ? tx('包含零', 'includes zero') : tx('不包含零', 'excludes zero'))}

${pub.tableMarkdown(tables[0])}

### ${tx('效应量', 'Effect sizes')}

${caution}

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}
