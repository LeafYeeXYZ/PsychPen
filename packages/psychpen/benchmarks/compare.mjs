// Run both revisions in one process so the machine, runtime and input data match.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import * as current from '../src/index.ts'
import { cases } from './cases.mjs'
import { big5Data } from './gpuData.mjs'
import { offlineData } from './offlineData.mjs'

const git = (...args) =>
  execFileSync('git', args, { cwd: join(import.meta.dirname, '../../..'), maxBuffer: 16000000 })
const base =
  process.env.BENCH_BASE ||
  git('describe', '--tags', '--match', 'v[0-9]*', '--abbrev=0', 'HEAD^').toString().trim()
const commit = git('rev-parse', '--verify', '--end-of-options', base + '^{commit}')
  .toString()
  .trim()
const data = await offlineData()
const tests = cases({ ...current }, data)
const big5Ids = ['WLSMVBig5', 'LPABig5']
const ids =
  process.argv.length > 2
    ? [...new Set(process.argv.slice(2).flatMap((id) => (id === 'BIG5' ? big5Ids : [id])))]
    : Object.keys(tests)
for (const id of ids)
  assert(Object.hasOwn(tests, id) || big5Ids.includes(id), 'Unknown benchmark: ' + id)

async function addBig5(latest, old, folder) {
  const { big5Models, big5Fields } = await import('./big5.ts')
  const big = big5Data().map((column) => Float64Array.from(column))
  async function previous(file, name) {
    const path = join(folder, 'core', file)
    const fn = existsSync(path) && (await import(pathToFileURL(path).href))[name]
    if (fn) return fn
    return () => {
      throw new MissingExport(name)
    }
  }
  const latentModel = await previous('latent/index.ts', 'latentModel')
  const estimateProfiles = await previous('profiles.ts', 'estimateProfiles')
  function add(target, models) {
    for (const [name, fit] of Object.entries(models))
      target[name + 'Big5'] = {
        sample: 'BIG5',
        fn: async () => Object.values(big5Fields(await fit())),
      }
  }
  add(latest, big5Models(big))
  add(old, big5Models(big, { latentModel, estimateProfiles }))
}

async function batch(fn, count) {
  const start = performance.now()
  for (let i = 0; i < count; i++) await fn()
  return (performance.now() - start) / count
}

async function compare(before, after) {
  for (const fn of [after, before]) {
    const values = await fn()
    assert(values.length && values.every(Number.isFinite))
  }
  let count = 1
  while (true) {
    const ms = count * Math.min(await batch(before, count), await batch(after, count))
    if (ms >= 25) break
    count *= Math.min(10, Math.max(2, Math.ceil(30 / Math.max(ms, 1))))
    assert(count < 1e7)
  }
  const a = [],
    b = []
  for (let i = 0; i < 7; i++) {
    if (i % 2) b.push(await batch(after, count))
    a.push(await batch(before, count))
    if (!(i % 2)) b.push(await batch(after, count))
  }
  const delta = b.map((v, i) => 100 * (v / a[i] - 1))
  const change = current.median(delta)
  const mad = current.median(delta.map((v) => Math.abs(v - change)))
  const flag =
    change <= mad ? '' : change > 10 ? '>10%' : change > 5 ? '>5%' : change > 2 ? '>2%' : '≤2%'
  return [
    current.median(a).toPrecision(4),
    current.median(b).toPrecision(4),
    change.toFixed(2),
    mad.toFixed(2),
    flag,
  ]
}

class MissingExport extends Error {}
const folder = mkdtempSync(join(tmpdir(), 'psychpen-compare-'))
try {
  const input = git('archive', '--format=tar', commit + ':packages/psychpen/src')
  execFileSync('tar', ['-xf', '-', '-C', folder], { input })
  const library = await import(pathToFileURL(join(folder, 'index.ts')).href)
  const baseline = { ...library }
  for (const key of Object.keys(current)) {
    if (!Object.hasOwn(library, key))
      baseline[key] = () => {
        throw new MissingExport(key)
      }
  }
  const old = cases(baseline, data)
  if (ids.some((id) => big5Ids.includes(id))) await addBig5(tests, old, folder)
  console.log(base, commit.slice(0, 10), '→ working tree', process.version)
  console.log('Method Dataset Baseline(ms) Current(ms) Change(%) MAD(pp) Review')
  let compared = 0
  for (const id of ids) {
    const { sample, fn } = tests[id]
    try {
      console.log(id, sample, ...(await compare(old[id].fn, fn)))
      compared++
    } catch (error) {
      if (!(error instanceof MissingExport)) throw error
      console.log(id, sample, 'No baseline for', error.message)
    }
  }
  console.log(compared, 'paired comparisons,', ids.length - compared, 'without a baseline')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
