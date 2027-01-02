import { randomizeRows } from 'psychpen/sheet'

import type { DataRow, Variable } from '../../types'
import { calculate, computeColumn } from '../calculates/pipeline'
import { tx } from '../locale'
import { replayExperiment, type ExperimentStep } from '../study/experiment'
import type { Field } from '../study/fields'
import { addRandomColumn, randomFrame, type RandomStep } from '../study/randomization'
import { appendResults, type ResultStep } from '../study/resultColumns'
import { addScale, reverseFormula, type ScaleRule } from '../study/score'
import { reshape, type Shape, type LongStep } from '../study/waves'
import { shortId } from '../utils'

type ColumnSetting = Pick<
  Variable,
  'name' | 'missingRange' | 'missingValues' | 'missingMethod' | 'missingRefer' | 'subVars' | 'dummy'
>
type Step =
  | ResultStep
  | Shape
  | ExperimentStep
  | RandomStep
  | { kind: 'score'; rule: ScaleRule }
  | { kind: 'settings'; columns: ColumnSetting[] }
  | { kind: 'compute'; name: string; expression: string; seed: number }
export interface Recipe {
  source: { names: string[]; rows: number }
  steps: Step[]
  filter: string
  seed: number
}
export interface Study {
  lastScales?: string[]
  fields?: Field[]
  inverse?: LongStep
  id: string
  revision: number
  recipe: Recipe
}

function settings(cols: Variable[]): ColumnSetting[] {
  return cols
    .filter(
      (c) =>
        !c.derived &&
        (c.missingValues?.length || c.missingRange || c.missingMethod || c.subVars || c.dummy),
    )
    .map(({ name, missingMethod, missingValues, missingRefer, missingRange, subVars, dummy }) => ({
      name,
      missingMethod,
      missingRange,
      missingValues,
      missingRefer,
      subVars,
      dummy,
    }))
}

export function newStudy(data: DataRow[], cols: Variable[], filter = ''): Study {
  const names = cols.filter((c) => !c.derived).map((c) => c.name)
  const configured = settings(cols)
  return {
    id: shortId(),
    revision: 1,
    recipe: {
      source: { names, rows: data.length },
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

export function sourceRows(data: DataRow[], recipe: Recipe) {
  if (
    !recipe.steps.some(
      (s) =>
        s.kind === 'score' || s.kind === 'compute' || s.kind === 'random' || s.kind === 'analysis',
    )
  )
    return data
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
    } else if (step.kind === 'experiment') {
      const next = replayExperiment(data, columns, step)
      data = next.data
      columns = next.columns
      inverse = undefined
    } else if (step.kind === 'score') {
      const next = addScale(data, columns, step.rule)
      data = next.data
      columns = next.columns
    } else if (step.kind === 'analysis') {
      const next = appendResults(data, columns, step)
      data = next.data
      columns = next.columns
    } else if (step.kind === 'random') {
      const current = calculate(columns, data, step.filter, step.filterSeed)
      const { strata } = randomFrame(data, current, step)
      const { values } = randomizeRows(strata, step.plan, step.seed)
      const next = addRandomColumn(data, columns, step.name, values)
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
