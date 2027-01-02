import { SimpleMediationModel } from 'psychpen/mediation'

import { tx } from '../locale'
import * as pub from '../publication/table'
import { generator } from '../random'
import { coefficient } from './analysisResult'
import { reportLabel } from './reportLabel'

export type MediationInput = {
  x: string
  m: string
  y: string
  B: number
  seed?: number
  N: number
  total?: number
  xData: number[]
  mData: number[]
  yData: number[]
}
function path(name: string, b: number, t: number, p: number, ci: number[]) {
  return [name, pub.estimate(b), pub.value(t), pub.probability(p), pub.bounds(ci[0], ci[1])]
}
export function buildMediationReport(
  config: MediationInput,
  intervals?: ReturnType<SimpleMediationModel['bootstrap']>,
) {
  const { B, N, total = N, xData, mData, yData } = config
  const [x, m, y] = [config.x, config.m, config.y].map(reportLabel)
  const model = new SimpleMediationModel(xData, mData, yData)
  const seed = config.seed ?? 2026
  const bs = intervals ?? model.bootstrap(B, 0.05, generator(seed))
  const es = model.effectSize
  const includeZero = bs.ab[0] <= 0 && bs.ab[1] >= 0
  const opposing = model.cPrime * model.ab < 0
  const unstable = bs.c[0] <= 0 && bs.c[1] >= 0
  const omitPM = opposing || unstable || !Number.isFinite(es.PM)
  const cautions = []
  if (opposing)
    cautions.push(
      tx('直接效应与间接效应方向相反。', 'Direct and indirect effects have opposite signs.'),
    )
  if (unstable)
    cautions.push(
      tx('总效应的置信区间包含零。', 'The confidence interval for the total effect includes zero.'),
    )
  if (!Number.isFinite(es.PM) || !Number.isFinite(es.RM))
    cautions.push(
      tx(
        '分母为零或比值超出数值范围，无法估计相应比值。',
        'A zero denominator or an out-of-range ratio prevents estimation of the corresponding ratio.',
      ),
    )
  if (omitPM) cautions.push(tx('已省略中介占比 ab/c。', 'Proportion mediated (ab/c) omitted.'))
  const sample = tx(
    '完整记录。X = {0}，M = {1}，Y = {2}。',
    'Complete cases. X = {0}, M = {1}, Y = {2}.',
    config.x,
    config.m,
    config.y,
  )
  const method = tx(
    '非标准化估计采用逐项 Bootstrap 百分位区间，按行重抽样，有效抽样 {0} 次，种子 {1}。',
    'Pointwise percentile bootstrap intervals for unstandardized estimates use {0} valid resamples of rows (seed {1}).',
    B,
    seed,
  )
  const tests = tx(
    'a 和 c 的检验 df = {0}，b 和 c′ 的检验 df = {1}。间接效应 ab 仅用区间推断。',
    'Tests use df = {0} for a and c and df = {1} for b and c′. Inference for ab uses only its interval.',
    N - 2,
    N - 3,
  )
  const notes = [method, tests]
  if (![model.cP, model.cPrimeP, model.aP, model.bP].every(Number.isFinite))
    notes.push(
      tx(
        '完全拟合的方程无法估计路径的 t 和 p。',
        'Path tests are unavailable for perfectly fitted equations.',
      ),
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
        tx('估计值', 'Estimate'),
        't',
        'p',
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
          '—',
          '—',
          pub.bounds(bs.ab[0], bs.ab[1]),
        ],
      ],
      notes,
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
          omitPM ? '—' : pub.estimate(es.PM),
        ],
        [
          tx("Rₘ = ab / c' (中介效应与直接效应之比)", 'Rₘ = ab / c′ (indirect to direct ratio)'),
          pub.estimate(es.RM),
        ],
        ['v² = a²b²', pub.estimate(es.v2)],
        [tx('标准化的 ab', 'Standardized ab'), pub.estimate(es.standarizedAB())],
      ],
      notes: cautions,
    },
  ]
  const report = `
## ${tx('简单中介分析', 'Simple mediation')}

${tx('“{0}”经“{1}”到“{2}”的间接效应为 {3}，95% 置信区间{4}。完整样本量为 {5}。', 'The indirect effect of “{0}” on “{2}” via “{1}” was {3}. Its 95% CI {4}. Complete cases: {5}.', x, m, y, coefficient(model.ab), includeZero ? tx('包含零', 'includes zero') : tx('不包含零', 'excludes zero'), N)}${N < total ? tx('因缺失排除 {0} 条记录。', ' Cases excluded for missing data: {0}.', total - N) : ''}

${pub.tableMarkdown(tables[0])}

${notes.join(tx('', ' '))}

### ${tx('效应量', 'Effect sizes')}

${cautions.length ? '> ' + cautions.join(tx('', ' ')) : ''}

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}
