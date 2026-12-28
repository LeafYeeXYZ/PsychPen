// Run with node tests/plotReference.ts. R supplies observations and reference values.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import {
  densityCurve,
  histogram,
  meanError,
  meanSummary,
  boxSummary,
  quantilePairs,
} from '../packages/psychpen/src/descriptive.ts'
import { fitTrend, LinearRegressionOne, moderation } from '../packages/psychpen/src/regression.ts'

const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  input: `
    set.seed(324)
    for(n in c(8, 20, 60, 120, 240, 1000)) for(i in 1:8) {
      x <- runif(n, .15, 7)
      w <- rnorm(n, 13, 1.8)
      y <- exp(1 + .1*x + .05*x*(w-13) + rnorm(n, 0, .2))
      if (i %% 2 == 0) y <- round(y, 1)
      q <- quantile(y,c(.25,.5,.75))
      inside <- y[y >= q[1]-1.5*IQR(y) & y <= q[3]+1.5*IQR(y)]
      bins <- hist(y, breaks=seq(min(y),max(y),length.out=8), plot=FALSE, right=FALSE, include.lowest=TRUE)
      pts <- seq(min(x),max(x),length.out=9)
      nd <- data.frame(x=pts)
      a <- lm(y ~ x)
      b <- lm(y ~ log(x))
      d <- lm(log(y) ~ x, weights=y)
      e <- lm(y ~ x + I(x^2))
      int <- lm(y ~ x * w)
      at <- seq(min(w),max(w),length.out=9)
      L <- cbind(0,1,0,at)
      slopes <- drop(L %*% coef(int))
      margin <- sqrt(diag(L %*% vcov(int) %*% t(L))) * qt(.975,n-4)
      h <- bw.nrd0(y)
      grid <- seq(min(y)-3*h, max(y)+3*h, length.out=161)
      kernel <- vapply(grid,function(t) mean(dnorm(t,y,h)),numeric(1))
      p <- (1:19)/20
      result <- c(n,x,w,y,mean(y),sd(y),as.numeric(t.test(y)$conf.int),
        min(inside),q,max(inside),bins$counts,bins$density,h,kernel,qnorm(p),quantile(y,p),
        confint(a)[2,],predict(a,nd,interval="confidence"),
        predict(b,nd),exp(predict(d,nd)),predict(e,nd),
        slopes,slopes-margin,slopes+margin)
      cat(sprintf("%.17g",result),"\\n")
    }
  `,
})
function grid(v: number[]) {
  const low = Math.min(...v),
    high = Math.max(...v)
  return Array.from({ length: 9 }, (_, k) => low + ((high - low) * k) / 8)
}
const worst = new Map<string, number>()
let checks = 0
const cases = reference.trim().split(/\r?\n/)
for (const line of cases) {
  const [n, ...data] = line.trim().split(/\s+/).map(Number)
  const x = data.slice(0, n),
    w = data.slice(n, n * 2),
    y = data.slice(n * 2, n * 3)
  let pos = n * 3
  function compare(label: string, values: number[]) {
    for (const v of values) {
      const expected = data[pos++]
      const delta = Math.abs(v - expected) / Math.max(1, Math.abs(expected))
      assert(delta < 1e-8, label + ' at n = ' + n + ', estimated ' + v + ', R returned ' + expected)
      worst.set(label, Math.max(worst.get(label) ?? 0, delta))
      checks++
    }
  }
  const { mean, sd } = meanSummary(y)
  const half = meanError(n, sd, 'ci')
  assert(sd && half)
  compare('mean, SD and CI', [mean, sd, mean - half, mean + half])
  compare('box', boxSummary(y).box)
  const bins = histogram(y, { bins: 7 })
  compare('histogram', [...bins.map((b) => b.count), ...bins.map((b) => b.density)])
  const { bandwidth, points } = densityCurve(y)
  // Adaptive tail points supplement the 161 equally spaced reference locations.
  const byX = new Map(points)
  const low = Math.min(...y) - 3 * bandwidth,
    high = Math.max(...y) + 3 * bandwidth
  const kde = Array.from({ length: 161 }, (_, i) => byX.get(low + (high - low) * (i / 160)) ?? NaN)
  compare('Gaussian KDE', [bandwidth, ...kde])
  const qq = quantilePairs(null, y, 19, false).points
  compare('Q-Q', [...qq.map((pair) => pair[0]), ...qq.map((pair) => pair[1])])
  const at = grid(x)
  const interval = new LinearRegressionOne(x, y).slopeInterval()
  assert(interval)
  compare('slope CI', interval)
  const lineFit = fitTrend(x, y)
  compare('linear', at.map(lineFit.predict))
  for (const side of [0, 1])
    compare(
      'pointwise CI',
      at.map((t) => lineFit.interval(t)?.[side] ?? NaN),
    )
  for (const method of ['logarithmic', 'exponential', 'polynomial'] as const)
    compare(method, at.map(fitTrend(x, y, method).predict))
  const { slopes } = moderation(x, w, y, { points: grid(w) })
  for (const key of ['b', 'low', 'high'] as const)
    compare(
      'conditional slope and CI',
      slopes.map((s) => s[key]),
    )
  assert.equal(pos, data.length)
}
console.log(cases.length, 'samples,', checks, 'comparisons', Object.fromEntries(worst))
