import { mean } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import * as pub from '../publication/table'
import { markBounded } from '../utils'
import { coefficient, stat, sampleSize } from './analysisResult'
import { completeRows, encodeGroups, numericColumns } from './groups'
import { probePoints } from './probes'
import type { ModerationOptions } from './regressionReports'
import { reportLabel } from './reportLabel'
import { runConditional } from './runBootstrap'

type ConditionalOptions = ModerationOptions & {
  m: string
  stage: 'first' | 'second'
  B: number
  seed: number
}
export const stageNames = (tr: Translate = tx) => ({
  first: tr('第一阶段 · X → M', 'First stage · X → M'),
  second: tr('第二阶段 · M → Y', 'Second stage · M → Y'),
})

const display = ([b, se, l, h]: number[]) => [pub.estimate(b), pub.estimate(se), pub.bounds(l, h)]

export async function conditionalAnalysis(
  rows: DataRow[],
  options: ConditionalOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { x, m, y, w, stage, kind, reference, controls = [], points, B, seed } = options
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error(
      tx(
        'Bootstrap 次数须为 100 至 100000 的整数',
        'Enter an integer between 100 and 100,000 for bootstrap samples.',
      ),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const first = stage === 'first',
    categorical = kind === 'categorical'
  const numeric = [x, m, y, ...controls]
  const valid = completeRows(rows, categorical ? numeric : [...numeric, w], categorical ? [w] : [])
  if (valid.length <= controls.length + (first ? 4 : 5))
    throw new Error(
      tx('完整样本不足以估计两条回归方程', 'Too few complete cases to estimate both equations.'),
    )
  const columns = numericColumns(valid, numeric)
  let values: number[],
    probes: { name: string; value: number }[],
    coding: (markdown: boolean) => string
  if (categorical) {
    const { labels, codes } = encodeGroups(valid, w, 2)
    const base = reference === undefined ? 0 : labels.indexOf(reference)
    if (base < 0)
      throw new Error(
        tx('所选参照组不存在于完整样本', 'The reference group is absent from the complete cases.'),
      )
    values = codes.map((i) => Number(i !== base))
    probes = [base, 1 - base].map((i, j) => ({ name: labels[i], value: j }))
    coding = (markdown) =>
      tx(
        'W 的编码为 0 = {0}，1 = {1}。指数为第 1 组减第 0 组的间接效应差。',
        'W coding: 0 = {0}, 1 = {1}. The index is the indirect effect in group 1 minus that in group 0.',
        markdown ? reportLabel(labels[base]) : labels[base],
        markdown ? reportLabel(labels[1 - base]) : labels[1 - base],
      )
  } else {
    const [data] = numericColumns(valid, [w]),
      avg = mean(data)
    values = data.map((v) => v - avg)
    probes = probePoints(data, points).map(({ name, value }) => ({ name, value: value - avg }))
    coding = () =>
      tx(
        'W 按均值 {0} 中心化。指数为 W 每增加一个原始单位时，间接效应的变化量。',
        'W is centered at {0}. The index is the change in the indirect effect per original unit of W.',
        stat(avg),
      )
  }
  columns.splice(3, 0, values)
  const {
    a,
    b: outcome,
    used,
    effects,
  } = await runConditional(
    {
      columns: columns.map((v) => Float64Array.from(v)),
      first,
      probes: probes.map((p) => p.value),
      B,
      seed,
    },
    signal,
  )
  const sample = tx(
    '完整记录。X = {0}，M = {1}，Y = {2}，W = {3}。{4}',
    'Complete cases. X = {0}, M = {1}, Y = {2}, W = {3}.{4}',
    x,
    m,
    y,
    w,
    controls.length ? tx('控制 {0}。', ' Adjusted for {0}.', controls.join(tx('、', ', '))) : '',
  )
  const context = { sample, n: valid.length }
  const model = tx(
    '{0}。X 与作为预测变量的 M 按均值中心化。{1}',
    '{0}. X and the predictor M are mean-centered. {1}',
    stageNames()[stage],
    coding(false),
  )
  const boot = tx(
    '固定原样本探查点，按行重抽样。随机种子 {0}，有效抽样 {1} / {2} 次{3}。非标准化效应采用逐项 95% Bootstrap 百分位区间。',
    'Rows were resampled at the original probe values (seed {0}). Valid samples: {1} / {2}{3}. Unstandardized effects have pointwise 95% percentile bootstrap CIs.',
    seed,
    used,
    B,
    used === B ? '' : tx('，已排除无法估计的样本', ' (failed fits excluded)'),
  )
  const tables: pub.ResultTable[] = []
  const equations = [
    [tx('截距', 'Intercept'), 'X', ...(first ? ['W', 'X × W'] : []), ...controls],
    [tx('截距', 'Intercept'), 'X', 'M', ...(first ? [] : ['W', 'M × W']), ...controls],
  ]
  const regressions = equations.map((names, i) => {
    const coefs = i ? outcome : a
    const equation = i ? 'Y' : 'M'
    const t: pub.ResultTable = {
      ...context,
      id: 'regression-' + equation,
      title: tx('{0} 方程', '{0} equation', equation),
      notes: [model, tx('残差 df = {0}。', 'Residual df = {0}.', coefs[0][5])],
      headers: [tx('预测项', 'Predictor'), 'B', 'SE', 't', 'p', 'R²'],
      rows: coefs.map(([b, se, tValue, p], j) => [
        names[j],
        pub.estimate(b),
        pub.estimate(se),
        pub.value(tValue),
        pub.probability(p),
        j === 0 ? pub.bounded(coefs[0][4]) : '',
      ]),
    }
    tables.push(t)
    return [
      tx(
        '### {0} 方程 · <i>R</i>² = {1}，残差 <i>df</i> = {2}',
        '### {0} equation · <i>R</i>² = {1}, residual <i>df</i> = {2}',
        equation,
        markBounded(coefs[0][4]),
        coefs[0][5],
      ),
      pub.tableMarkdown(t),
    ].join('\n\n')
  })

  const indirect = effects.slice(2 + probes.length)
  const sign = effects[0][2] > 0 || effects[0][3] < 0
  const inference = tx(
    '调节中介指数为 {0}，95% 置信区间{1}。',
    'The index of moderated mediation was {0}. Its 95% CI {1}.',
    coefficient(effects[0][0]),
    categorical
      ? sign
        ? tx(
            '不含 0，支持两组间接效应存在差异',
            'excludes zero, supporting a difference between the groups’ indirect effects',
          )
        : tx(
            '包含 0，尚无充分证据表明两组间接效应不同',
            'includes zero, providing insufficient evidence of a difference between the groups’ indirect effects',
          )
      : sign
        ? tx(
            '不含 0，支持间接效应随 W 线性变化',
            'excludes zero, supporting linear change in the indirect effect with W',
          )
        : tx(
            '包含 0，尚无充分证据表明间接效应随 W 线性变化',
            'includes zero, providing insufficient evidence of linear change in the indirect effect with W',
          ),
  )
  tables.push(
    {
      ...context,
      id: 'levels',
      title: tx('条件间接效应', 'Conditional indirect effects'),
      confidence: 95,
      notes: [model, boot],
      headers: [
        tx('W 水平', 'Level of W'),
        first ? 'X → M' : 'M → Y',
        'Boot SE',
        '95% CI',
        tx('间接效应', 'Indirect effect'),
        'Boot SE',
        '95% CI',
      ],
      rows: probes.map(({ name }, i) => [
        name,
        ...display(effects[2 + i]),
        ...display(indirect[i]),
      ]),
    },
    {
      ...context,
      id: 'index',
      title: tx('调节中介指数与直接效应', 'Index of moderated mediation and direct effect'),
      confidence: 95,
      notes: [model, boot, inference],
      headers: [tx('效应', 'Effect'), tx('估计值', 'Estimate'), 'Boot SE', '95% CI'],
      rows: [
        [tx('调节中介指数', 'Index of moderated mediation'), ...display(effects[0])],
        [tx('直接效应 X → Y', 'Direct effect X → Y'), ...display(effects[1])],
      ],
    },
  )
  const report = [
    tx('## 有调节的中介 · {0}', '## Moderated mediation · {0}', stageNames()[stage]),
    tx(
      '{0}。',
      '{0}.',
      sampleSize(valid.length, rows.length) +
        ['X', 'M', 'Y', 'W']
          .map((k, i) => k + ' = ' + reportLabel([x, m, y, w][i]))
          .join(tx('，', ', ')),
    ),
    tx(
      'X 与作为预测变量的 M 按全样本均值中心化。{0}{1}',
      'X and the predictor M are centered at their sample means. {0}{1}',
      coding(true),
      controls.length
        ? tx('两条方程均纳入控制变量。', ' Both equations include the covariates.')
        : '',
    ),
    inference,
    ...regressions,
    tx('### 条件间接效应', '### Conditional indirect effects'),
    boot,
    pub.tableMarkdown(tables[2]),
    pub.tableMarkdown(tables[3]),
  ].join('\n\n')
  return { report, tables }
}
