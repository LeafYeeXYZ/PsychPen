// Run after building the ESM package. webR is a benchmark-only dependency, resolved via NODE_PATH.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import { practiceData, readSample } from './packageData.mjs'

const require = createRequire(import.meta.url)
const { WebR } = require('webr')
const read = (name) => readFileSync(name, 'utf8')
const output = resolve(process.argv[2] ?? 'docs')
const statsVersion = JSON.parse(read('packages/psychpen/package.json')).version
const d = practiceData(read('public/practice.csv'))
const [id, time, , engagement, score] = readSample(read('public/mixed.csv'))
const { grade, group, x, m, w, y, pre, post, event, items, factors, rows, a, b } = d
const labels = Object.values(factors).flat()
const repeat = (values) => Array(50).fill(values).flat()
const big = { x: repeat(x), y: repeat(y), m: repeat(m), w: repeat(w) }
const codes = (values) => {
  const levels = [...new Set(values)]
  return values.map((v) => levels.indexOf(v))
}

function csv(data) {
  const columns = Object.values(data)
  return (
    [
      Object.keys(data).join(','),
      ...columns[0].map((_, i) => columns.map((c) => c[i]).join(',')),
    ].join('\n') + '\n'
  )
}
const dataFiles = {
  'practice.csv': csv({
    x,
    m,
    w,
    y,
    pre,
    post,
    event,
    grade: codes(grade),
    group: codes(group),
    ...Object.fromEntries(labels.map((label, i) => [label, items[i]])),
  }),
  'mixed.csv': csv({ id, time, engagement, score }),
}

const begin = performance.now()
const p = await import('psychpen')
const loadMs = performance.now() - begin
function pearson(data) {
  const fit = p.pearson(data.x, data.y)
  return [fit.r, fit.t, fit.p, ...fit.ci]
}
function spearman(data) {
  const fit = p.spearman(data.x, data.y)
  return [fit.rho, fit.p]
}
function regression(data) {
  const fit = p.linearRegression([data.x, data.m, data.w], data.y)
  return [...fit.coefficients, ...fit.standardErrors, fit.r2, fit.r2adj]
}

const betas = ['intercept', 'x', 'm', 'w']
const olsFields = [...betas, ...betas.map((key) => key + 'SE'), 'R2', 'adjustedR2']
const pearsonFields = ['r', 't', 'p', 'lower', 'upper']
const spearmanFields = ['rho', 'p']
const cases = {
  Pearson: [200, pearsonFields, () => pearson(d)],
  Spearman: [75, spearmanFields, () => spearman(d)],
  Welch: [
    150,
    ['t', 'df', 'p', 'lower', 'upper'],
    () => {
      const fit = p.welchTTest(a, b)
      return [fit.t, fit.df, fit.p, ...fit.ci]
    },
  ],
  ANOVA: [
    100,
    ['F', 'df1', 'df2', 'p'],
    () => {
      const fit = p.oneWayAnova(post, grade)
      return [fit.f, fit.dfB, fit.dfW, fit.p]
    },
  ],
  Alpha: [120, ['alpha'], () => [p.cronbachAlpha(items)]],
  OLS: [50, olsFields, () => regression(d)],
  Logistic: [
    15,
    ['intercept', 'pre', 'x', 'interceptSE', 'preSE', 'xSE', 'LR', 'AIC', 'BIC'],
    async () => {
      const fit = await p.logisticRegression([pre, x], event)
      return [
        ...fit.coefficients.map((row) => row.estimate),
        ...fit.coefficients.map((row) => row.se),
        fit.chiSquare,
        fit.aic,
        fit.bic,
      ]
    },
  ],
  Mixed: [
    3,
    [
      'nullICC',
      'intercept',
      'time',
      'engagement',
      'interceptSE',
      'timeSE',
      'engagementSE',
      'logLik',
      'residualVariance',
    ],
    () => {
      const fit = p.linearMixedModel(score, id, { fixed: [time, engagement], randomSlope: 0 })
      return [
        fit.icc,
        ...fit.fixed.map((row) => row.estimate),
        ...fit.fixed.map((row) => row.se),
        fit.fit.logLikelihood,
        fit.components.residualVariance,
      ]
    },
  ],
  CFA: [
    1,
    [
      'chiSquare',
      'df',
      'p',
      'CFI',
      'TLI',
      'RMSEA',
      'SRMR',
      'AIC',
      'BIC',
      ...labels,
      ...labels.map((key) => key + 'SE'),
    ],
    () => {
      const { fit, loadings } = p.cfa(rows, { factors, estimator: 'MLR' })
      return [
        fit.chiSquare,
        fit.df,
        fit.p,
        fit.cfi,
        fit.tli,
        fit.rmsea,
        fit.srmr,
        fit.aic,
        fit.bic,
        ...loadings.map((v) => v.estimate),
        ...loadings.map((v) => v.se),
      ]
    },
  ],
  SEM: [
    1,
    ['a', 'direct', 'b', 'aSE', 'directSE', 'bSE', 'indirect', 'total'],
    () => {
      const { paths, effects } = p.sem(rows, {
        equations: { m: ['x'], y: ['x', 'm'] },
        estimator: 'ML',
      })
      return [
        ...paths.map((v) => v.estimate),
        ...paths.map((v) => v.se),
        ...effects.map((v) => v.estimate),
      ]
    },
  ],
  PearsonLarge: [60, pearsonFields, () => pearson(big)],
  SpearmanLarge: [6, spearmanFields, () => spearman(big)],
  OLSLarge: [6, olsFields, () => regression(big)],
}
const batchSizes = Object.values(cases)
  .map(([count]) => count)
  .join(',')
const rCall = 'runAll(".",c(' + batchSizes + '))'
const rSource = read('tests/packageBenchmark.R')
async function nodeBench() {
  const results = {}
  for (const [name, [count, , fn]] of Object.entries(cases)) {
    const start = performance.now()
    const values = await fn()
    const first = performance.now() - start
    async function batch() {
      const t = performance.now()
      for (let i = 0; i < count; i++) await fn()
      return (performance.now() - t) / count
    }
    await batch()
    const rounds = []
    for (let k = 0; k < 7; k++) rounds.push(await batch())
    results[name] = { values, first, rounds }
  }
  return results
}

function parseR(raw) {
  const [meta, ...lines] = raw.trim().split('\n')
  const [versions, startup, library] = meta.split(',')
  const results = {}
  for (const line of lines) {
    const [name, ...nums] = line.split(',')
    const [first, ...tail] = nums.map(Number)
    results[name] = { first, rounds: tail.slice(0, 7), values: tail.slice(7) }
  }
  assert.deepEqual(Object.keys(results), Object.keys(cases))
  return { versions, startup: Number(startup), library: Number(library), results }
}

function nativeBench() {
  for (const [name, data] of Object.entries(dataFiles)) writeFileSync(join(folder, name), data)
  writeFileSync(join(folder, 'run.R'), rSource + '\ncat(' + rCall + ')\n')
  const start = Date.now()
  const raw = execFileSync('Rscript', ['--vanilla', 'run.R'], {
    cwd: folder,
    encoding: 'utf8',
    timeout: 300000,
  })
  const result = parseR(raw)
  console.log(
    'R, nlme, lavaan',
    result.versions,
    'process to first statement (ms)',
    (result.startup - start).toFixed(1),
    'packages (ms)',
    result.library,
  )
  return result.results
}

async function wasmBench() {
  const start = performance.now()
  const r = new WebR({ interactive: false })
  try {
    await r.init()
    const init = performance.now()
    await r.installPackages(['nlme', 'lavaan'], { quiet: true })
    const installed = performance.now()
    console.log(
      'webR init (ms)',
      (init - start).toFixed(1),
      'install (ms)',
      (installed - init).toFixed(1),
    )
    for (const [name, data] of Object.entries(dataFiles))
      await r.FS.writeFile('/tmp/' + name, new TextEncoder().encode(data))
    await r.evalRVoid('setwd("/tmp")\n' + rSource)
    const result = parseR(await r.evalRString(rCall))
    console.log('webR: R, nlme, lavaan', result.versions, 'packages (ms)', result.library)
    return result.results
  } finally {
    r.close()
  }
}

function report(engines) {
  const times = [
    'method,n,engine,batch,firstMs,medianMs,round1,round2,round3,round4,round5,round6,round7',
  ]
  const accuracy = ['method,n,field,psychpen,R,webR,absDiffR,absDiffWebR']
  for (const [name, [count, keys]] of Object.entries(cases)) {
    const n = name.endsWith('Large') ? big.y.length : name === 'Mixed' ? id.length : x.length
    const medians = []
    for (const [engine, models] of Object.entries(engines)) {
      const { values, first, rounds } = models[name]
      assert.equal(values.length, keys.length, name + ' ' + engine)
      assert([...values, first, ...rounds].every(Number.isFinite), name + ' ' + engine)
      const median = rounds.toSorted((u, v) => u - v)[3]
      medians.push(median)
      times.push([name, n, engine, count, first, median, ...rounds].join(','))
    }
    let max = 0
    for (const [i, key] of keys.entries()) {
      const [ts, native, wasm] = Object.values(engines).map((results) => results[name].values[i])
      const dr = Math.abs(ts - native),
        dw = Math.abs(ts - wasm)
      max = Math.max(max, dr, dw)
      assert(
        Math.max(dr, dw) < 1e-5 * (1 + Math.abs(native)),
        name + '.' + key + ' differs from R or webR',
      )
      accuracy.push([name, n, key, ts, native, wasm, dr, dw].join(','))
    }
    console.log(name, n, ...medians.map((ms) => ms.toFixed(5)), max.toExponential(3))
  }
  writeFileSync(join(output, 'package-benchmarks.csv'), times.join('\n') + '\n')
  writeFileSync(join(output, 'package-accuracy.csv'), accuracy.join('\n') + '\n')
}

const folder = mkdtempSync(join(tmpdir(), 'psychpen-bench-'))
try {
  console.log(
    cpus()[0].model,
    process.platform,
    process.arch,
    process.version,
    'psychpen',
    statsVersion,
    'import (ms)',
    loadMs.toFixed(1),
  )
  const js = await nodeBench()
  const native = nativeBench()
  const wasm = await wasmBench()
  console.log('Method N psychpen_ms R_ms webR_ms max_absolute_difference')
  report({ psychpen: js, R: native, webR: wasm })
} finally {
  rmSync(folder, { recursive: true, force: true })
}
