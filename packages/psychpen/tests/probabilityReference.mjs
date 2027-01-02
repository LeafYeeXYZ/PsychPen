import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { distributionDensity, distributionProbability } from '../src/distributions.ts'

const distributions = [
  { name: 'norm', d: { kind: 'normal', mean: 2.3, sd: 1.7 } },
  { name: 't', d: { kind: 't', df: 4.25 } },
  { name: 'chisq', d: { kind: 'chi', df: 5.5 } },
  { name: 'f', d: { kind: 'f', df1: 5, df2: 30 } },
  { name: 'binom', d: { kind: 'binomial', trials: 10, prob: 0.3 } },
  { name: 'pois', d: { kind: 'poisson', lambda: 4 } },
  { name: 'binom', d: { kind: 'binomial', trials: 100000, prob: 0.5 } },
  { name: 'pois', d: { kind: 'poisson', lambda: 100000 } },
  { name: 'chisq', d: { kind: 'chi', df: 100000 } },
  { name: 'f', d: { kind: 'f', df1: 100000, df2: 100000 } },
]
const values = [-3, -1, 0, 1, 2, 3, 5, 7, 12, 30, 100, 49999, 50023, 99999, 100001]
const probabilities = [0, 1e-10, 0.005, 0.025, 0.05, 0.1, 0.25, 0.5, 0.75, 0.99, 1]
const lines = distributions.map(({ name, d }) => {
  const args = Object.values(d).slice(1).join(',')
  const offset = name === 'binom' || name === 'pois' ? 1 : 0
  return `cat(d${name}(x,${args}), p${name}(x,${args}), p${name}(x-${offset},${args},lower.tail=FALSE), q${name}(p,${args}), q${name}(p,${args},lower.tail=FALSE), "\\n")`
})
const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  input: `options(digits=17)
 x <- c(${values.join(',')})
 p <- c(${probabilities.join(',')})
 ${lines.join('\n')}`,
})
  .trim()
  .split(/\s+/)
  .map((v) => Number(v.replace('Inf', 'Infinity')))

let index = 0,
  maximum = 0
for (const { d } of distributions) {
  const solve = (q) => distributionProbability(d, q)
  const numbers = [
    ...values.map((x) => distributionDensity(d, x)),
    ...values.map((value) => solve({ region: 'left', value }).probability),
    ...values.map((value) => solve({ region: 'right', value }).probability),
    ...probabilities.map((probability) => solve({ region: 'left', probability }).upper),
    ...probabilities.map((probability) => solve({ region: 'right', probability }).lower),
  ]
  for (const value of numbers) {
    const expected = reference[index++]
    const error =
      value === expected ? 0 : Math.abs(value - expected) / Math.max(1, Math.abs(expected))
    assert.ok(error <= 1e-12, `${d.kind} at ${index} returned ${value}, R returned ${expected}`)
    maximum = Math.max(maximum, error)
  }
}
assert.equal(index, reference.length)
console.log(`${index} distribution checks against R passed. Maximum scaled difference ${maximum}.`)
