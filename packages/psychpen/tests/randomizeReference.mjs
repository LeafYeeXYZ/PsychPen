import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { randomizeRows } from '../src/sheet.ts'

const runs = 10000
const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  input: `
    allocate <- function(weights, n) {
      q <- n * weights / sum(weights)
      a <- floor(q)
      stopifnot(!anyDuplicated(n * weights %% sum(weights)))
      idx <- order(q-a, decreasing=TRUE)[seq_len(n-sum(a))]
      a[idx] <- a[idx]+1
      cat(a, "\\n")
    }
    sizes <- c(11, 17, 23, 29, 31)
    allocate(sizes, 43)
    allocate(sizes, 211)
    allocate(c(1, 2, 3, 5), sum(sizes))
    for (p in list(dhyper(0:3,3,4,3), dbinom(0:3,3,3/7))) {
      cat(qbinom(1e-6,${runs},p),qbinom(1-1e-6,${runs},p), "\\n")
    }
  `,
})
const [single, repeated, groups, hyper, binomial] = reference
  .trim()
  .split(/\r?\n/)
  .map((line) => line.trim().split(/\s+/).map(Number))
const levels = [11, 17, 23, 29, 31].flatMap((size, level) => Array(size).fill(level))
const sample = (size, replacement) => ({ kind: 'sample', size, replacement })
for (let seed = 0; seed < 100; seed++) {
  for (const [plan, expected] of [
    [sample(43, false), single],
    [sample(211, true), repeated],
  ]) {
    const { draws } = randomizeRows(levels, plan, seed)
    assert.deepEqual(
      expected.map((_, i) => draws.filter((row) => levels[row] === i).length),
      expected,
    )
  }
  const { values } = randomizeRows(levels, { kind: 'ratios', values: [1, 2, 3, 5] }, seed)
  assert.deepEqual(
    groups.map((_, i) => values.filter((g) => g === i + 1).length),
    groups,
  )
}
// The two runtimes have different random streams. Compare the distribution of hits
// in the first three of seven rows to the exact finite-population laws.
for (const [replacement, bounds] of [
  [false, hyper],
  [true, binomial],
]) {
  const hits = [0, 0, 0, 0]
  for (let seed = 0; seed < runs; seed++) {
    const result = randomizeRows(Array(7).fill(1), sample(3, replacement), seed)
    hits[result.draws.filter((row) => row < 3).length]++
  }
  hits.forEach((n, i) => assert.ok(bounds[i] <= n && n <= bounds[i + 4]))
  console.log({ replacement, hits, bounds })
}
console.log('All 300 allocations matched R quotas.')
