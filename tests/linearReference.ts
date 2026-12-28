// 在项目根目录执行 node tests/linearReference.ts，仅需 R 自带 stats。
import { execFileSync } from 'node:child_process'

import { ancova } from '../packages/psychpen/src/core/anova/ancova.ts'
import { factorial } from '../packages/psychpen/src/core/anova/factorial.ts'
import { manova } from '../packages/psychpen/src/core/anova/manova.ts'

const reference = execFileSync('Rscript', ['--vanilla', 'tests/linearReference.R'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 ** 2,
})
const pause = () => Promise.resolve()
const counts = [0, 0, 0, 0]
const max = {
  effect: 0,
  sphericity: 0,
  pairs: 0,
  ancova: 0,
  estimates: 0,
  multivariate: 0,
  univariate: 0,
}
let checked = 0,
  comparisons = 0,
  probes = 0,
  pError = 0
for (const line of reference.trim().split(/\r?\n/)) {
  const [kind, n, a, b, c, ...data] = line.trim().split(/\s+/).map(Number)
  counts[kind - 1]++
  let at = 0
  const take = (size: number) => data.slice(at, (at += size))
  const check = (key: keyof typeof max, values: number[], ...probabilities: number[]) => {
    for (const [i, value] of values.entries()) {
      const expected = data[at++]
      const diff = Math.abs(expected - value)
      const error = diff / Math.max(1, Math.abs(expected))
      if (!(error < 1e-9))
        throw new Error(
          `模型 ${kind} #${counts[kind - 1]} 的 ${key}[${i}] 偏差过大，TS ${value}，R ${expected}`,
        )
      max[key] = Math.max(max[key], error)
      if (probabilities.includes(i)) pError = Math.max(pError, diff)
      checked++
    }
  }
  if (kind <= 2) {
    const cells = Array.from({ length: a }, () => Array.from({ length: b }, () => Array<number>()))
    if (kind === 1) {
      const sizes = take(a * b)
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) cells[i][j] = take(sizes[i * b + j])
    } else {
      const codes = take(n)
      for (let j = 0; j < b; j++) for (const g of codes) cells[g][j].push(data[at++])
    }
    const fit = await factorial(cells, kind === 2, pause)
    const verify = (v: (typeof fit.main)[number]) =>
      check('effect', [v.ss, v.df1, v.df2, v.mse, v.f, v.p, v.eta, v.epsilon, v.corrected], 5, 8)
    for (const row of fit.main) verify(row)
    if (fit.sphericity)
      check('sphericity', [fit.sphericity.w, fit.sphericity.p, fit.sphericity.gg], 1)
    for (const { test, pairs } of fit.simple) {
      verify(test)
      for (const { diff, se, df, t, p } of pairs) {
        check('pairs', [diff, se, df, t, p], 4)
        comparisons++
      }
    }
  } else {
    const codes = take(n)
    const controls = Array.from({ length: c }, () => take(n))
    if (kind === 3) {
      const fit = await ancova(codes, a, controls, take(n), pause)
      if (!fit.slope) throw new Error('缺少斜率检验')
      for (const { df1, df2, f, p, eta } of [fit.main, fit.slope])
        check('ancova', [df1, df2, f, p, eta], 3)
      for (const row of fit.means)
        check('estimates', [row.n, row.raw, row.value, row.se, row.low, row.high])
      for (const { difference, se, low, high, p } of fit.pairs) {
        check('estimates', [difference, se, low, high, p], 4)
        comparisons++
      }
      for (const [i, v] of fit.simple.entries()) {
        if (i % fit.pairs.length === 0) check('estimates', [v.point])
        check('estimates', [v.difference, v.se, v.low, v.high, v.p], 4)
        probes++
      }
    } else {
      const outcomes = Array.from({ length: b }, () => take(n))
      const fit = await manova(codes, a, controls, outcomes, pause)
      for (const { value, f, df1, df2, p } of fit.mult)
        check('multivariate', [value, f, df1, df2, p], 4)
      for (const { df1, df2, f, p, eta } of fit.uni) check('univariate', [df1, df2, f, p, eta], 3)
    }
  }
  if (at !== data.length) throw new Error('参考值数量不符')
}
console.log({ counts, checked, comparisons, probes, max, pError })
if (counts.join(',') !== '64,72,72,150') throw new Error('设计数量不符')
