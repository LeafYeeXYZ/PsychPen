import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { dummyCode } from '../src/categorical.ts'

const expected = execFileSync(
  'Rscript',
  [
    '--vanilla',
    '-e',
    `
x <- c(NA, "B", "A", "B", NA, "C", "A", "01", "1")
g <- factor(x, levels=unique(x[!is.na(x)]))
options(na.action="na.pass")
for (ref in levels(g)) {
  f <- relevel(g, ref)
  m <- model.matrix(~ f, contrasts.arg=list(f="contr.treatment"))[, -1]
  for (j in seq_len(ncol(m))) cat(ref, levels(f)[j+1], m[, j], "\\n")
}
`,
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split('\n')
const x = [null, 'B', 'A', 'B', undefined, 'C', 'A', '01', 1]
for (const line of expected) {
  const [reference, level, ...codes] = line.trim().split(' ')
  const result = dummyCode(x, reference)
  assert.deepEqual(
    result.columns.get(level),
    codes.map((value) => (value === 'NA' ? undefined : Number(value))),
  )
}
assert.equal(expected.length, 20)
console.log(
  'Dummy coding matches all',
  expected.length * x.length,
  'R model.matrix cells, including missing rows.',
)
