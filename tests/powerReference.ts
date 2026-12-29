// Quadrature for t and Poisson mixtures for F provide checks independent of R’s pt and pf.
import { execFileSync } from 'node:child_process'

import { noncentralPower } from '../packages/psychpen/src/core/distribution/noncentral.ts'
import { calculatePower, type PowerOptions } from '../packages/psychpen/src/core/power.ts'

const data = execFileSync('Rscript', ['--vanilla', 'tests/powerReference.R'], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 ** 2,
})
const kinds: PowerOptions['kind'][] = [
  'one',
  'paired',
  'independent',
  'anova',
  'regression',
  'correlation',
]
const counts = [0, 0, 0]
const maxima = { t: 0, oneTailed: 0, f: 0, sizePower: 0, power: 0, sensitivity: 0 }
const pause = () => Promise.resolve()
let designs = 0,
  boundaries = 0
for (const line of data.trim().split(/\r?\n/)) {
  const [type, ...row] = line.trim().split(/\s+/).map(Number)
  function compare(key: keyof typeof maxima, value: number, ref: number, tol: number) {
    const error = Math.abs(value - ref)
    if (!(error < tol)) throw Error([key, value, ref, error, ...row].join(' '))
    maxima[key] = Math.max(maxima[key], error)
  }
  if (type === 0) {
    const [test, alpha, df1, df2, lambda, expected] = row
    counts[test]++
    compare(
      test === 2 ? 'f' : test === 1 ? 'oneTailed' : 't',
      noncentralPower(alpha, df1, df2, test === 1)(lambda),
      expected,
      1e-10,
    )
    continue
  }
  const [
    id,
    one,
    alpha,
    target,
    groups,
    predictors,
    tested,
    loss,
    n,
    effect,
    k,
    size,
    recruit,
    actual,
    known,
    sensitivity,
  ] = row
  const options: PowerOptions = {
    kind: kinds[id - 1],
    alternative: one ? 'one' : 'two',
    alpha,
    target,
    groups,
    predictors,
    tested,
    loss,
    effect,
    mode: 'size',
  }
  const result = await calculatePower(options, pause)
  if (result.k !== k || result.n !== size || result.recruit !== recruit || !(result.p >= target))
    throw Error('人数不一致 ' + row.join(' '))
  const min =
    options.kind === 'correlation' ? 4 : options.kind === 'regression' ? predictors + 2 : 2
  if (size > min) {
    const previous = await calculatePower({ ...options, mode: 'power', number: size - 1 }, pause)
    if (!(previous.p < target)) throw Error('未求得最小整数人数')
    boundaries++
  }
  const fixed = await calculatePower({ ...options, mode: 'power', number: n }, pause)
  const smallest = await calculatePower({ ...options, mode: 'sensitivity', number: n }, pause)
  if (smallest.p < target || Math.abs(smallest.p - target) > 1e-9)
    throw Error('敏感性分析未达到目标')
  compare('sizePower', result.p, actual, 1e-8)
  compare('power', fixed.p, known, 1e-8)
  compare('sensitivity', smallest.e, sensitivity, 1e-8)
  designs++
}
console.log({ counts, designs, boundaries, maxima })
