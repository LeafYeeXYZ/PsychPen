// Run the same fits as the public benchmarks, without fitting R or refreshing reference files.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import * as library from 'psychpen'

import { big5Models, big5Fields } from './big5.ts'
import { big5Data } from './big5Data.mjs'
import { cases } from './cases.mjs'
import { counts } from './data.mjs'
import { additional } from './expanded/fields.mjs'
import { multivariate } from './multivariate.mjs'
import { offlineData } from './offlineData.mjs'
import { boundFor, error } from './precision.mjs'
import { addBig5Timings, results } from './results.mjs'
import { checkSem } from './sem.mjs'

const folder = import.meta.dirname + '/results'
const saved = results(folder)
const data = await offlineData()
const models = cases(library, data)
assert.deepEqual(new Set(Object.keys(models)), new Set(saved.keys()))
const computed = new Map()

function add(method, fields) {
  for (const [field, x] of Object.entries(fields)) {
    const key = method + '.' + field
    assert(Number.isFinite(x) && !computed.has(key), key)
    computed.set(key, x)
  }
}
async function replay(suite, rows) {
  for (const [id, { fn, fields, n, sample }] of Object.entries(suite)) {
    const row = rows.get(id)
    assert.equal(sample, row.sample, id)
    assert.equal(n ?? counts[sample], row.n, id)
    assert.deepEqual(fields, [...row.values.keys()], id)
    const values = await fn()
    assert.equal(values.length, fields.length, id)
    add(id, Object.fromEntries(fields.map((field, i) => [field, values[i]])))
  }
}
await replay(models, saved)
for (const [id, fields] of Object.entries(await additional(library, data))) add(id, fields)
addBig5Timings(saved)
const big = (await big5Data()).map((col) => Float64Array.from(col))
for (const [id, fit] of Object.entries(big5Models(big))) add(id + 'Big5', big5Fields(fit()))

const total = computed.size
const { tests } = multivariate(library)
const constructed = results(folder, tests)
await replay(tests, constructed)
const extra = computed.size - total
for (const file of [
  'package-precision',
  'package-expanded',
  'big5-precision',
  'multivariate-precision',
]) {
  const [header, ...rows] = readFileSync(folder + '/' + file + '.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
  const column = header.split(',').indexOf('reference')
  for (const line of rows) {
    const fields = line.split(',')
    const [id, field] = fields
    const key = id + '.' + field
    const x = computed.get(key)
    assert(computed.delete(key), 'Missing or duplicated result: ' + key)
    const ref = fields[column]
    const bound = boundFor(id, field, ref, (saved.get(id) ?? constructed.get(id)).n)
    const message = key + ': ' + x + ' vs ' + ref
    assert(error(x, ref) <= bound, message)
    if (/(^|\.)p$|P$/.test(field) && +ref < 1e-8) {
      if (+ref === 0) assert.equal(x, 0, message)
      else assert(Math.abs(Math.log(x) / Math.log(+ref) - 1) <= bound, message)
    }
  }
}
assert.deepEqual([...computed.keys()], [])
checkSem(library, data)
console.log(saved.size, 'public cases,', total, 'results within limits')
console.log(constructed.size, 'constructed multivariate cases,', extra, 'results within limits')
