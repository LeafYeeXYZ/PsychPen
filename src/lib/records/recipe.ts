import type { DataRow, Variable } from '../../types'
import { calculate, computeColumn } from '../calculates/pipeline'
import { tx } from '../locale'
import type { Field } from '../study/fields'
import { fieldText } from '../study/labels'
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
// Chunking bounds peak memory. Row order and value types are part of the source identity.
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
    throw new Error(
      tx(
        '原始列名或顺序不同，请选择相同的原始文件',
        'Column names or order differ. Select the original file',
      ),
    )
  if (!a.digest || !b.digest)
    throw new Error(
      tx(
        '无法在此环境中核对原始数据，请使用 HTTPS 或本机环境',
        'Open via HTTPS or localhost to verify the original data',
      ),
    )
  if (a.rows !== b.rows || a.digest !== b.digest)
    throw new Error(
      tx(
        '原始记录数、行序、类型或数值不一致，已停止复算',
        'Rerun stopped. The row count, order, types or values differ from the original data',
      ),
    )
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
        throw new Error(
          tx(
            '变量设置重复或引用了不存在的列',
            'Duplicate settings or references to missing columns',
          ),
        )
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
    if (step.kind === 'score') return tx('计分 {0}', 'Score {0}', describeRule(step.rule, true))
    if (step.kind === 'compute')
      return tx(
        '生成 {0} = {1}{2}',
        'Compute {0} = {1}{2}',
        step.name,
        step.expression,
        step.expression.includes('random') ? tx('，种子 {0}', ', seed {0}', step.seed) : '',
      )
    if (!step.columns.length) return tx('清除变量设置', 'Clear variable settings')
    return step.columns
      .map((c) => {
        const d = c.subVars?.discrete
        return tx(
          '{0}（{1}）',
          '{0} ({1})',
          c.name,
          [
            c.missingRange
              ? tx('缺失区间 {0}', 'Missing range {0}', c.missingRange.join(tx(' 至 ', ' to ')))
              : '',
            c.missingValues?.length
              ? tx('缺失编码 {0}', 'Missing codes {0}', c.missingValues.join(tx('、', ', ')))
              : '',
            c.missingMethod
              ? fieldText(c.missingMethod) +
                (c.missingRefer ? tx('，参考 {0}', ', reference {0}', c.missingRefer) : '')
              : '',
            c.subVars?.standard ? tx('标准化', 'Standardize') : '',
            c.subVars?.center ? tx('中心化', 'Center') : '',
            d ? tx('{0} {1} 组', '{0} ({1} groups)', fieldText(d.method), d.groups) : '',
          ]
            .filter(Boolean)
            .join(tx('，', ', ')),
        )
      })
      .join(tx('、', ', '))
  })
  if (recipe.filter)
    lines.push(
      tx(
        '筛选 {0}{1}',
        'Filter {0}{1}',
        recipe.filter,
        recipe.filter.includes('random') ? tx('，种子 {0}', ', seed {0}', recipe.seed) : '',
      ),
    )
  return lines
}
