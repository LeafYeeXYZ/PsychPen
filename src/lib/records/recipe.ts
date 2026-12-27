import type { DataRow, Variable } from '../../types'
import { calculate, computeColumn } from '../calculates/pipeline'
import type { Field } from '../study/fields'
import { addScale, describeRule, reverseFormula, type ScaleRule } from '../study/score'
import { reshape, describeShape, type Shape, type LongStep } from '../study/waves'
import { shortId } from '../utils'

type ColumnSetting = Pick<
  Variable,
  'name' | 'missingRange' | 'missingValues' | 'missingMethod' | 'missingRefer' | 'subVars'
>
type Step =
  | Shape
  | { kind: 'score'; rule: ScaleRule }
  | { kind: 'settings'; columns: ColumnSetting[] }
  | { kind: 'compute'; name: string; expression: string; seed: number }
export interface Source {
  digest: string
  rows: number
  names: string[]
  legacy?: boolean
}
export interface Recipe {
  source: Source
  steps: Step[]
  filter: string
  seed: number
}
export interface Study {
  fields?: Field[]
  inverse?: LongStep
  id: string
  revision: number
  recipe: Recipe
}

async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), (v) => v.toString(16).padStart(2, '0')).join('')
}
// 分块检查原表的列名、值、类型与行序。摘要只用于匹配，不能替代数据备份。
async function sourceDigest(data: DataRow[], names: string[]) {
  if (!globalThis.crypto?.subtle) return ''
  const parts: string[] = []
  const block = Math.max(1, Math.floor(50000 / names.length))
  for (let i = 0; i < data.length; i += block) {
    parts.push(
      await digest(
        JSON.stringify(
          data
            .slice(i, i + block)
            .map((row) => names.map((name) => (Object.hasOwn(row, name) ? row[name] : null))),
        ),
      ),
    )
  }
  return digest(JSON.stringify([names, parts]))
}
export function settings(cols: Variable[]): ColumnSetting[] {
  return cols
    .filter(
      (c) =>
        !c.derived && (c.missingValues?.length || c.missingRange || c.missingMethod || c.subVars),
    )
    .map(({ name, missingMethod, missingValues, missingRefer, missingRange, subVars }) => ({
      name,
      missingMethod,
      missingRange,
      missingValues,
      missingRefer,
      subVars,
    }))
}

export async function newStudy(
  data: DataRow[],
  cols: Variable[],
  legacy = false,
  filter = '',
): Promise<Study> {
  const names = cols.filter((c) => !c.derived).map((c) => c.name)
  const source = { names, rows: data.length, digest: await sourceDigest(data, names), legacy }
  const configured = settings(cols)
  return {
    id: shortId(),
    revision: 1,
    recipe: {
      source,
      filter,
      seed: 2026,
      steps: configured.length ? [{ kind: 'settings', columns: configured }] : [],
    },
  }
}

export function configure(recipe: Recipe, cols: Variable[]): Recipe {
  const steps = recipe.steps.slice()
  if (steps.at(-1)?.kind === 'settings') steps.pop()
  steps.push({ kind: 'settings', columns: settings(cols) })
  return { ...recipe, steps }
}

export function checkSource(a: Source, b: Source) {
  if (a.names.length !== b.names.length || a.names.some((name, i) => name !== b.names[i]))
    throw new Error('原始列名或顺序不同，请选择相同的原始文件')
  if (!a.digest || !b.digest) throw new Error('无法在此环境中核对原始数据，请使用 HTTPS 或本机环境')
  if (a.rows !== b.rows || a.digest !== b.digest)
    throw new Error('原始记录数、行序、类型或数值不一致，已停止复算')
}

function canonical(value: unknown) {
  return JSON.stringify(value, (_, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : item,
  )
}
export function sameRecipe(a: Recipe, b: Recipe) {
  return (
    a === b ||
    (a.source.digest === b.source.digest &&
      a.source.rows === b.source.rows &&
      a.filter === b.filter &&
      a.seed === b.seed &&
      canonical(a.steps) === canonical(b.steps))
  )
}

export function sourceRows(data: DataRow[], recipe: Recipe) {
  if (!recipe.steps.some((s) => s.kind === 'score' || s.kind === 'compute')) return data
  return data.map((row) =>
    Object.fromEntries(
      recipe.source.names.map((name) => [name, Object.hasOwn(row, name) ? row[name] : undefined]),
    ),
  )
}
export function replaySteps(source: DataRow[], recipe: Recipe) {
  let inverse: LongStep | undefined
  let data = source
  let columns: Variable[] = recipe.source.names.map((name) => ({ name }))
  for (const step of recipe.steps) {
    if (step.kind === 'settings') {
      const names = new Set(columns.map((c) => c.name))
      const applied = new Map(step.columns.map((c) => [c.name, c]))
      if (applied.size !== step.columns.length || step.columns.some((c) => !names.has(c.name)))
        throw new Error('变量设置重复或引用了不存在的列')
      columns = columns.map(({ name, scored, reversed }) => ({
        name,
        scored,
        reversed,
        ...applied.get(name),
      }))
    } else if (step.kind === 'wide' || step.kind === 'long') {
      const next = reshape(data, columns, step)
      data = next.data
      columns = next.columns
      inverse = next.inverse
    } else if (step.kind === 'score') {
      const next = addScale(data, columns, step.rule)
      data = next.data
      columns = next.columns
    } else {
      const current = calculate(columns, data)
      data = computeColumn(
        step.name,
        step.expression,
        current.dataCols,
        data,
        current.dataRows,
        step.seed,
      )
      columns = [
        { name: step.name, reversed: reverseFormula(step.expression) || undefined },
        ...columns,
      ]
    }
  }
  return { data, columns, inverse }
}

export function materialize(source: DataRow[], recipe: Recipe) {
  const { data, columns, inverse } = replaySteps(source, recipe)
  return { data, inverse, ...calculate(columns, data, recipe.filter, recipe.seed) }
}

export function describeSteps(recipe: Recipe) {
  const lines = recipe.steps.map((step) => {
    if (step.kind === 'wide' || step.kind === 'long') return describeShape(step)
    if (step.kind === 'score') return '计分 ' + describeRule(step.rule, true)
    if (step.kind === 'compute')
      return (
        '生成 ' +
        step.name +
        ' = ' +
        step.expression +
        (step.expression.includes('random') ? '，种子 ' + step.seed : '')
      )
    if (!step.columns.length) return '清除变量设置'
    return step.columns
      .map((c) => {
        const d = c.subVars?.discrete
        return (
          c.name +
          '（' +
          [
            c.missingRange ? '缺失区间 ' + c.missingRange.join(' 至 ') : '',
            c.missingValues?.length ? '缺失编码 ' + c.missingValues.join('、') : '',
            c.missingMethod
              ? c.missingMethod + (c.missingRefer ? '，参考 ' + c.missingRefer : '')
              : '',
            c.subVars?.standard ? '标准化' : '',
            c.subVars?.center ? '中心化' : '',
            d ? d.method + ' ' + d.groups + ' 组' : '',
          ]
            .filter(Boolean)
            .join('，') +
          '）'
        )
      })
      .join('、')
  })
  if (recipe.filter)
    lines.push(
      '筛选 ' + recipe.filter + (recipe.filter.includes('random') ? '，种子 ' + recipe.seed : ''),
    )
  return lines
}
