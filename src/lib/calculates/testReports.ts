import { LinearRegressionOne } from 'psychpen/regression'
import { KurtosisTest, LeveneTest, OneSampleKSTest, SkewnessTest } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { modelDetails } from '../publication/linear'
import * as pub from '../publication/table'
import { formatCoefficient, formatPair } from '../utils'
import { sampleSize } from './analysisResult'
import { numericColumns, splitGroups } from './groups'
import type { MediationInput } from './mediationReport'
import { reportLabel } from './reportLabel'
import { runMediation } from './runMediation'

export type SampleOptions = {
  type: 'paired' | 'independent'
  variables?: string[]
  variable?: string
  group?: string
  center?: 'mean' | 'median'
}
export type OneLinearOptions = { x: string; y: string }
export type MediationOptions = Pick<MediationInput, 'x' | 'm' | 'y' | 'B' | 'seed'>

/**
 * For normality and variance tests, omit missing values separately in each column.
 * 正态性和方差齐性检验按列分别剔除缺失值。
 */
function samples(rows: DataRow[], { type, variable, group, variables }: SampleOptions) {
  if (type === 'paired') {
    if (!variables?.length) throw new Error(tx('请选择变量', 'Select variables'))
    if (new Set(variables).size !== variables.length)
      throw new Error(tx('待检验变量有重复', 'Choose distinct test variables.'))
    const data = variables.map((name) => numericColumns(rows, [name])[0])
    return {
      labels: variables,
      data,
      labelTitle: tx('变量', 'Variable'),
      scope: data.some((column) => column.length < rows.length)
        ? tx('各列分别排除缺失值。', 'Missing values were excluded separately for each variable. ')
        : '',
      subject: tx('各变量', 'each variable'),
    }
  }
  if (!variable || !group)
    throw new Error(
      tx('请选择数据变量和分组变量', 'Select a numeric variable and a grouping variable.'),
    )
  if (variable === group)
    throw new Error(
      tx('请使用不同的数据变量和分组变量', 'Select different data and grouping variables'),
    )
  const { groups, data } = splitGroups(rows, variable, group)
  return {
    labels: groups,
    data,
    labelTitle: tx('组别', 'Group'),
    scope:
      tx('按“{0}”分组。', 'Grouped by “{0}”. ', reportLabel(group)) +
      sampleSize(
        data.reduce((n, groupData) => n + groupData.length, 0),
        rows.length,
      ),
    subject: tx('各组中“{0}”', '“{0}” in each group', reportLabel(variable)),
  }
}

function testReport(test: pub.ResultTable) {
  return {
    report: `
## ${test.title}

${test.sample}

${pub.tableMarkdown(test)}
`,
    tables: [test],
  }
}

export function ksReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  return testReport({
    id: 'ks',
    title: tx('单样本 Kolmogorov–Smirnov 检验', 'One-sample Kolmogorov–Smirnov test'),
    sample: tx(
      '{0}{1}的均值和标准差由样本估计。Lilliefors 校正，α = .05。',
      '{0}Mean and SD estimated from the sample for {1}. Lilliefors correction, α = .05.',
      scope,
      subject,
    ),
    headers: [
      labelTitle,
      tx('样本量', 'Sample size'),
      'D',
      tx('D 临界值', 'Critical D'),
      tx('近似 p', 'Approx. p'),
      tx('结论', 'Decision'),
    ],
    rows: data.map((sample, i) => {
      const m = new OneSampleKSTest(sample)
      const [observed, critical] = formatPair(m.d, m.decide, 3, true)
      return [
        labels[i],
        m.count,
        pub.formatted(m.d, observed),
        pub.formatted(m.decide, critical),
        pub.probability(m.p),
        m.rejected
          ? tx('拒绝正态性假设', 'Reject normality')
          : tx('未拒绝正态性假设', 'Do not reject normality'),
      ]
    }),
  })
}

export function kurtosisReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  return testReport({
    id: 'moments',
    title: tx('峰度和偏度检验', 'Kurtosis and skewness tests'),
    sample: tx(
      '{0}分别检验{1}的超额峰度和偏度是否为零。双侧 <i>p</i> 值采用正态近似，未校正。',
      '{0}Tests of zero excess kurtosis and skewness for {1}. Two-sided <i>p</i> values use the normal approximation without multiplicity adjustment.',
      scope,
      subject,
    ),
    headers: [
      labelTitle,
      tx('样本量', 'Sample size'),
      tx('超额峰度', 'Excess kurtosis'),
      'z',
      'p',
      tx('偏度', 'Skewness'),
      'z',
      'p',
    ],
    rows: data.map((sample, i) => {
      const k = new KurtosisTest(sample)
      const s = new SkewnessTest(sample)
      return [
        labels[i],
        sample.length,
        pub.value(k.kurtosis),
        pub.value(k.z),
        pub.probability(k.p),
        pub.value(s.skewness),
        pub.value(s.z),
        pub.probability(s.p),
      ]
    }),
  })
}

export function leveneReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  const { center = 'mean' } = values
  // Index codes preserve the sample order used in the report.
  const groups = data.flatMap((sample, i) => sample.map(() => i))
  const m = new LeveneTest(data.flat(), groups, center)
  const test: pub.ResultTable = {
    id: 'levene',
    title: tx('Levene 方差齐性检验', 'Levene’s test for equal variances'),
    sample: tx('{0}比较{1}的方差。', '{0}Compare variances for {1}.', scope, subject),
    headers: [tx('自由度', 'Degrees of freedom'), 'F', 'p'],
    rows: [
      [
        pub.compound(
          [m.dfB, m.dfW],
          [tx('组间', 'Between'), tx('组内', 'Within')],
          `${m.dfB}, ${m.dfW}`,
        ),
        pub.value(m.w),
        pub.probability(m.p),
      ],
    ],
  }
  const descriptives: pub.ResultTable = {
    id: 'summary',
    title: tx('描述统计', 'Descriptive statistics'),
    sample: test.sample,
    headers: [
      labelTitle,
      tx('样本量', 'Sample size'),
      tx('原始均值', 'Original mean'),
      tx('原始中位数', 'Original median'),
      tx('绝对离差均值', 'Mean absolute deviation'),
      tx('绝对离差中位数', 'Median absolute deviation'),
    ],
    rows: labels.map((label, i) => [
      label,
      m.groupsCount[i],
      pub.value(m.groupsMeanR[i]),
      pub.value(m.groupsMedianR[i]),
      pub.value(m.groupsMeanC[i]),
      pub.value(m.groupsMedianC[i]),
    ]),
  }
  const report = `
## ${test.title}

${test.sample}

${pub.tableMarkdown(test)}

### ${descriptives.title}

${tx('绝对离差以各组的{0}为中心计算。', 'Absolute deviations are measured from the group {0}.', center === 'mean' ? tx('均值', 'mean') : tx('中位数', 'median'))}

${pub.tableMarkdown(descriptives)}
`
  return { report, tables: [test, descriptives] }
}

function isConstant(column: number[]) {
  return column.every((value) => value === column[0])
}

export function oneLinearAnalysis(rows: DataRow[], values: OneLinearOptions) {
  if (values.x === values.y)
    throw new Error(tx('自变量和因变量相同，请另选一列', 'Choose different predictors and outcome'))
  const [xData, yData] = numericColumns(rows, [values.x, values.y])
  if (xData.length < 3)
    throw new Error(
      tx(
        '一元线性回归至少需要三条完整记录',
        'Simple regression requires at least three complete cases.',
      ),
    )
  if (isConstant(xData) || isConstant(yData))
    throw new Error(
      tx('自变量或因变量缺少变异，无法检验回归模型', 'Both the predictor and outcome must vary.'),
    )
  const m = new LinearRegressionOne(xData, yData)
  const x = reportLabel(values.x)
  const y = reportLabel(values.y)
  const sample = tx(
    '用“{0}”预测“{1}”，两列均有效。',
    'Predicting “{1}” from “{0}” using complete pairs.',
    values.x,
    values.y,
  )
  const n = xData.length
  const slope = m.slopeInterval()
  const notes =
    m.SSe === 0
      ? [
          tx(
            '模型完全拟合，残差方差为零，省略 t 检验和 F 检验。',
            'Perfect fit. Residual variance is zero, so t and F tests are omitted.',
          ),
        ]
      : []
  const tables: pub.ResultTable[] = [
    {
      id: 'model',
      confidence: 95,
      title: tx('一元线性回归模型', 'Simple linear regression model'),
      sample,
      n,
      headers: [
        tx('a (截距)', 'a (intercept)'),
        tx('b (斜率)', 'b (slope)'),
        `F(${m.dfR}, ${m.dfE})`,
        `t(${m.dfE})`,
        'p',
        tx('决定系数 (R²)', 'R²'),
        'SE (b)',
        tx('b 的 95% CI', '95% CI for b'),
      ],
      rows: [
        [
          pub.estimate(m.b0),
          pub.estimate(m.b1),
          pub.value(m.F, tx('(无)', '—')),
          pub.value(m.t, tx('(无)', '—')),
          pub.probability(m.p, tx('(无)', '—')),
          pub.bounded(m.r2),
          pub.estimate(m.SEb1),
          slope ? pub.bounds(...slope) : '—',
        ],
      ],
      notes,
    },
    modelDetails(m, sample),
    {
      id: 'summary',
      title: tx('回归变量描述统计', 'Descriptive statistics for regression variables'),
      sample,
      n,
      headers: [tx('变量', 'Variable'), tx('均值', 'Mean'), tx('标准差', 'Standard deviation')],
      rows: [
        [values.x, pub.value(m.xMean), pub.value(m.xStd)],
        [values.y, pub.value(m.yMean), pub.value(m.yStd)],
      ],
    },
  ]
  const report = `
## ${tx('一元线性回归', 'Simple linear regression')}

${tx('x = “{0}”，y = “{1}”。{2}回归方程为 y = {3} {4} {5} × x。{6}', 'x = “{0}”, y = “{1}”. {2}The fitted equation is y = {3} {4} {5} × x. {6}', x, y, sampleSize(n, rows.length), formatCoefficient(m.b0), m.b1 < 0 ? '−' : '+', formatCoefficient(Math.abs(m.b1)), notes.join(' '))}

${pub.tableMarkdown(tables[0])}

### ${tx('方差分解', 'Variance decomposition')}

${pub.tableMarkdown(tables[1])}

### ${tx('描述统计', 'Descriptive statistics')}

${pub.tableMarkdown(tables[2])}
`
  return { report, tables }
}

export function mediationAnalysis(rows: DataRow[], values: MediationOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { x, m, y, B } = values
  if (new Set([x, m, y]).size !== 3)
    throw new Error(
      tx('有相同的变量，请为 X、M、Y 选择不同的列', 'Choose separate columns for X, M and Y.'),
    )
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error(
      tx(
        'Bootstrap 抽样次数须为 100 到 100000 之间的整数',
        'Enter a whole number of bootstrap samples from 100 to 100,000.',
      ),
    )
  const [xData, mData, yData] = numericColumns(rows, [x, m, y])
  if (xData.length < 4)
    throw new Error(
      tx('中介模型至少需要四行完整记录', 'Mediation requires at least four complete cases.'),
    )
  if ([xData, mData, yData].some(isConstant))
    throw new Error(
      tx(
        '自变量、中介变量或因变量缺少变异，无法估计中介模型',
        'The predictor, mediator and outcome must all vary.',
      ),
    )
  return runMediation(
    { x, m, y, B, seed: values.seed, xData, mData, yData, N: xData.length, total: rows.length },
    signal,
  )
}
