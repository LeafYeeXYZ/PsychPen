// Run with node tests/kmeansReference.ts and R's Ckmeans.1d.dp installed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { kmeans1d } from '../packages/psychpen/src/descriptive.ts'

const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  input: `
    library(Ckmeans.1d.dp)
    set.seed(325)
    for (n in c(8, 20, 60, 240, 1000)) for (i in 1:8) {
      x <- switch(i %% 4 + 1, rnorm(n), round(rnorm(n),1), rexp(n), sample(-6:6,n,replace=TRUE))
      for(k in unique(pmin(length(unique(x)),c(2,3,5,8)))) {
        fit <- Ckmeans.1d.dp(x,k)
        cat(n,k,sprintf("%.17g",sum(fit$withinss)), sprintf("%.17g",x),fit$cluster - 1, "\\n")
      }
    }
  `,
})

function within(values: number[], labels: number[], k: number) {
  const sums = new Float64Array(k)
  const counts = new Int32Array(k)
  for (let i = 0; i < values.length; i++) {
    sums[labels[i]] += values[i]
    counts[labels[i]]++
  }
  return values.reduce((s, x, i) => s + (x - sums[labels[i]] / counts[labels[i]]) ** 2, 0)
}

let identical = 0
let maxDifference = 0
const cases = reference.trim().split(/\r?\n/)
for (const line of cases) {
  const [n, k, expected, ...data] = line.trim().split(/\s+/).map(Number)
  const values = data.slice(0, n)
  const labels = kmeans1d(values, k)
  const error = Math.abs(within(values, labels, k) - expected)
  assert.equal(new Set(labels).size, k)
  assert.ok(error < 1e-9 * Math.max(1, expected), `n=${n}, k=${k}, difference=${error}`)
  maxDifference = Math.max(maxDifference, error)
  if (labels.every((label, i) => label === data[i + n])) identical++
  else {
    // Different cuts can attain the same minimum when values are tied or evenly spaced.
    const other = within(values, data.slice(n), k)
    assert.ok(Math.abs(other - within(values, labels, k)) <= 1e-12 * Math.max(1, other))
  }
}

console.log(
  `${cases.length} optimal costs, ${identical} identical partitions, max absolute difference ${maxDifference}`,
)
