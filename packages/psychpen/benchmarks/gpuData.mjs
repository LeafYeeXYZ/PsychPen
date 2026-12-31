import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { unzipSync, strFromU8 } from 'fflate'

const datasets = process.env.PSYCHPEN_DATA ?? fileURLToPath(new URL('./datasets/', import.meta.url))
export function source(file, hash) {
  const bytes = readFileSync(join(datasets, file))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file)
  return bytes
}
export function columns(text, sep, start, p, n) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) =>
      line
        .split(sep)
        .slice(start, start + p)
        .map((s) => (s === '' ? NaN : Number(s))),
    )
    .filter(
      (r) =>
        r.length === p && r.every((x) => Number.isFinite(x) && (p !== 50 || (x >= 1 && x <= 5))),
    )
  assert.equal(rows.length, n)
  return Array.from({ length: p }, (_, i) => rows.map((r) => r[i]))
}
export function big5Data() {
  return columns(
    strFromU8(
      unzipSync(
        source('BIG5.zip', '67953298d75d3279d0486e7f4ec0195efc26a9e790b15e511cbcf4551751ba53'),
      )['BIG5/data.csv'],
    ),
    '\t',
    7,
    50,
    19718,
  )
}

export const big5Header = 'method,dataset,n,round,cpuMs,gpuMs,rMs,webRMs'

export function big5Timings(timings, native, wasm) {
  assert.equal(timings.length, 16)
  for (const lines of [native, wasm]) {
    assert.equal(lines.length, timings.length)
    for (const [i, line] of lines.entries()) {
      const [method, round, ms] = line.split(',')
      assert.equal(method, timings[i][0])
      assert.equal(round, String(timings[i][3]))
      assert(Number.isFinite(+ms) && +ms > 0)
      timings[i].push(ms)
    }
  }
  return [big5Header, ...timings.map((row) => row.join(','))]
}
