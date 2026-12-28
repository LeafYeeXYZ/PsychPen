import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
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
  if (!nM) throw new Error('至少需要一个中介变量')
  if (serial && nM > 8) throw new Error('链式路径数量随中介数指数增长，最多选择八个中介变量')
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error('Bootstrap 抽样次数须为 100 至 100000 的整数')
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error('随机种子须为 0 至 2147483647 的整数')
  const variables = [x, ...mediators, y, ...controls]
  const valid = completeRows(rows, variables, group ? [group] : [])
  const groups = group
    ? encodeGroups(valid, group, 20)
    : { labels: ['全样本'], codes: valid.map(() => 0) }
  const counts = groups.labels.map(() => 0)
  groups.codes.forEach((code) => counts[code]++)
  if (counts.some((n) => n < variables.length + 1))
    throw new Error(`每组至少需要 ${variables.length + 1} 条完整记录，请增加样本或减少变量`)
  const { edges, routes, pathIndex } = mediationPaths(nM, controls.length, serial)
  if ((edges.length + routes.length + 3) * B * counts.length > 15000000)
    throw new Error('重抽样结果过大，请减少中介数、组数或抽样次数')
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
        throw new Error(label + ' 中的 ' + variables[j] + ' 缺少变异')
    })
  })
  const {
    estimates,
    differences: contrasts,
    attempts,
  } = await runMultiple({ groups: grouped, serial, nM, B, seed, edges, pathIndex }, signal)
  const formatPath = (path: number[]) => path.map((i) => variables[i]).join(' → ')
  const paths = edges.map(formatPath)
  const effects = [...routes.map(formatPath), '总间接效应', '直接效应', '总效应']
  const labels = groups.labels
  const tables: pub.ResultTable[] = []
  const sample =
    '完整记录。X = ' +
    x +
    '，M = ' +
    mediators.join('、') +
    '，Y = ' +
    y +
    '。' +
    (controls.length ? '控制 ' + controls.join('、') + '。' : '') +
    (group ? '按 ' + group + ' 分组。' : '')
  const method =
    (nM === 1 ? '简单' : serial ? '链式' : '并行') +
    '中介。组内按行 Bootstrap 百分位区间，非标准化估计，每组有效抽样 ' +
    B +
    ' 次，随机种子 ' +
    seed +
    '。'
  const parts = [
    `## ${nM === 1 ? '含协变量或分组的简单' : serial ? '链式' : '并行'}中介分析`,
    `${sampleSize(valid.length, rows.length)}自变量为“${reportLabel(x)}”，因变量为“${reportLabel(y)}”。${controls.length ? `各方程均控制 ${controls.map(reportLabel).join('、')}。` : ''}${group ? `按“${reportLabel(group)}”分组。` : ''}`,
    `用逐式最小二乘回归估计连续变量路径模型。${nM > 1 ? (serial ? '按中介的指定顺序拟合所有前向路径。' : '并行中介允许中介变量的残差相关。') : ''}每次按行有放回抽样，重新拟合全部方程。随机种子 ${seed}，每组有效抽样 ${B} 次。Bootstrap 标准误和百分位 95% CI 均针对非标准化估计。`,
  ]
  const headers = ['路径', '估计值', 'Bootstrap SE', '95% CI', '区间含零', '标准化估计']
  for (let i = 0; i < labels.length; i++) {
    const data = estimates[i]
    const values = data.map(([b, se, low, high, std]) => [
      pub.estimate(b),
      pub.estimate(se),
      pub.bounds(low, high),
      low <= 0 && high >= 0 ? '是' : '否',
      pub.value(std),
    ])
    const [indirect, direct, total] = data.slice(-3)
    const caution = [
      direct[0] * indirect[0] < 0 ? '直接与总间接效应方向相反。' : '',
      total[2] <= 0 && total[3] >= 0 ? '总效应区间包含零。' : '',
    ].join('')
    const skip = attempts[i] > B ? `剔除 ${attempts[i] - B} 次估计失败的重抽样。` : ''
    const base = { sample, n: counts[i], confidence: 95, notes: [method, skip].filter(Boolean) }
    const groupTables: pub.ResultTable[] = [
      {
        ...base,
        id: 'paths-' + (i + 1),
        title: labels[i] + '的路径系数',
        headers,
        rows: paths.map((p, j) => [p, ...values[j]]),
      },
      {
        ...base,
        id: 'effects-' + (i + 1),
        title: labels[i] + '的中介效应',
        headers: ['效应', ...headers.slice(1)],
        rows: effects.map((p, j) => [p, ...values[paths.length + j]]),
        notes: caution ? [...base.notes, caution] : base.notes,
      },
    ]
    tables.push(...groupTables)
    parts.push(
      `### ${reportLabel(labels[i])}（n = ${counts[i]}）`,
      skip,
      ...groupTables.map((t) => pub.tableMarkdown(t)),
    )
    if (caution) parts.push('> ' + caution)
  }
  if (group) {
    parts.push(
      '### 组间效应差异',
      '组内独立重抽样，逐次计算 A − B。区间针对每一项比较，未校正多重比较。',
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
            low <= 0 && high >= 0 ? '是' : '否',
          ]),
        )
      }
    const diff: pub.ResultTable = {
      id: 'contrasts',
      title: '组间效应差异',
      sample,
      n: valid.length,
      confidence: 95,
      correction: '未校正多重比较',
      headers: ['A', 'B', '路径或效应', '差值', 'Bootstrap SE', '95% CI', '区间含零'],
      rows: differences,
      notes: [
        method,
        '各组独立重抽样，逐次计算 A − B。' +
          labels.map((s, k) => s + ' n = ' + counts[k]).join('，') +
          '。',
      ],
    }
    tables.push(diff)
    parts.push(pub.tableMarkdown(diff))
  }
  return { report: parts.join('\n\n'), tables }
}
