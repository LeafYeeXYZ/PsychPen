// 在项目根目录运行 node tests/basicReference.ts，输入和基准值全部由本机 R 生成。
import { execFileSync } from 'node:child_process'

import { PeerAnova } from '../packages/psychpen/src/core/anova/peer.ts'
import { pairedDifference, sphericity } from '../packages/psychpen/src/core/anova/repeated.ts'
import { shapiroWilk } from '../packages/psychpen/src/core/nonparam/shapiro.ts'

const reference = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 ** 2,
  input: `
    set.seed(314)
    emit <- function(...) cat(sprintf("%.17g", c(...)), "\\n")
    for (n in c(3:13, 25, 100, 240, 1000, 4999, 5000)) for (i in 1:12) {
      x <- switch(as.character(i %% 4), "0"=rt(n, 3), "1"=rnorm(n),
                  "2"=runif(n), "3"=round(rnorm(n), 1))
      sw <- shapiro.test(x)
      emit(1, n, sw$statistic, sw$p.value, x)
    }
    for (k in c(3:8,12,16)) for (n in c(k, k+1, 30, 120)) for(i in 1:3) {
      y <- matrix(rnorm(n*k),n,k) + rnorm(n)
      y[,1] <- y[,1]*i
      s <- crossprod(residuals(lm(y ~ 1)) %*% (diag(k)-1/k))
      gg <- sum(diag(s))^2 / ((k-1)*sum(s^2))
      hf <- min(1, (n*(k-1)*gg-2)/((k-1)*(n-1-(k-1)*gg)))
      w <- if(qr(s)$rank < k-1) list(statistic=NA_real_,p.value=NA_real_) else mauchly.test(lm(y ~ 1), X=~1)
      f <- n*sum((colMeans(y)-mean(y))^2)*(n-1)/sum(diag(s))
      df <- (k-1)*c(gg,hf)
      pairs <- combn(k,2,function(idx) {
        t <- t.test(y[,idx[1]],y[,idx[2]],paired=TRUE)
        c(t$estimate,t$stderr,t$statistic,t$p.value)
      })
      emit(k,n,w$statistic,w$p.value,gg,hf,f,pf(f,df,df*(n-1),lower.tail=FALSE),y,pairs)
    }
  `,
})
const max = { w: 0, p: 0, mauchly: 0, corrections: 0, paired: 0 }
const shapiro = shapiroWilk()
let samples = 0,
  designs = 0,
  pairs = 0,
  singular = 0
for (const line of reference.trim().split(/\r?\n/)) {
  const [k, n, w, p, ...data] = line.trim().split(/\s+/).map(Number)
  if (k === 1) {
    const result = shapiro(data)
    max.w = Math.max(max.w, Math.abs(result.w - w))
    max.p = Math.max(max.p, Math.abs(result.p - p))
    samples++
    continue
  }
  const [gg, hf, f, pGG, pHF, ...values] = data
  const cols = Array.from({ length: k }, (_, i) => values.slice(i * n, (i + 1) * n))
  const dist = cols.map(() => new Float64Array(k))
  let at = n * k
  for (let i = 0; i < k - 1; i++)
    for (let j = i + 1; j < k; j++) {
      const pair = pairedDifference(cols[i], cols[j])
      dist[i][j] = dist[j][i] = pair.variance
      for (const v of [pair.diff, pair.se, pair.t, pair.p])
        max.paired = Math.max(max.paired, Math.abs(v - values[at++]))
      pairs++
    }
  const model = new PeerAnova(cols)
  const test = sphericity(dist, n, model.f)
  const [g, h] = test.corrections
  if (Number.isNaN(w) && Number.isNaN(test.w) && Number.isNaN(p) && Number.isNaN(test.p)) singular++
  else max.mauchly = Math.max(max.mauchly, Math.abs(test.w - w), Math.abs(test.p - p))
  max.corrections = Math.max(
    max.corrections,
    Math.abs(gg - g.epsilon),
    Math.abs(hf - h.epsilon),
    Math.abs(f - model.f),
    Math.abs(pGG - g.p),
    Math.abs(pHF - h.p),
  )
  designs++
}
console.log({ samples, designs, pairs, singular, max })
if (
  samples !== 204 ||
  designs !== 96 ||
  pairs !== 3228 ||
  singular !== 1 ||
  !Object.values(max).every((v) => v < 1e-9)
)
  throw new Error('正态性或重复测量与 R 对照不符')
