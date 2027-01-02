import { mediationPaths } from 'psychpen/mediation'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import * as pub from '../publication/table'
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
  const modelName =
    nM === 1 ? tx('简单', 'Simple') : serial ? tx('链式', 'Serial') : tx('并行', 'Parallel')
  const sample = tx(
    '{5}中介，完整记录。X = {0}，M = {1}，Y = {2}。{3}{4}',
    '{5} mediation, complete cases. X = {0}, M = {1}, Y = {2}.{3}{4}',
    x,
    mediators.join(tx('、', ', ')),
    y,
    controls.length ? tx('控制 {0}。', ' Adjusted for {0}.', controls.join(tx('、', ', '))) : '',
    group ? tx('按 {0} 分组。', ' Grouped by {0}.', group) : '',
    modelName,
  )
  const method = tx(
    '非标准化估计的 Bootstrap 标准误和逐项 95% 百分位区间基于组内按行重抽样。每组有效抽样 {0} 次，随机种子 {1}。',
    'Bootstrap SEs and pointwise 95% percentile CIs for unstandardized estimates use {0} valid row resamples per group (seed {1}).',
    B,
    seed,
  )
  const parts = [
    tx('## {0}中介分析', '## {0} mediation', modelName),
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
      '各方程均用最小二乘法估计。{0}{1}',
      'Each equation uses ordinary least squares. {0}{1}',
      nM > 1
        ? serial
          ? tx(
              '按中介的指定顺序拟合所有前向路径。',
              'All forward paths follow the specified mediator order. ',
            )
          : tx('并行中介允许中介变量的残差相关。', 'Mediator residuals may correlate. ')
        : '',
      method,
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
      pub.estimate(std),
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
    const contrast = tx(
      '各组独立重抽样，逐次计算 A − B。组间差的区间未校正多重比较。',
      'Groups are resampled independently. Differences are A − B at each draw. Intervals for between-group differences are unadjusted for multiple comparisons.',
    )
    parts.push(tx('### 组间效应差异', '### Between-group differences in effects'), contrast)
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
      correction: contrast,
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
      notes: [method, labels.map((s, k) => s + ' n = ' + counts[k]).join(tx('，', ', '))],
    }
    tables.push(diff)
    parts.push(pub.tableMarkdown(diff))
  }
  return { report: parts.join('\n\n'), tables }
}
