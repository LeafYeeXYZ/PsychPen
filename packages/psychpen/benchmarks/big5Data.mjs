import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openZip } from '../../../src/lib/zip.ts'

const datasets = process.env.PSYCHPEN_DATA ?? fileURLToPath(new URL('./datasets/', import.meta.url))
export async function big5Data() {
  const bytes = readFileSync(join(datasets, 'BIG5.zip'))
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    '67953298d75d3279d0486e7f4ec0195efc26a9e790b15e511cbcf4551751ba53',
    'BIG5.zip',
  )
  const archive = openZip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
  const rows = new TextDecoder()
    .decode(await archive.read('BIG5/data.csv'))
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split('\t').slice(7, 57).map(Number))
    .filter((r) => r.length === 50 && r.every((x) => x >= 1 && x <= 5))
  assert.equal(rows.length, 19718)
  return Array.from({ length: 50 }, (_, i) => rows.map((r) => r[i]))
}

const big5Header = 'method,dataset,n,round,psychpenMs,rMs,webRMs'

export function readBig5Timings() {
  const [header, ...lines] = readFileSync(
    new URL('./results/big5-benchmarks.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
  assert.equal(header, big5Header)
  assert.equal(lines.length, 16)
  return lines.map((line, i) => {
    const row = line.split(',')
    assert.deepEqual(row.slice(0, 4), [i < 8 ? 'WLSMV' : 'LPA', 'BIG5', '19718', String(i % 8)])
    assert(row.length === 7 && row.slice(4).every((x) => Number.isFinite(+x) && +x > 0))
    return row
  })
}

export function big5Timings(timings, native, webR) {
  const rows = timings.length === 16 && native ? [] : readBig5Timings()
  if (native) {
    assert.equal(native.length, timings.length)
    assert.equal(webR.length, timings.length)
  }
  for (const [i, row] of timings.entries()) {
    const [method, , , round, psychpen] = row
    const index = (method === 'WLSMV' ? 0 : 8) + round
    assert(Number.isFinite(+psychpen) && +psychpen > 0)
    const times = native
      ? [native, webR].map((lines) => {
          const [id, r, ms] = lines[i].split(',')
          assert.equal(id, method)
          assert.equal(r, String(round))
          assert(Number.isFinite(+ms) && +ms > 0)
          return ms
        })
      : rows[index].slice(5)
    rows[index] = [...row, ...times]
  }
  return [big5Header, ...rows.map((row) => row.join(','))]
}
