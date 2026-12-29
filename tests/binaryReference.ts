// node tests/binaryReference.ts，在原始输出上核对拟合、预测区间与分类。
import { execFileSync } from 'node:child_process'

import { binaryLogit } from '../packages/psychpen/src/core/regression/binary.ts'

const data = execFileSync('Rscript', ['--vanilla', 'tests/binaryReference.R'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 ** 2,
})
const max = { coefficient: 0, likelihood: 0, probability: 0 }
const defaults = { ...max }
let models = 0,
  checked = 0,
  classifications = 0,
  ties = 0
for (const line of data.trim().split(/\r?\n/)) {
  const row = line.trim().split(/\s+/).map(Number)
  let at = 0
  const take = (size: number) => row.slice(at, (at += size))
  const [n, p, numeric] = take(3)
  const result = await binaryLogit(
    take(n),
    Array.from({ length: p }, () => take(n)),
    numeric,
    () => Promise.resolve(),
  )
  models++
  const values = {
    coefficient: result.test.flatMap((v) => v.slice(1)),
    likelihood: result.likelihood,
    probability: result.prediction.prob,
  }
  for (const errors of [defaults, max]) {
    for (const key of ['coefficient', 'likelihood', 'probability'] as const) {
      for (const value of values[key]) {
        const ref = row[at++]
        const error = Math.abs(ref - value) / Math.max(1, Math.abs(ref))
        if (!Number.isFinite(error) || (errors === max && error >= 1e-9))
          throw Error([key, models, at, ref, value, error].join(' '))
        errors[key] = Math.max(errors[key], error)
        if (errors === max) checked++
      }
    }
  }
  for (const value of result.prediction.counts.flat()) {
    if (value !== row[at++]) throw Error('分类计数不一致 ' + [models, value, row[at - 1]].join(' '))
    classifications++
  }
  const raw = take(4)
  if (result.prediction.counts.flat().some((v, i) => v !== raw[i])) ties++
  if (at !== row.length) throw Error('对照值个数不一致')
}
console.log({ models, checked, classifications, ties, defaults, refined: max })
