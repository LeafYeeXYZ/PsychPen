import { latentModel, type LatentInput } from '../src/core/latent/index.ts'
import type { Matrix } from '../src/core/matrix.ts'
import { adjustPValues } from '../src/distributions.ts'
import { comparisons, reference } from './numericReference.ts'

type Fixture = {
  id: string
  params: LatentInput
  groups: (number | null)[][][]
  expected: Record<string, (number | null)[] | number | Matrix>
}
const fixtures: Fixture[] = JSON.parse(reference('latentReference'))
const { check, report } = comparisons()
function holm(rows: Matrix) {
  const p = adjustPValues(
    rows.map((r) => r[5]),
    'holm',
  )
  return rows.map((row, i) => [...row, p[i]])
}
function sort(rows: Matrix) {
  return rows.toSorted((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
}
let steps = 0
for (const fixture of fixtures) {
  const { params, groups, expected, id } = fixture
  const input = {
    ...params,
    groups: groups.map((group) => group.map((c) => Float64Array.from(c, (v) => v ?? NaN))),
  }
  const actual = latentModel(input)
  const entries: Record<string, number[] | Matrix | undefined> = {
    n: actual.n,
    fit: actual.fit,
    loadings: actual.loadings,
  }
  if ('steps' in actual) {
    Object.assign(entries, {
      quality: actual.quality,
      htmt: actual.htmt,
      correlations: actual.correlations,
      single: actual.single,
      means: holm(actual.means),
      refinedMeans: id === 'binary groups' ? holm(actual.means) : undefined,
    })
    for (const { level, fit, diff } of actual.steps) {
      entries['step' + level] = fit
      entries['diff' + level] = diff
      steps++
    }
  } else {
    Object.assign(entries, {
      paths: actual.paths,
      effects: actual.effects,
      r2: sort(actual.r2),
      diff: holm(actual.diff),
      covariances: actual.covariances,
      lrt: actual.lrt,
      bootstrap: actual.boot?.rows,
      used: [actual.boot?.used ?? 0],
    })
  }
  for (const [key, value] of Object.entries(expected)) {
    const values = entries[key]
    if (!values) throw Error('缺少结果 ' + id + ' ' + key)
    const target =
      key === 'r2' && Array.isArray(value) && value.every(Array.isArray) ? sort(value) : value
    const label = key === 'r2' ? key : key.replace(/\d+$/, '')
    const tolerance = ['n', 'used'].includes(label)
      ? 0
      : label === 'means' && id === 'binary groups'
        ? 3e-4
        : label === 'refinedMeans' || label === 'bootstrap'
          ? 1e-5
          : 1e-4
    const observed = values.flat()
    const expectedValues = typeof target === 'number' ? [target] : target.flat()
    check(label, observed, expectedValues, tolerance, id + ' ' + key)
    if (['fit', 'single', 'step'].includes(label)) {
      // CFA prepends the fit status to the chi-square, df and p-value.
      const i = 'steps' in actual ? 3 : 2
      const p = expectedValues[i]
      if (
        p !== null &&
        p > 0 &&
        p < 1e-8 &&
        !(Math.abs(Math.log(observed[i]) / Math.log(p) - 1) <= tolerance)
      )
        throw Error([id, key, 'log(p)', observed[i], p].join(' '))
    }
  }
}
console.log(fixtures.length + ' 个模型，' + steps + ' 层等价性约束')
report()
