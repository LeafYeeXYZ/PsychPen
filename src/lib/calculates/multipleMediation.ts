import type { DataRow } from '../../types'
import { coefficient, interval, sampleSize, stat, table } from './analysisResult'
import { completeRows, encodeGroups, numericColumns } from './groups'
import script from './r/mediation.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export type MultipleMediationOptions = {
  x: string
  mediators: string[]
  y: string
  controls?: string[]
  group?: string
  model: 'parallel' | 'serial'
  B: number
  seed: number
}

/** 边和编号均按列顺序。链式中介列举保持给定先后顺序的每条非空子路径。 */
export function mediationPaths(nM: number, nControls: number, serial: boolean) {
  const edges: [number, number][] = []
  const paths: number[][] = []
  const y = nM + 1
  for (let i = 1; i <= y; i++) {
    edges.push([0, i])
    if (i === y || serial) for (let j = 1; j < i; j++) edges.push([j, i])
    for (let c = 1; c <= nControls; c++) edges.push([y + c, i])
    if (i < y) {
      if (serial) paths.push(...paths.map((path) => [...path, i]))
      paths.push([i])
    }
  }
  const routes = paths.toSorted((a, b) => a.length - b.length).map((path) => [0, ...path, y])
  const pathIndex = routes.flatMap((path) => {
    const route = Array<number>(nM + 1).fill(0)
    for (let i = 1; i < path.length; i++)
      route[i - 1] = edges.findIndex(([a, b]) => a === path[i - 1] && b === path[i]) + 1
    return route
  })
  return { edges, routes, pathIndex }
}

export async function multipleMediationReport(
  rows: DataRow[],
  options: MultipleMediationOptions,
  signal: AbortSignal,
) {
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
  const columns = numericColumns(valid, variables)
  groups.labels.forEach((label, g) => {
    const indices = groups.codes.flatMap((v, i) => (v === g ? [i] : []))
    columns.forEach((values, j) => {
      if (indices.every((i) => values[i] === values[indices[0]]))
        throw new Error(`${label} 中的 ${variables[j]} 缺少变异`)
    })
  })
  const result = await runR(
    {
      dependency: 'lavaan',
      script,
      columns: [...columns, groups.codes.map((v) => v + 1)],
      params: {
        serial,
        nM,
        B,
        seed,
        edgeFrom: edges.map(([a]) => a + 1),
        edgeTo: edges.map(([, b]) => b + 1),
        pathIndex,
      },
      failure: '中介模型拟合失败，请检查共线性、变量变异和样本量',
    },
    signal,
  )
  if (result.has('error')) {
    const code = result.row('error')[0]
    throw new Error(
      code === 1
        ? '路径回归发生完全共线，请检查重复或线性相关的变量'
        : code === 2
          ? '路径模型未稳定收敛，请检查变量量纲与共线性'
          : '有效重抽样不足，请检查各组的样本量与变量变异',
    )
  }
  const names = variables.map(reportLabel)
  const formatPath = (path: number[]) => path.map((i) => names[i]).join(' → ')
  const paths = edges.map(formatPath)
  const effects = [...routes.map(formatPath), '总间接效应', '直接效应', '总效应']
  const labels = groups.labels.map(reportLabel)
  const attempts = result.row('attempts')
  const parts = [
    `## ${nM === 1 ? '含协变量或分组的简单' : serial ? '链式' : '并行'}中介分析`,
    `${sampleSize(valid.length, rows.length)}自变量为“${reportLabel(x)}”，因变量为“${reportLabel(y)}”。${controls.length ? `各方程均控制 ${controls.map(reportLabel).join('、')}。` : ''}${group ? `按“${reportLabel(group)}”分组。` : ''}`,
    `webR · lavaan 估计连续变量路径模型。${nM > 1 ? (serial ? '按中介的指定顺序拟合所有前向路径。' : '并行中介允许中介变量的残差相关。') : ''}每次按行有放回抽样，以等价的最小二乘回归重新拟合全部方程。随机种子 ${seed}，每组有效抽样 ${B} 次。Bootstrap 标准误和百分位 95% CI 均针对非标准化估计。`,
  ]
  const headers = ['路径', '估计值', 'Bootstrap SE', '95% CI', '区间含零', '标准化估计']
  for (let i = 0; i < labels.length; i++) {
    const data = result.matrix('g' + (i + 1))
    const values = data.map(([b, se, low, high, std]) => [
      coefficient(b),
      coefficient(se),
      interval(low, high),
      low <= 0 && high >= 0 ? '是' : '否',
      stat(std),
    ])
    const [indirect, direct, total] = data.slice(-3)
    parts.push(
      `### ${labels[i]}（n = ${counts[i]}）`,
      `剔除 ${attempts[i] - B} 次无法估计的重抽样。`,
      table(
        headers,
        paths.map((path, j) => [path, ...values[j]]),
      ),
      table(
        ['效应', ...headers.slice(1)],
        effects.map((path, j) => [path, ...values[paths.length + j]]),
      ),
    )
    if (direct[0] * indirect[0] < 0 || (total[2] <= 0 && total[3] >= 0))
      parts.push(
        '> 直接与间接效应方向相反，或总效应区间包含零。请报告效应及区间，避免将间接效应与总效应之比解释为中介百分比。',
      )
  }
  if (group) {
    parts.push(
      '### 组间效应差异',
      '组内独立重抽样，逐次计算 A − B。区间针对每一项比较，未校正多重比较。',
    )
    const differences: string[][] = []
    for (let i = 1; i < labels.length; i++)
      for (let j = 0; j < i; j++) {
        const diff = result.matrix(`d${j + 1}_${i + 1}`).slice(paths.length)
        diff.forEach(([b, se, low, high], k) =>
          differences.push([
            labels[j],
            labels[i],
            effects[k],
            coefficient(b),
            coefficient(se),
            interval(low, high),
            low <= 0 && high >= 0 ? '是' : '否',
          ]),
        )
      }
    parts.push(
      table(['A', 'B', '路径或效应', '差值', 'Bootstrap SE', '95% CI', '区间含零'], differences),
    )
  }
  return parts.join('\n\n')
}
