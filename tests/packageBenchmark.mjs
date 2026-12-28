// Build the ESM package first. Only a full run needs webR (via NODE_PATH).
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

import { cases } from './benchmarks/cases.mjs'
import { cfaFile, publicCfa } from './benchmarks/cfa.mjs'
import { counts, prepare } from './benchmarks/data.mjs'
import { agrees, checkFit, comparable, labels, tolerance } from './benchmarks/methods.mjs'
import { accuracyHeader, results as readResults } from './benchmarks/results.mjs'

const require = createRequire(import.meta.url)
const read = (name) => readFileSync(name, 'utf8')
const check = process.argv[2] === '--check'
const output = resolve(process.argv[2] ?? 'docs')
const rSource = read('tests/packageBenchmark.R')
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
    rSource + '\ncat(runAll(' + (check ? 'FALSE' : 'TRUE') + '))\n',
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
async function wasmBench(files) {
  const { WebR } = require('webr')
  const version = JSON.parse(
    read(join(dirname(require.resolve('webr')), '..', 'package.json')),
  ).version
  const r = new WebR({ interactive: false })
  let timer
  async function run() {
    await r.init()
    await r.installPackages(['nlme', 'lavaan', 'nortest', 'MASS', 'nnet', 'Ckmeans.1d.dp'], {
      quiet: true,
    })
    for (const [name, bytes] of Object.entries(files))
      await r.FS.writeFile('/tmp/' + name, new Uint8Array(bytes))
    await r.evalRVoid('setwd("/tmp")\n' + rSource)
    return parseR(await r.evalRString('runAll(includeValues = FALSE)'), 'webR ' + version, true)
  }
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('webR timed out')), 600000)
    })
    return await Promise.race([run(), timeout])
  } finally {
    clearTimeout(timer)
    r.close()
  }
}

function report(tests, engines, cfaResults) {
  const published = check ? readResults('docs') : null
  const times = [
    'method,dataset,n,engine,batch,firstMs,medianMs,round1,round2,round3,round4,round5,round6,round7',
  ]
  const accuracy = [accuracyHeader]
  const failures = []
  assert.deepEqual(new Set(Object.keys(tests)), new Set(labels.keys()))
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
    const medians = {}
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
    let max = 0
    for (const [i, key] of fields.entries()) {
      const ts = engines.psychpen[name].values[i],
        native = engines.R[name].values[i]
      const dr = comparable(name, key) ? Math.abs(ts - native) : null
      if (dr !== null) {
        max = Math.max(max, dr)
        if (
          !checkFit(
            name,
            key,
            ts,
            native,
            base[2],
            (field) => engines.R[name].values[fields.indexOf(field)],
          )
        )
          failures.push({ name, key, ts, native, dr })
      }
      if (row) {
        const prior = row.values.get(key)
        if (
          !agrees(name, key, ts, prior.psychpen) ||
          !agrees(name, key, native, prior.r) ||
          (dr !== null && dr > prior.dr + tolerance(name, key))
        )
          failures.push({ name, key, ts, native, prior })
      }
      if (!check) accuracy.push([...base, key, ts, native, dr].join(','))
    }
    const ratios = check
      ? []
      : ['R', 'webR'].map((key) => (medians[key] / medians.psychpen).toPrecision(4))
    console.log(...base, ...ratios, max.toExponential(3))
  }
  assert.deepEqual(failures, [])
  if (!check) {
    writeFileSync(join(output, 'package-benchmarks.csv'), times.join('\n') + '\n')
    writeFileSync(join(output, 'package-accuracy.csv'), accuracy.join('\n') + '\n')
    writeFileSync(join(output, cfaFile), cfaResults)
  }
}

try {
  console.log(
    cpus()[0].model,
    process.platform,
    process.arch,
    process.version,
    'psychpen',
    JSON.parse(read('packages/psychpen/package.json')).version,
  )
  const { data, files } = await prepare(folder)
  const library = await import('psychpen')
  const tests = cases(library, data)
  const psychpen = {}
  for (const [name, { fn }] of Object.entries(tests)) psychpen[name] = await measure(fn)
  const engines = { psychpen, R: nativeBench() }
  if (!check) engines.webR = await wasmBench(files)
  const cfaResults = publicCfa(folder, library.cfa, check)
  console.log(check ? 'Method dataset N max_diff_R' : 'Method dataset N vs_R vs_webR max_diff_R')
  report(tests, engines, cfaResults)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
