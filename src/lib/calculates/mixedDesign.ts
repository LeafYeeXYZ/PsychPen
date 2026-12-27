import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { completeRows, encodeGroups } from './groups'
import { reportLabel } from './reportLabel'

interface Shared {
  y: string
  group?: string
  reference?: string
  method?: 'REML' | 'ML'
}

export interface MultilevelOptions extends Shared {
  cluster: string
  within?: string[]
  between?: string[]
  center?: 'raw' | 'grand' | 'decompose'
  slope?: string
  interaction?: string
  moderator?: string
}

export interface LongitudinalOptions extends Shared {
  subject: string
  time: string
  timeMode?: 'linear' | 'factor'
  random?: 'intercept' | 'slope'
  residual?: 'independent' | 'ar1'
  controls?: string[]
  interaction?: boolean
}

interface Term {
  name: string
  values: number[]
  block: string
}
function mean(x: number[]) {
  return x.reduce((sum, v) => sum + v, 0) / x.length
}

function column(rows: DataRow[], key: string) {
  return rows.map((row) => numericValue(row[key]))
}
function referenceLevels(rows: DataRow[], name: string, reference?: string) {
  const { labels } = encodeGroups(rows, name, 10)
  if (reference === undefined) return labels
  if (!labels.includes(reference)) throw new Error('参照组不在完整记录中，请重新选择')
  return [reference, ...labels.filter((label) => label !== reference)]
}
function center(values: number[]) {
  const average = mean(values)
  return values.map((v) => v - average)
}
function invariant(data: DataRow[], ids: number[], names: string[]) {
  for (const key of names) {
    const seen = new Map<number, DataRow[string]>()
    data.forEach((row, i) => {
      const id = ids[i]
      if (seen.has(id) && seen.get(id) !== row[key])
        throw new Error(`同一 ID 内的“${key}”不一致，请检查分组和二层变量`)
      seen.set(id, row[key])
    })
  }
}

function checkDesignSize(n: number, effects: number) {
  if (effects + 1 >= n || effects > 60) throw new Error('固定效应参数过多，请减少变量、组别或时点')
  if (n * (4 + effects) > 2_000_000) throw new Error('设计矩阵过大，请减少变量、组别或时点')
}

function design(rows: DataRow[], id: string, numeric: string[], stable: string[], opt: Shared) {
  const { y, group, reference } = opt
  if (numeric.length > 30) throw new Error('数值预测变量最多支持 30 列')
  const data = completeRows(rows, [y, ...numeric], [id, ...(group ? [group] : [])])
  if (data.length * (numeric.length + 4) > 2_000_000)
    throw new Error('模型数据量过大，请减少变量或记录')
  const { codes: ids, labels } = encodeGroups(data, id)
  if (labels.length < 3 || data.length <= labels.length + 1)
    throw new Error('至少需要三个 ID，且需要足够的组内重复观测')
  const outcome = column(data, y)
  if (outcome.every((v) => v === outcome[0])) throw new Error('因变量缺少变异')
  const counts = labels.map(() => 0)
  for (const i of ids) counts[i]++
  invariant(data, ids, group ? [...stable, group] : stable)
  const levels = group ? referenceLevels(data, group, reference) : ['全样本']
  checkDesignSize(data.length, numeric.length + levels.length - 1)
  const indicators: Term[] = group
    ? levels.slice(1).map((label) => ({
        name: `${reportLabel(group)}［${reportLabel(label)}］`,
        block: reportLabel(group),
        values: data.map((row) => Number(String(row[group]) === label)),
      }))
    : []
  const terms: Term[] = []
  const note = group ? `${reportLabel(group)} 以“${reportLabel(levels[0])}”为参照。` : ''
  return { data, ids, counts, outcome, levels, indicators, terms, note }
}

function withinVariation(values: number[], ids: number[], count: number) {
  const first = new Map<number, number>()
  const varying = new Set<number>()
  values.forEach((value, i) => {
    if (first.has(ids[i]) && first.get(ids[i]) !== value) varying.add(ids[i])
    else first.set(ids[i], value)
  })
  if (!varying.size) throw new Error('所选一层变量或时间在所有 ID 内均无变异')
  if (varying.size < 3 || values.length <= 2 * count)
    throw new Error('随机斜率需至少三个 ID 有组内变异，且观测总数需超过 ID 数的两倍')
}
function product(x: Term, z: Term): Term {
  return {
    name: x.name + ' × ' + z.name,
    block: x.block + ' × ' + z.block,
    values: x.values.map((v, i) => v * z.values[i]),
  }
}

export function multilevelDesign(rows: DataRow[], opt: MultilevelOptions) {
  const {
    cluster,
    within = [],
    between = [],
    group,
    slope,
    interaction,
    moderator,
    center: mode = 'decompose',
  } = opt
  const base = design(rows, cluster, [...within, ...between], between, opt)
  const { data, ids, counts, terms, indicators } = base
  if (slope && !within.includes(slope)) throw new Error('随机斜率须选择已纳入的一层变量')
  if (
    Boolean(interaction) !== Boolean(moderator) ||
    (interaction && !within.includes(interaction)) ||
    (moderator && moderator !== group && !between.includes(moderator))
  )
    throw new Error('跨层交互需要同时指定已纳入的一层和二层变量')
  const interactions = moderator ? (moderator === group ? indicators.length : 1) : 0
  checkDesignSize(
    data.length,
    within.length * (mode === 'decompose' ? 2 : 1) +
      between.length +
      indicators.length +
      interactions,
  )
  const first = within.map((key): Term => {
    const raw = column(data, key)
    const label = reportLabel(key)
    const sums = counts.map(() => 0)
    raw.forEach((v, i) => {
      sums[ids[i]] += v
    })
    const means = ids.map((id) => sums[id] / counts[id])
    const deviation = raw.map((v, i) => v - means[i])
    if (
      !deviation.some(
        (v, i) => Math.abs(v) > 1e-12 * Math.max(Math.abs(raw[i]), Math.abs(means[i])),
      )
    )
      throw new Error(`“${key}”无组内变异，请改选为二层变量`)
    const name = label + (mode === 'decompose' ? '（组内）' : '')
    const effect = {
      name,
      block: name,
      values: mode === 'decompose' ? deviation : mode === 'grand' ? center(raw) : raw,
    }
    terms.push(effect)
    if (mode === 'decompose') {
      const contextual = label + '（组均值）'
      const centered = center(means)
      if (
        !centered.some(
          (v, i) => Math.abs(v) > 1e-12 * Math.max(Math.abs(raw[i]), Math.abs(means[i])),
        )
      )
        throw new Error(`“${key}”的组均值缺少变异，无法分解，请改用原始值或总均值中心化`)
      terms.push({ name: contextual, block: contextual, values: centered })
    }
    return effect
  })
  const second = between.map((key): Term => {
    const name = reportLabel(key)
    const raw = column(data, key)
    return { name, block: name, values: mode === 'raw' ? raw : center(raw) }
  })
  terms.push(...second, ...indicators)
  if (interaction && moderator) {
    const cross = moderator === group ? indicators : [second[between.indexOf(moderator)]]
    for (const z of cross) terms.push(product(first[within.indexOf(interaction)], z))
  }
  const random = slope ? first[within.indexOf(slope)] : undefined
  if (random) withinVariation(random.values, ids, counts.length)
  const description =
    !within.length && !between.length
      ? ''
      : mode === 'decompose' && within.length
        ? '一层变量分解为组内偏差与组均值，组均值及数值二层变量按全部有效行的加权总均值中心化。'
        : mode === 'raw'
          ? '数值预测变量保留原始量尺。'
          : '数值预测变量按全部有效行的总均值中心化。'
  return { ...base, random, description, ar1: false, visit: undefined, trajectory: undefined }
}

export function longitudinalDesign(rows: DataRow[], opt: LongitudinalOptions) {
  const {
    subject,
    time,
    controls = [],
    random,
    timeMode,
    group,
    residual,
    interaction = true,
  } = opt
  const base = design(rows, subject, [time, ...controls], [], opt)
  const { data, ids, counts, terms, indicators, levels } = base
  const visit = column(data, time)
  const times = [...new Set(visit)].toSorted((a, b) => a - b)
  const categorical = timeMode === 'factor'
  const ar1 = residual === 'ar1'
  if (times.length < 2 || (categorical && times.length > 12))
    throw new Error('时间须有至少两个取值，分类时间最多支持 12 个时点')
  const cross = Boolean(interaction && group)
  checkDesignSize(
    data.length,
    (categorical ? times.length - 1 : 1) * (cross ? levels.length : 1) +
      indicators.length +
      controls.length,
  )
  const visits = new Set(visit.map((t, i) => ids[i] + '/' + t))
  if (visits.size === counts.length) throw new Error('没有同一被试的多时点记录')
  if (ar1) {
    if (
      visits.size !== data.length ||
      !times.every(Number.isSafeInteger) ||
      times[times.length - 1] - times[0] > 2147483647
    )
      throw new Error('AR(1) 需要整数时间，同一被试在同一时点只能有一条记录')
    if (times.length < 3 || !counts.some((n) => n >= 3))
      throw new Error('同时估计随机截距与 AR(1) 至少要有一个被试提供三个时点')
    if (counts.reduce((n, v) => n + v * v, 0) > 2_000_000)
      throw new Error('单个被试观测过多，AR(1) 相关矩阵过大，请减少时点或使用独立残差')
  }
  const label = reportLabel(time)
  const linear = { name: label, block: label, values: visit.map((t) => t - times[0]) }
  const effects: Term[] = categorical
    ? times.slice(1).map((t) => ({
        name: `${label}［${t}］`,
        block: label,
        values: visit.map((v) => Number(v === t)),
      }))
    : [linear]
  const change = random === 'slope' ? linear : undefined
  if (change) withinVariation(linear.values, ids, counts.length)
  terms.push(...effects, ...indicators)
  if (cross) for (const t of effects) for (const g of indicators) terms.push(product(t, g))
  for (const key of controls)
    terms.push({
      name: reportLabel(key),
      block: reportLabel(key),
      values: center(column(data, key)),
    })
  const grid =
    times.length <= 40
      ? times
      : Array.from({ length: 40 }, (_, i) => times[Math.round(((times.length - 1) * i) / 39)])
  const predictions = levels.flatMap((_, i) =>
    grid.flatMap((t) => {
      const phase = categorical ? times.slice(1).map((v) => Number(t === v)) : [t - times[0]]
      const arm = indicators.map((_indicator, j) => Number(j + 1 === i))
      return [
        1,
        ...phase,
        ...arm,
        ...(cross ? phase.flatMap((v) => arm.map((k) => k * v)) : []),
        ...controls.map(() => 0),
      ]
    }),
  )
  const description = `每行一次测量。${categorical ? '时间按分类变量估计' : '按实际时间间隔估计线性变化'}，以 ${times[0]} 为起点。${controls.length ? '协变量以有效记录均值为零点。' : ''}${change ? '随机斜率按连续时间估计。' : ''}${group ? (cross ? '包含时间与组别的交互项。' : '各组共用时间效应。') : ''}`
  return {
    ...base,
    random: change,
    description,
    ar1,
    visit: linear.values,
    trajectory: { grid, predictions },
  }
}
