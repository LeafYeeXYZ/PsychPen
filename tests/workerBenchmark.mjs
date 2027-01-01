// Use the same production build settings for both entries to isolate scheduling overhead.
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve as resolvePath } from 'node:path'

import { build } from 'vite-plus'

import { benchmarkRows } from './fixtures/benchmarkRows.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const models = process.argv[2] === '3.21'
if (process.argv[2] && !models && process.argv[2] !== '3.19')
  throw Error('用法：node tests/workerBenchmark.mjs [3.19|3.21]')
const files = new Map()
for (const worker of [false, true]) {
  const name = worker ? 'worker' : 'direct'
  const builds = await build({
    configFile: false,
    base: './',
    logLevel: 'error',
    publicDir: false,
    resolve: {
      alias: worker
        ? []
        : [
            { find: /^.*\/runFactors$/, replacement: resolvePath('tests/fixtures/factors.ts') },
            { find: /^.*\/runMixed$/, replacement: resolvePath('tests/fixtures/mixed.ts') },
            { find: /^.*\/runLatent$/, replacement: resolvePath('tests/fixtures/latent.ts') },
            {
              find: /^.*\/run(?:Bootstrap|Mediation|Profiles)$/,
              replacement: resolvePath('tests/fixtures/mainThread.ts'),
            },
          ],
    },
    build: {
      write: false,
      minify: true,
      lib: {
        entry: models ? 'tests/workerModels.ts' : 'tests/workerCases.ts',
        formats: ['es'],
        fileName: () => 'test.js',
      },
    },
  })
  const outputs = [builds].flat().flatMap((bundle) => bundle.output)
  if (outputs.filter((a) => a.fileName.includes('.worker-')).length !== (worker ? 3 : 0))
    throw Error('调度入口不符')
  for (const f of outputs)
    files.set('/' + name + '/' + f.fileName, f.type === 'asset' ? f.source : f.code)
}
const server = createServer((req, res) => {
  const body = files.get(req.url)
  if (req.url === '/') return res.end('<!doctype html><title>Worker timings</title>')
  if (!body) {
    res.writeHead(404)
    return res.end()
  }
  res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'public,max-age=3600' })
  res.end(body)
})
async function measure({ task, B, rows, rounds, cancel }) {
  const record = { worker: [], direct: [] }
  let reference
  for (let round = -1; round < rounds; round++) {
    for (const route of round % 2 ? ['worker', 'direct'] : ['direct', 'worker']) {
      const controller = new AbortController()
      const { run, activeWorkers } = window.entries[route]
      // Start on a fresh frame so the timer measures main-thread delay during report generation.
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const start = performance.now()
      const event = new Promise((resolve) =>
        setTimeout(
          () => {
            const elapsed = performance.now() - start
            if (cancel) controller.abort()
            resolve(elapsed)
          },
          cancel ? 30 : 0,
        ),
      )
      let result,
        stopped = false
      try {
        result = await run(rows, task, B, controller.signal)
      } catch (error) {
        if (!cancel || error !== controller.signal.reason) throw error
        stopped = true
      }
      const total = performance.now() - start
      const delay = await event
      if (activeWorkers() || stopped !== Boolean(cancel && route === 'worker'))
        throw Error('任务状态异常')
      if (!stopped) {
        const value = JSON.stringify([result, await result.attachment?.text()])
        reference ??= value
        if (value !== reference) throw Error('报告或附件不一致')
      }
      if (round >= 0) record[route].push([total, delay])
    }
  }
  return record
}

let browser
try {
  await new Promise((done, fail) => server.on('error', fail).listen(0, '127.0.0.1', done))
  browser = await chromium.launch()
  const page = await browser.newPage()
  const closed = []
  page.on('worker', (worker) => closed.push(worker.waitForEvent('close')))
  await page.goto('http://127.0.0.1:' + server.address().port + '/')
  await page.evaluate(async () => {
    window.entries = {
      direct: await import('/direct/test.js'),
      worker: await import('/worker/test.js'),
    }
  })
  console.log('Chromium', browser.version(), process.version, process.arch)
  const cases = models
    ? [
        ...[1, 20].flatMap((copies) => [
          ['omega', 0, 'bfi', copies],
          ['efa', 100, 'bfi', copies],
          ['cfa', 0, 'bfi', copies],
          ['cfaOrdinal', 0, 'bfi', copies],
          ['sem', 0, 'bfi', copies],
          ['semBootstrap', 100, 'NeuroCog', copies],
        ]),
        ['hlm', 0, 'MathAchieve', 1],
        ['hlm', 0, 'MathAchieve', 2],
        ['lmm', 0, 'sleepstudy', 1],
        ['lmm', 0, 'sleepstudy', 30],
        ['cfaOrdinal', 0, 'bfi', 20, true],
        ['semBootstrap', 10000, 'NeuroCog', 1, true],
      ]
    : [
        ['parallel', 100, 'NeuroCog', 1],
        ['simple', 5000, 'NeuroCog', 1],
        ['parallel', 5000, 'NeuroCog', 1],
        ['firstStage', 5000, 'NeuroCog', 1],
        ['profiles', 0, 'NeuroCog', 1],
        ['parallel', 5000, 'NeuroCog', 50],
        ['parallel', 50000, 'NeuroCog', 1, true],
      ]
  for (const [task, B, dataset, copies, cancel] of cases) {
    const rows = benchmarkRows(dataset, copies)
    const rounds = cancel ? 3 : 7
    closed.length = 0
    const measures = await page.evaluate(measure, { task, B, rows, rounds, cancel })
    await Promise.all(closed)
    if (closed.length !== rounds + 1 || page.workers().length) throw Error('Worker 数量异常')
    for (const [route, times] of Object.entries(measures)) {
      const median = (i) => times.map((t) => t[i]).toSorted((a, b) => a - b)[Math.floor(rounds / 2)]
      console.log(
        JSON.stringify({
          task,
          B,
          dataset,
          n: rows.length,
          route,
          cancel: !!cancel,
          ms: median(0),
          timer: median(1),
          times,
        }),
      )
    }
  }
} finally {
  try {
    await browser?.close()
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
