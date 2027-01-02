import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { aggregateTrials } from '../src/descriptive.ts'

const trials = Array.from({ length: 8 * 2 * 2 * 2 * 40 }, (_, index) => {
  const i = index + 1
  const subject = i % 43 ? index % 8 : null
  const a = i % 47 ? Math.floor(index / 8) % 2 : null
  const b = Math.floor(index / 16) % 2
  const block = Math.floor(index / 32) % 2
  const practice = i % 17 === 0
  const outcome = i % 11 === 0 ? 'omission' : i % 13 === 0 ? 'error' : 'correct'
  const rt =
    i % 19 === 0
      ? null
      : i % 23 === 0
        ? 75
        : i % 29 === 0
          ? 1100
          : 250 + ((i * 127) % 200) + 45 * a + 25 * b + 10 * block + (i % 7 === 0 ? 270 : 0)
  return [subject, a, b, block, practice, outcome, rt]
})
const [subject, a, b, block, practice, outcome, rt] = trials[0].map((_, j) =>
  trials.map((row) => row[j]),
)
const input = trials.map((row) => row.map((v) => v ?? 'NA').join(' ')).join('\n') + '\n'
const output = execFileSync(
  'Rscript',
  [
    '--vanilla',
    '-e',
    `
x <- read.table('stdin', col.names=c('id','a','b','block','practice','outcome','rt'))
for (method in c('subject', 'cell')) {
  reason <- with(x, ifelse(practice == 'true', 'practice',
    ifelse(is.na(id) | is.na(a), 'missingGroup',
    ifelse(outcome != 'correct', outcome,
    ifelse(is.na(rt), 'missingRT', ifelse(rt < 100, 'tooFast', ifelse(rt > 900, 'tooSlow', 'valid')))))))
  use <- which(reason == 'valid')
  by <- if (method == 'subject') 'id' else c('id','a','b','block')
  for (ix in split(use, x[use,by])) {
    times <- x$rt[ix]
    reason[ix[abs(times - mean(times)) > 1.7 * sd(times)]] <- 'outlier'
  }
  cat(paste(reason, collapse=' '), '\n', sep='')
  rows <- which(!reason %in% c('practice','missingGroup'))
  values <- do.call(rbind, lapply(split(rows, x[rows,c('id','a','b','block')]), function(ix) {
    y <- x[ix,]
    kept <- y$rt[reason[ix] == 'valid']
    rates <- table(factor(y$outcome, levels=c('correct','error','omission'))) / nrow(y)
    c(unlist(y[1,1:4]), nrow(y), length(kept), mean(kept), median(kept), sd(kept), rates)
  }))
  write.table(apply(values, 2, function(v) sprintf('%.17g', v)), row.names=FALSE, col.names=FALSE, quote=FALSE)
}
`,
  ],
  { encoding: 'utf8', input },
)
  .trim()
  .split('\n')

let error = 0
let checked = 0
for (const trim of ['subject', 'cell']) {
  const { reasons, long, wide } = aggregateTrials(
    { subject, conditions: [a, b, block], practice, outcome, rt },
    {
      minRT: 100,
      maxRT: 900,
      trim,
      sd: 1.7,
      contrasts: [{ left: [1, 0, 1], right: [0, 0, 1], metric: 'mean' }],
    },
  )
  assert.deepEqual(
    reasons.map((v) => v ?? 'valid'),
    output.shift().split(' '),
  )
  assert.equal(long.length, 64)
  assert.equal(wide.length, 8)
  const reference = new Map()
  for (let i = 0; i < long.length; i++) {
    const row = output.shift().split(' ').map(Number)
    reference.set(row.slice(0, 4).join(','), row.slice(4))
  }
  function compare(x, y) {
    assert.ok(Number.isFinite(x) && Number.isFinite(y))
    error = Math.max(error, Math.abs(x - y) / Math.max(1, Math.abs(y)))
    checked++
  }
  for (const row of long) {
    const expected = reference.get([row.subject, ...row.levels].join(','))
    assert.equal(row.total, expected[0])
    assert.equal(row.valid, expected[1])
    const values = [row.mean, row.median, row.sd, row.accuracy, row.errorRate, row.omissionRate]
    values.forEach((v, j) => compare(v, expected[j + 2]))
  }
  for (const row of wide) {
    const left = reference.get([row.subject, 1, 0, 1].join(','))
    const right = reference.get([row.subject, 0, 0, 1].join(','))
    compare(row.differences[0], left[2] - right[2])
  }
}
assert.equal(output.length, 0)
assert.ok(error <= 1e-12)
console.log(
  'Both trimming rules match R on',
  trials.length,
  'trials and',
  checked,
  'estimates. Maximum scaled error:',
  error,
)
