// Build the ESM package first. Only --full needs webR (via NODE_PATH).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { cases } from './cases.mjs'
import { cfaFile, publicCfa } from './cfa.mjs'
import { counts, prepare } from './data.mjs'
import { agrees, checkFit, labels, tolerance } from './methods.mjs'
import { multivariate } from './multivariate.mjs'
import { offlineData } from './offlineData.mjs'
import { accuracyHeader, results as readResults } from './results.mjs'
import { withWebR } from './webr.mjs'

const read = (name) => readFileSync(name, 'utf8')
const args = process.argv.slice(2)
const check = args[0] === '--check'
const destination = !check && args[0] && !args[0].startsWith('--') ? args.shift() : undefined
const full = args[0] === '--full'
if (full || check) args.shift()
const reuse = !check && !full
// Keep the constructed suite out of the public dataset totals and files.
const supplemental = args.length === 2 && args[0] === '--only' && args[1] === 'Multivariate'
if (supplemental) args.length = 0
const prefix = supplemental ? 'multivariate' : 'package'
const only = args[0] === '--only' ? new Set(args.slice(1)) : null
if (args.length && (check || !only?.size))
  throw new Error(
    'Usage: run.mjs --check [--only Multivariate] | [output] [--full] [--only ID ...]',
  )
const big5 = ['WLSMV', 'LPA'].filter(
  (method) => !supplemental && !check && (!only || only.has('BIG5') || only.has(method + 'Big5')),
)
only?.delete('BIG5')
for (const method of big5) only?.delete(method + 'Big5')
if (only) for (const id of only) assert(labels.has(id), 'Unknown benchmark: ' + id)
const selection = only
  ? ', only = c(' + [...only].map((id) => JSON.stringify(id)).join(',') + ')'
  : ''
const resultsDir = resolve(import.meta.dirname, 'results')
const output = destination ? resolve(destination) : resultsDir
const rSource =
  read(new URL('./run.R', import.meta.url)) +
  (supplemental ? '\n' + read(new URL('./multivariate.R', import.meta.url)) : '')
const folder = mkdtempSync(join(tmpdir(), 'psychpen-bench-'))

async function measure(fn) {
  const start = performance.now()
  const values = await fn()
  const first = performance.now() - start
  if (check) return { values }
  let count = 1
  async function batch() {
    const t = performance.now()
    for (let i = 0; i < count; i++) await fn()
    return (performance.now() - t) / count
  }
  while (true) {
    const elapsed = (await batch()) * count
    if (elapsed >= 25) break
    count *= Math.min(10, Math.max(2, Math.ceil(30 / Math.max(elapsed, 1))))
    assert(count < 1e7)
  }
  const rounds = []
  for (let i = 0; i < 7; i++) rounds.push(await batch())
  return { count, first, rounds, values }
}

function parseR(raw, engine, timingOnly = false) {
  const [version, ...lines] = raw.trim().split('\n')
  console.log(engine, 'R/nlme/lavaan/nortest/MASS/nnet/Ckmeans.1d.dp', version)
  return Object.fromEntries(
    lines.map((line) => {
      const [name, ...fields] = line.split(',')
      const values = fields.map(Number)
      if (check) return [name, { values }]
      const timings = { count: values[0], first: values[1], rounds: values.slice(2, 9) }
      if (timingOnly) {
        assert.equal(values.length, 9, name + ' ' + engine)
        return [name, timings]
      }
      return [name, { ...timings, values: values.slice(9) }]
    }),
  )
}
function nativeBench() {
  writeFileSync(
    join(folder, 'run.R'),
    rSource + '\ncat(runAll(' + (check ? 'FALSE' : 'TRUE') + selection + '))\n',
  )
  return parseR(
    execFileSync('Rscript', ['--vanilla', 'run.R'], {
      cwd: folder,
      encoding: 'utf8',
      timeout: 300000,
    }),
    'R',
  )
}
function wasmBench(files) {
  return withWebR(files, async (r, version) => {
    await r.evalRVoid(rSource)
    return parseR(
      await r.evalRString('runAll(includeValues = FALSE' + selection + ')'),
      'webR ' + version,
      true,
    )
  })
}

const methodOf = (line) => line.split(',', 1)[0]
function merged(file, lines, ids) {
  if (!only && !reuse) return lines.join('\n') + '\n'
  const [header, ...previous] = read(join(resultsDir, file)).trim().split(/\r?\n/)
  assert.equal(header, lines[0])
  if (reuse) {
    const updates = new Map(lines.slice(1).map((line) => [methodOf(line), line]))
    const rows = previous.map((line) => {
      const [id, , , engine] = line.split(',')
      return engine === 'psychpen' && updates.has(id) ? updates.get(id) : line
    })
    return [header, ...rows].join('\n') + '\n'
  }
  const kept = previous.filter((line) => !only.has(methodOf(line)))
  const rows = Map.groupBy([...kept, ...lines.slice(1)], methodOf)
  assert.deepEqual(new Set(rows.keys()), new Set(ids), file)
  return [header, ...ids.flatMap((key) => rows.get(key))].join('\n') + '\n'
}

function report(tests, engines, cfaResults, ids) {
  const published = full ? null : readResults(resultsDir, supplemental ? tests : undefined)
  const times = [
    'method,dataset,n,engine,batch,firstMs,medianMs,round1,round2,round3,round4,round5,round6,round7',
  ]
  const accuracy = [accuracyHeader]
  const failures = []
  for (const models of Object.values(engines))
    assert.deepEqual(Object.keys(models), Object.keys(tests))
  for (const [name, { sample, fields, n }] of Object.entries(tests)) {
    const base = [name, sample, n ?? counts[sample]]
    const row = published?.get(name)
    if (row) {
      assert.equal(row.sample, sample, name)
      assert.equal(row.n, base[2], name)
      assert.deepEqual([...row.values.keys()], fields, name)
    }
    const medians = { ...row?.time }
    for (const [engine, models] of Object.entries(engines)) {
      const { count, first, rounds, values } = models[name]
      if (engine !== 'webR') {
        assert.equal(values.length, fields.length, name + ' ' + engine)
        assert(values.every(Number.isFinite), name + ' ' + engine)
      }
      if (check) continue
      assert(
        Number.isSafeInteger(count) && count > 0 && Number.isFinite(first) && first >= 0,
        name + ' ' + engine,
      )
      assert(
        rounds.length === 7 && rounds.every((t) => Number.isFinite(t) && t > 0),
        name + ' ' + engine,
      )
      const median = rounds.toSorted((a, b) => a - b)[3]
      medians[engine] = median
      times.push([...base, engine, count, first, median, ...rounds].join(','))
    }
    const reference = reuse ? fields.map((key) => row.values.get(key).r) : engines.R[name].values
    let max = 0
    for (const [i, key] of fields.entries()) {
      const ts = engines.psychpen[name].values[i],
        native = reference[i]
      const dr = Math.abs(ts - native)
      max = Math.max(max, dr)
      if (!checkFit(name, key, ts, native, base[2], (field) => reference[fields.indexOf(field)]))
        failures.push({ name, key, ts, native, dr })
      if (row) {
        const prior = row.values.get(key)
        if (
          !agrees(name, key, ts, prior.psychpen) ||
          !agrees(name, key, native, prior.r) ||
          dr > prior.dr + tolerance(name, key)
        )
          failures.push({ name, key, ts, native, prior })
      }
      if (full) accuracy.push([...base, key, ts, native, dr].join(','))
    }
    const ratios = check
      ? []
      : ['R', 'webR'].map((key) => (medians[key] / medians.psychpen).toPrecision(4))
    console.log(...base, ...ratios, max.toExponential(3))
  }
  assert.deepEqual(failures, [])
  if (supplemental && !reuse) {
    const values = Object.fromEntries(
      ids.map((id) => [id, [tests[id].fields, engines.psychpen[id].values, engines.R[id].values]]),
    )
    execFileSync('python3', ['-B', join(import.meta.dirname, 'precision/multivariate.py')], {
      cwd: folder,
      input: JSON.stringify(values),
      stdio: ['pipe', 'inherit', 'inherit'],
    })
    const file = 'multivariate-precision.csv'
    const csv = read(join(folder, file))
    if (check) assert.equal(csv, read(join(resultsDir, file)), file)
    else writeFileSync(join(output, file), csv)
  }
  if (!check) {
    const timingCsv = merged(prefix + '-benchmarks.csv', times, ids)
    if (full) {
      const accuracyCsv = merged(prefix + '-accuracy.csv', accuracy, ids)
      writeFileSync(join(output, prefix + '-accuracy.csv'), accuracyCsv)
    }
    writeFileSync(join(output, prefix + '-benchmarks.csv'), timingCsv)
    if (cfaResults) writeFileSync(join(output, cfaFile), cfaResults)
  }
}

async function prepareTests() {
  console.log(
    cpus()[0].model,
    process.platform,
    process.arch,
    process.version,
    'psychpen',
    JSON.parse(read(new URL('../package.json', import.meta.url))).version,
  )
  const library = await import('psychpen')
  if (supplemental) return multivariate(library, folder)
  const { data, files } = reuse ? { data: await offlineData() } : await prepare(folder)
  if (check) assert.deepEqual(await offlineData(), data, 'Offline inputs differ from data.R')
  const all = cases(library, data)
  const ids = Object.keys(all)
  assert.deepEqual(new Set(ids), new Set(labels.keys()))
  const tests = only ? Object.fromEntries(Object.entries(all).filter(([id]) => only.has(id))) : all
  return { tests, files, ids, library }
}

async function runSelected() {
  const { tests, files, ids = Object.keys(tests), library } = await prepareTests()
  const psychpen = {}
  for (const [name, { fn }] of Object.entries(tests)) psychpen[name] = await measure(fn)
  const engines = { psychpen }
  if (!reuse) engines.R = nativeBench()
  if (full) engines.webR = await wasmBench(files)
  const cfaResults =
    !supplemental &&
    !reuse &&
    (!only || ['CFA', 'CFAml', 'WLSMV', 'FIML'].some((id) => only.has(id)))
      ? publicCfa(folder, library.cfa, check)
      : null
  console.log(check ? 'Method dataset N max_diff_R' : 'Method dataset N vs_R vs_webR max_diff_R')
  report(tests, engines, cfaResults, ids)
}

try {
  if (reuse)
    console.log(
      'Timing PsychPen only. Using saved R and webR timings. Use --full to refresh all engines.',
    )
  if (!only || only.size) await runSelected()
  if (big5.length)
    execFileSync(
      process.execPath,
      [join(import.meta.dirname, 'big5.mjs'), output, ...(full ? ['--full'] : []), ...big5],
      { stdio: 'inherit' },
    )
} finally {
  rmSync(folder, { recursive: true, force: true })
}
