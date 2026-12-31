import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { factorialRepeatedMeasuresAnova } from '../src/anova.ts'

const data = execFileSync(
  'Rscript',
  [
    '-e',
    `
suppressPackageStartupMessages(library(afex))
suppressPackageStartupMessages(library(emmeans))
options(digits=17)
x <- carData::OBrienKaiser
x$id <- seq_len(nrow(x))
long <- reshape(x, varying=list(names(x)[3:17]), v.names="y", direction="long", timevar="j")
long$phase <- factor((long$j-1)%/%5+1)
long$hour <- factor((long$j-1)%%5+1)
fit <- aov_ez("id","y",long,between=c("treatment","gender"),within=c("phase","hour"))
s <- summary(fit$Anova,multivariate=FALSE)
m <- emmeans(fit,~phase|treatment,model="multivariate")
emit <- function(x) write.table(x,sep=",",quote=FALSE,col.names=FALSE,row.names=FALSE)
emit(x)
cat("---\\n")
emit(cbind(rownames(s$univariate.tests),s$univariate.tests))
cat("---\\n")
emit(cbind(rownames(s$sphericity.tests),s$sphericity.tests,s$pval.adjustments))
cat("---\\n")
emit(as.data.frame(m))
cat("---\\n")
emit(as.data.frame(pairs(m,adjust="none")))
`,
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split('---\n')
  .map((block) =>
    block
      .trim()
      .split('\n')
      .map((x) => x.split(',')),
  )
const [rows, tests, spheres, means, pairs] = data
const fit = await factorialRepeatedMeasuresAnova(
  {
    between: { treatment: rows.map((r) => r[0]), gender: rows.map((r) => r[1]) },
    samples: Array.from({ length: 15 }, (_, j) => rows.map((r) => Number(r[j + 2]))),
    within: [
      { name: 'phase', levels: [1, 2, 3] },
      { name: 'hour', levels: [1, 2, 3, 4, 5] },
    ],
  },
  { marginal: ['treatment', 'phase'], simple: { test: ['phase'], by: ['treatment'] } },
)
let checks = 0,
  max = 0
function check(values, expected) {
  assert.equal(values.length, expected.length)
  values.forEach((v, i) => {
    const error = Math.abs(v - expected[i]) / Math.max(1, Math.abs(expected[i]))
    assert.ok(error <= 1e-12, JSON.stringify([values, expected]))
    max = Math.max(max, error)
    checks++
  })
}
for (const e of fit.main) {
  const term = e.names.join(':')
  check([e.ss, e.df1, e.errorSS, e.df2, e.f, e.p], tests.find((row) => row[0] === term).slice(1))
  if (e.sphericity) {
    const { w, p, gg, hf } = e.sphericity
    const [, rw, rp, rgg, pg, rhf, ph] = spheres.find((row) => row[0] === term)
    check(
      [w, p, gg, e.corrections[0].p, hf, e.corrections[1].p],
      [rw, rp, rgg, pg, Math.min(1, rhf), ph],
    )
  }
}
for (const {
  levels: [group, phase],
  mean,
  se,
  df,
  low,
  high,
} of fit.marginal.means)
  check(
    [mean, se, df, low, high],
    means.find((row) => row[1] === group && Number(row[0].replace('X', '')) === phase).slice(2),
  )
for (const slice of fit.simple) {
  const expected = pairs.filter((row) => row[1] === slice.levels[0])
  slice.pairs.forEach(({ diff, se, df, t, p }, i) =>
    check([diff, se, df, t, p], expected[i].slice(2)),
  )
}
console.log({ checks, max })
