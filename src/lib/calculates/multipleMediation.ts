import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { mediationPaths } from '../statistics/mediation/paths'
import { sampleSize } from './analysisResult'
import { completeRows, encodeGroups } from './groups'
import { reportLabel } from './reportLabel'
import { runMultiple } from './runBootstrap'

type MultipleMediationOptions = {
  x: string
  mediators: string[]
  y: string
  controls?: string[]
  group?: string
  model: 'parallel' | 'serial'
  B: number
  seed: number
}

export async function multipleMediationAnalysis(
  rows: DataRow[],
  options: MultipleMediationOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { x, y, controls = [], group, mediators, model, B, seed } = options
  const serial = model === 'serial',
    nM = mediators.length
  if (!nM) throw new Error(tx('至少需要一个中介变量', 'Select at least one mediator.'))
  if (serial && nM > 8)
    throw new Error(
      tx(
        '链式路径数量随中介数指数增长，最多选择八个中介变量',
        'Select up to eight mediators for serial mediation.',
      ),
    )
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error(
      tx(
        'Bootstrap 抽样次数须为 100 至 100000 的整数',
        'Enter an integer between 100 and 100,000 for bootstrap samples.',
      ),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const variables = [x, ...mediators, y, ...controls]
  const valid = completeRows(rows, variables, group ? [group] : [])
  const groups = group
    ? encodeGroups(valid, group, 20)
    : { labels: [tx('全样本', 'Full sample')], codes: valid.map(() => 0) }
  const counts = groups.labels.map(() => 0)
  groups.codes.forEach((code) => counts[code]++)
  if (counts.some((n) => n < variables.length + 1))
    throw new Error(
      tx(
        '每组至少需要 {0} 条完整记录，请增加样本或减少变量',
        'Each group needs at least {0} complete cases. Add cases or remove variables.',
        variables.length + 1,
      ),
    )
  const { edges, routes, pathIndex } = mediationPaths(nM, controls.length, serial)
  if ((edges.length + routes.length + 3) * B * counts.length > 15000000)
    throw new Error(
      tx(
        '重抽样结果过大，请减少中介数、组数或抽样次数',
        'Reduce mediators, groups or bootstrap samples.',
      ),
    )
  const grouped = counts.map((n) => variables.map(() => new Float64Array(n)))
  const offsets = counts.map(() => 0)
  valid.forEach((row, i) => {
    const g = groups.codes[i],
      index = offsets[g]++
    for (let j = 0; j < variables.length; j++)
      grouped[g][j][index] = numericValue(row[variables[j]])
  })
  groups.labels.forEach((label, g) => {
    grouped[g].forEach((values, j) => {
      if (values.every((v) => v === values[0]))
        throw new Error(
          tx('{0} 中的 {1} 缺少变异', '{1} has no variation in {0}.', label, variables[j]),
        )
    })
  })
  const {
    estimates,
    differences: contrasts,
    attempts,
  } = await runMultiple({ groups: grouped, serial, nM, B, seed, edges, pathIndex }, signal)
  const formatPath = (path: number[]) => path.map((i) => variables[i]).join(' → ')
  const paths = edges.map(formatPath)
  const effects = [
    ...routes.map(formatPath),
    tx('总间接效应', 'Total indirect effect'),
    tx('直接效应', 'Direct effect'),
    tx('总效应', 'Total effect'),
  ]
  const labels = groups.labels
  const tables: pub.ResultTable[] = []
  const sample = tx(
    '完整记录。X = {0}，M = {1}，Y = {2}。{3}{4}',
    'Complete cases. X = {0}, M = {1}, Y = {2}.{3}{4}',
    x,
    mediators.join(tx('、', ', ')),
    y,
    controls.length ? tx('控制 {0}。', ' Adjusted for {0}.', controls.join(tx('、', ', '))) : '',
    group ? tx('按 {0} 分组。', ' Grouped by {0}.', group) : '',
  )
  const method = tx(
    '{0}中介。组内按行 Bootstrap 百分位区间，非标准化估计，每组有效抽样 {1} 次，随机种子 {2}。',
    '{0} mediation. Within-group case bootstrap with percentile intervals. Unstandardized estimates, {1} valid samples per group, seed {2}.',
    nM === 1 ? tx('简单', 'Simple') : serial ? tx('链式', 'Serial') : tx('并行', 'Parallel'),
    B,
    seed,
  )
  const parts = [
    tx(
      '## {0}中介分析',
      '## {0} mediation',
      nM === 1
        ? tx('含协变量或分组的简单', 'Simple adjusted or grouped')
        : serial
          ? tx('链式', 'Serial')
          : tx('并行', 'Parallel'),
    ),
    tx(
      '{0}自变量为“{1}”，因变量为“{2}”。{3}{4}',
      '{0}Predictor: “{1}”. Outcome: “{2}”.{3}{4}',
      sampleSize(valid.length, rows.length),
      reportLabel(x),
      reportLabel(y),
      controls.length
        ? tx(
            '各方程均控制 {0}。',
            ' All equations adjust for {0}.',
            controls.map(reportLabel).join(tx('、', ', ')),
          )
        : '',
      group ? tx('按“{0}”分组。', ' Grouped by “{0}”.', reportLabel(group)) : '',
    ),
    tx(
      '用逐式最小二乘回归估计连续变量路径模型。{0}每次按行有放回抽样，重新拟合全部方程。随机种子 {1}，每组有效抽样 {2} 次。Bootstrap 标准误和百分位 95% CI 均针对非标准化估计。',
      'The continuous path model uses ordinary least squares for each equation. {0}All equations are refitted after resampling rows with replacement. Seed: {1}. Valid samples per group: {2}. Bootstrap SEs and percentile 95% CIs refer to unstandardized estimates.',
      nM > 1
        ? serial
          ? tx(
              '按中介的指定顺序拟合所有前向路径。',
              'All forward paths follow the specified mediator order. ',
            )
          : tx('并行中介允许中介变量的残差相关。', 'Mediator residuals may correlate. ')
        : '',
      seed,
      B,
    ),
  ]
  const headers = [
    tx('路径', 'Path'),
    tx('估计值', 'Estimate'),
    'Bootstrap SE',
    '95% CI',
    tx('区间含零', 'CI includes zero'),
    tx('标准化估计', 'Standardized estimate'),
  ]
  for (let i = 0; i < labels.length; i++) {
    const data = estimates[i]
    const values = data.map(([b, se, low, high, std]) => [
      pub.estimate(b),
      pub.estimate(se),
      pub.bounds(low, high),
      low <= 0 && high >= 0 ? tx('是', 'Yes') : tx('否', 'No'),
      pub.value(std),
    ])
    const [indirect, direct, total] = data.slice(-3)
    const caution = [
      direct[0] * indirect[0] < 0
        ? tx(
            '直接与总间接效应方向相反。',
            'Direct and total indirect effects have opposite signs. ',
          )
        : '',
      total[2] <= 0 && total[3] >= 0
        ? tx('总效应区间包含零。', 'The total effect interval includes zero. ')
        : '',
    ].join('')
    const skip =
      attempts[i] > B
        ? tx(
            '剔除 {0} 次估计失败的重抽样。',
            'Bootstrap samples excluded after failed fits: {0}.',
            attempts[i] - B,
          )
        : ''
    const base = { sample, n: counts[i], confidence: 95, notes: [method, skip].filter(Boolean) }
    const groupTables: pub.ResultTable[] = [
      {
        ...base,
        id: 'paths-' + (i + 1),
        title: tx('{0}的路径系数', 'Path coefficients · {0}', labels[i]),
        headers,
        rows: paths.map((p, j) => [p, ...values[j]]),
      },
      {
        ...base,
        id: 'effects-' + (i + 1),
        title: tx('{0}的中介效应', 'Mediation effects · {0}', labels[i]),
        headers: [tx('效应', 'Effect'), ...headers.slice(1)],
        rows: effects.map((p, j) => [p, ...values[paths.length + j]]),
        notes: caution ? [...base.notes, caution] : base.notes,
      },
    ]
    tables.push(...groupTables)
    parts.push(
      tx('### {0}（n = {1}）', '### {0} (n = {1})', reportLabel(labels[i]), counts[i]),
      skip,
      ...groupTables.map((t) => pub.tableMarkdown(t)),
    )
    if (caution) parts.push('> ' + caution)
  }
  if (group) {
    parts.push(
      tx('### 组间效应差异', '### Between-group differences in effects'),
      tx(
        '组内独立重抽样，逐次计算 A − B。区间针对每一项比较，未校正多重比较。',
        'Independent resampling within groups. Differences are A − B at each draw. Intervals are unadjusted for multiple comparisons.',
      ),
    )
    const differences: pub.Cell[][] = []
    for (let i = 1; i < labels.length; i++)
      for (let j = 0; j < i; j++) {
        const diff = contrasts[i][j]
        diff.forEach(([b, se, low, high], k) =>
          differences.push([
            labels[j],
            labels[i],
            effects[k],
            pub.estimate(b),
            pub.estimate(se),
            pub.bounds(low, high),
            low <= 0 && high >= 0 ? tx('是', 'Yes') : tx('否', 'No'),
          ]),
        )
      }
    const diff: pub.ResultTable = {
      id: 'contrasts',
      title: tx('组间效应差异', 'Between-group differences in effects'),
      sample,
      n: valid.length,
      confidence: 95,
      correction: tx('未校正多重比较', 'Unadjusted for multiple comparisons'),
      headers: [
        'A',
        'B',
        tx('路径或效应', 'Path or effect'),
        tx('差值', 'Difference'),
        'Bootstrap SE',
        '95% CI',
        tx('区间含零', 'CI includes zero'),
      ],
      rows: differences,
      notes: [
        method,
        tx(
          '各组独立重抽样，逐次计算 A − B。{0}。',
          'Groups are resampled independently. Differences are A − B at each draw. {0}.',
          labels.map((s, k) => s + ' n = ' + counts[k]).join(tx('，', ', ')),
        ),
      ],
    }
    tables.push(diff)
    parts.push(pub.tableMarkdown(diff))
  }
  return { report: parts.join('\n\n'), tables }
}
