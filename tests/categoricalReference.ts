// Keep both the original R estimates and the refined solutions to isolate convergence effects.
import { execFileSync } from 'node:child_process'

import { categoricalLogit } from '../packages/psychpen/src/core/regression/categorical.ts'

const data = execFileSync('Rscript', ['--vanilla', 'tests/categoricalReference.R'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 ** 2,
})
const stats = () => ({
  models: 0,
  checked: 0,
  coefficient: 0,
  likelihood: 0,
  packageB: 0,
  packageSE: 0,
})
const ordinal = stats(),
  multinomial = stats()
for (const line of data.trim().split(/\r?\n/)) {
  const row = line.trim().split(/\s+/).map(Number)
  let at = 0
  const take = (size: number) => row.slice(at, (at += size))
  const [n, p, k, ordered] = take(4)
  const s = ordered ? ordinal : multinomial
  const result = await categoricalLogit(
    take(n),
    Array.from({ length: p }, () => take(n)),
    k,
    !!ordered,
    () => Promise.resolve(),
  )
  s.models++
  const compare = (
    key: 'coefficient' | 'likelihood' | 'packageB' | 'packageSE',
    values: number[],
    tol = 1e-8,
  ) => {
    for (const value of values) {
      const ref = row[at++]
      const error = Math.abs(value - ref) / Math.max(1, Math.abs(ref))
      if (!(error < tol)) throw Error([key, ordered, s.models, ref, value, error].join(' '))
      s[key] = Math.max(s[key], error)
      if (!key.startsWith('package')) s.checked++
    }
  }
  result.test.forEach((r, i) => {
    if (r[0] !== (ordered ? 1 : Math.floor(i / (p + 1)) + 1)) throw Error('类别顺序不一致')
  })
  compare(
    'coefficient',
    result.test.flatMap((r) => r.slice(1)),
  )
  compare('likelihood', result.likelihood)
  compare(
    'packageB',
    result.test.map((r) => r[1]),
    1e-4,
  )
  compare(
    'packageSE',
    result.test.map((r) => r[2]),
    1e-3,
  )
  if (at !== row.length) throw Error('对照值个数不一致')
}
console.log({ ordinal, multinomial })
