// Compare the full resampling sequence so matching summaries cannot hide sampling errors.
import { execFileSync } from 'node:child_process'

import { conditional } from '../packages/psychpen/src/core/mediation/conditional.ts'
import { multiple } from '../packages/psychpen/src/core/mediation/multiple.ts'
import { mediationPaths } from '../packages/psychpen/src/core/mediation/paths.ts'
import { rowSampler } from '../packages/psychpen/src/core/mediation/sample.ts'

const data = execFileSync('Rscript', ['--vanilla', 'tests/mediationReference.R'], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 ** 2,
})
const counts = [0, 0, 0]
const max = { regression: 0, conditional: 0, multiple: 0, differences: 0 }
let checked = 0,
  indices = 0,
  skipped = 0,
  retries = 0
for (const line of data.trim().split(/\r?\n/)) {
  const row = line.trim().split(/\s+/).map(Number)
  let at = 0
  const take = (size: number) => row.slice(at, (at += size))
  const kind = row[at++]
  counts[kind]++
  const check = (key: keyof typeof max, values: number[]) => {
    for (const value of values) {
      const ref = row[at++]
      const error = Math.abs(ref - value) / Math.max(1, Math.abs(ref))
      if (!(error < 1e-9)) throw Error([key, counts[kind], at, ref, value, error].join(' '))
      max[key] = Math.max(max[key], error)
      checked++
    }
  }
  if (kind === 0) {
    const [n, seed] = take(2)
    const idx = new Uint32Array(n)
    rowSampler(seed)(idx)
    for (const v of idx)
      if (v !== row[at++]) throw Error('抽样序列不一致 ' + [n, seed, at].join(' '))
    indices += n
  } else if (kind === 1) {
    const [n, seed, B, first, c, levels] = take(6)
    const probes = take(levels)
    const columns = Array.from({ length: c + 4 }, () => Float64Array.from(take(n)))
    const result = conditional({ columns, probes, first: !!first, B, seed })
    if (result.used !== row[at++]) throw Error('有效抽样次数不一致')
    skipped += B - result.used
    check('regression', [...result.a, ...result.b].flat())
    check('conditional', result.effects.flat())
  } else {
    const [seed, B, serial, nM, c, g] = take(6)
    const groups = take(g).map((n) =>
      Array.from({ length: nM + 2 + c }, () => Float64Array.from(take(n))),
    )
    const paths = mediationPaths(nM, c, !!serial)
    const result = multiple({ groups, seed, B, serial: !!serial, nM, ...paths })
    for (const count of result.attempts) {
      if (count !== row[at++]) throw Error('补抽次数不一致')
      retries += count - B
    }
    check('multiple', result.estimates.flat(2))
    check('differences', result.differences.flat(3))
  }
  if (at !== row.length) throw Error('对照值个数不一致')
}
console.log({ counts, indices, skipped, retries, checked, max })
