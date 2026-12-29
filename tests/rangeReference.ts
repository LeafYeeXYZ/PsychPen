// 可选的原生 R 数值对照。固定分段边界及随机种子，直接通过管道传递结果。
import { execFileSync } from 'node:child_process'

import { studentizedRange } from '../packages/psychpen/src/core/distribution/range.ts'

const x = [0.01, 0.2, 1, 2, 3, 4, 5, 6, 8, 10, 20, 50]
const output = execFileSync('Rscript', ['--vanilla', '-'], {
  encoding: 'utf8',
  input: `
    options(digits=17)
    grid <- expand.grid(k=c(2,3,4,6,7,10,20,40,100,141),
      df=c(2,2.001,2.17,3,3.5,4,5.2,7.5,10.3,15,30,60,90,100,100.1,119,120,
           200,800,800.1,2000,5000,5100.1,10000,25000,25001,1e6))
    upper <- function(q,k,df) ptukey(q,k,df,lower.tail=FALSE)
    write.table(cbind(grid,qtukey(.95,grid$k,grid$df),
      sapply(c(${x.join(',')}),upper,k=grid$k,df=grid$df)),row.names=FALSE,col.names=FALSE)
    set.seed(313)
    k <- sample(2:141,2000,TRUE)
    df <- 2*exp(runif(length(k),0,10))
    q <- runif(length(k),0,21)
    write.table(cbind(k,df,qtukey(.95,k,df),q,upper(q,k,df)),row.names=FALSE,col.names=FALSE)
  `,
})
// Report the worst discrepancies alongside their inputs. R defaults are kept
// for comparison. Independent numerical references determine accuracy in CI.
let worstP: number[] = [],
  worstQ: number[] = []
let maxP = 0,
  maxQ = 0,
  count = 0
const lines = output.trim().split(/\r?\n/)
for (const line of lines) {
  const [k, df, critical, ...values] = line.split(/\s+/).map(Number)
  const range = studentizedRange(k, df)
  const q95 = range.critical95()
  if (!(q95 > 0 && Math.abs(range.p(q95) - 0.05) <= 1e-12))
    throw new Error('Invalid critical value: ' + [k, df, q95])
  if (Math.abs(q95 - critical) > maxQ) worstQ = [k, df]
  maxQ = Math.max(maxQ, Math.abs(q95 - critical))
  const points = values.length === 2 ? values.splice(0, 1) : x
  let previous = 1
  for (const [i, point] of points.entries()) {
    const p = range.p(point)
    if (!(p >= 0 && p <= 1)) throw new Error('Invalid probability: ' + [k, df, point, p])
    if (p > previous + 1e-12) throw new Error('Increasing upper tail: ' + [k, df, point, p])
    previous = p
    if (Math.abs(p - values[i]) > maxP) worstP = [k, df, point]
    maxP = Math.max(maxP, Math.abs(p - values[i]))
    count++
  }
}
console.log('ptukey', count, maxP, worstP, 'qtukey', lines.length, maxQ, worstQ)
if (!(count === 5240 && lines.length === 2270 && Number.isFinite(maxP + maxQ)))
  throw new Error('学生化极差对照不完整')
