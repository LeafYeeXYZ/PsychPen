import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { screenResponses } from '../src/screening.ts'

// Compare with base R's run lengths, sample SD and whole-row duplicate matching.
const output = execFileSync(
  'Rscript',
  [
    '--vanilla',
    '-e',
    `
x <- expand.grid(rep(list(c(NA,1,2,3)),5))
x <- rbind(x, x[complete.cases(x), ])
i <- seq_len(nrow(x))
times <- (i %% 7) + 1
times[i %% 17 == 0] <- NA
run <- apply(x, 1, function(v) {
  a <- rle(v)
  max(0, a$lengths[!is.na(a$values)])
})
s <- apply(x, 1, sd, na.rm=TRUE)
miss <- rowMeans(is.na(x))
duplicate <- complete.cases(x) & (duplicated(x) | duplicated(x, fromLast=TRUE))
attention <- is.na(x[,1]) | x[,1] != 1
time <- is.na(times) | times < 2 | times > 6
results <- cbind(run,s,miss,run>=3,!is.na(s)&s<=0.5,miss>=0.4,attention,time,duplicate)
write.table(apply(results, 2, function(v) sprintf("%.17g", v)),
            row.names=FALSE, col.names=FALSE, quote=FALSE)
`,
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split('\n')
const patterns = Array.from({ length: 4 ** 5 }, (_, i) =>
  Array.from({ length: 5 }, (_item, j) => Math.floor(i / 4 ** j) % 4 || undefined),
)
const all = [...patterns, ...patterns.filter((row) => row.every(Number.isFinite))]
const items = all[0].map((_, j) => all.map((row) => row[j]))
const result = screenResponses(items, {
  minRun: 3,
  maxSD: 0.5,
  missingRate: 0.4,
  minTime: 2,
  maxTime: 6,
  duration: all.map((_, i) => ((i + 1) % 17 ? ((i + 1) % 7) + 1 : undefined)),
  attention: [{ responses: items[0], expected: 1 }],
})
assert.equal(output.length, all.length)
let error = 0
for (const [i, row] of result.rows.entries()) {
  const [run, sd, missing, ...flags] = output[i].split(' ').map(Number)
  assert.equal(row.longestRun, run)
  assert.equal(row.missingRate, missing)
  if (Number.isNaN(sd)) assert.equal(row.sd, undefined)
  else error = Math.max(error, Math.abs(row.sd - sd))
  assert.deepEqual(
    row.flags,
    ['run', 'sd', 'missing', 'attention', 'duration', 'duplicate'].filter((_, j) => flags[j]),
  )
}
assert.ok(error < 1e-14)
console.log('All six checks match R across', all.length, 'rows. Maximum absolute SD error:', error)
