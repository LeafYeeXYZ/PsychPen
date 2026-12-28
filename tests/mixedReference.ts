// node tests/mixedReference.ts
import { mixedModel, type MixedInput } from '../packages/psychpen/src/core/mixed/index.ts'
import { comparisons, reference } from './numericReference.ts'

type Case = {
  cols: number[][]
  slope: boolean
  ar: boolean
  label: string
  method: MixedInput['method']
  blocks: number[]
  predictions: number[]
  ref: Pick<
    ReturnType<typeof mixedModel>,
    'baseline' | 'components' | 'fixed' | 'tests' | 'means'
  > & { diagnostics: number[] }
}
const cases: Case[] = JSON.parse(reference('mixedReference'))
const { check, report } = comparisons()
for (const {
  label,
  cols: [y, ids, t, ...terms],
  slope,
  ar,
  method,
  predictions,
  blocks,
  ref,
} of cases) {
  const id = [label, method, slope ? 'slope' : 'intercept', ar ? 'AR' : 'independent'].join(' ')
  const result = mixedModel({
    method,
    predictions,
    blocks,
    ids: Uint32Array.from(ids),
    outcome: Float64Array.from(y),
    fixed: terms.map((col) => Float64Array.from(col)),
    slope: slope ? Float64Array.from(t) : undefined,
    time: ar ? Float64Array.from(t) : undefined,
  })
  for (const key of ['baseline', 'components', 'fixed', 'tests', 'means'] as const)
    check(key, result[key].flat(), ref[key].flat(), 0.0001, id)
  check('likelihood', result.fit.slice(0, 3), ref.diagnostics.slice(0, 3), 1e-8, id)
  check(
    'residuals',
    [result.fit[3], result.fit[4], result.fit[6]],
    ref.diagnostics.slice(3),
    1e-4,
    id,
  )
}
report()
