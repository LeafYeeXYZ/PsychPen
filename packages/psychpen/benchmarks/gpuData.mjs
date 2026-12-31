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

const big5Header = 'method,dataset,n,round,cpuMs,gpuMs,rMs,webRMs'

export function readBig5Timings() {
  const [header, ...lines] = readFileSync(
    new URL('./results/gpu-benchmarks.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
  assert.equal(header, big5Header)
  assert.equal(lines.length, 16)
  return lines.map((line, i) => {
    const row = line.split(',')
    assert.deepEqual(row.slice(0, 4), [i < 8 ? 'WLSMV' : 'LPA', 'BIG5', '19718', String(i % 8)])
    assert(row.length === 8 && row.slice(4).every((x) => Number.isFinite(+x) && +x > 0))
    return row
  })
}

export function big5Timings(timings, native, wasm) {
  const rows = timings.length === 16 && native ? [] : readBig5Timings()
  if (native) {
    assert.equal(native.length, timings.length)
    assert.equal(wasm.length, timings.length)
  }
  for (const [i, row] of timings.entries()) {
    const [method, , , round, cpu, gpu] = row
    const index = (method === 'WLSMV' ? 0 : 8) + round
    assert([cpu, gpu].every((x) => Number.isFinite(+x) && +x > 0))
    const times = native
      ? [native, wasm].map((lines) => {
          const [id, r, ms] = lines[i].split(',')
          assert.equal(id, method)
          assert.equal(r, String(round))
          assert(Number.isFinite(+ms) && +ms > 0)
          return ms
        })
      : rows[index].slice(6)
    rows[index] = [...row, ...times]
  }
  return [big5Header, ...rows.map((row) => row.join(','))]
}
