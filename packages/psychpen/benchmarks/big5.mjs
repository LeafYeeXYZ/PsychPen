import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'vite-plus'

import { big5Data, big5Timings } from './big5Data.mjs'
import { big5WebR } from './webr.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const directory = fileURLToPath(new URL('./', import.meta.url))
const results = join(directory, 'results')

const bundles = await build({
  root: directory,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  resolve: { conditions: ['psychpen-source', 'browser', 'module', 'production'] },
  build: {
    write: false,
    lib: { entry: join(directory, 'big5Worker.ts'), formats: ['es'], fileName: () => 'worker.js' },
  },
})
const files = new Map(
  [bundles]
    .flat()
    .flatMap((b) => b.output)
    .map((f) => ['/' + f.fileName, f.code]),
)
files.set('/big', Buffer.from(new Float64Array((await big5Data()).flat()).buffer))
const server = createServer((req, res) => {
  if (req.url === '/') return res.end('<!doctype html><title>BIG5 benchmark</title>')
  res.setHeader(
    'Content-Type',
    req.url.endsWith('.js') ? 'text/javascript' : 'application/octet-stream',
  )
  res.end(files.get(req.url) || '')
})
await new Promise((ok, fail) => server.on('error', fail).listen(0, '127.0.0.1', ok))
async function run(target) {
  let browser
  try {
    browser = await chromium.launch({ channel: 'chrome' })
    console.log('Chrome', browser.version())
    const page = await browser.newPage()
    page.on('console', (m) => console.log(m.text()))
    await page.goto('http://127.0.0.1:' + server.address().port + '/')
    return await page.evaluate(
      (method) =>
        new Promise((ok, fail) => {
          const worker = new Worker('/worker.js', { type: 'module' })
          worker.addEventListener('message', ({ data: reply }) => {
            worker.terminate()
            if (reply.error) fail(Error(reply.error))
            else ok(reply)
          })
          worker.addEventListener('error', (e) => fail(Error(e.message)))
          worker.postMessage(method)
        }),
      target,
    )
  } finally {
    await browser?.close()
  }
}
try {
  if (process.argv.includes('--precision')) {
    const out = process.argv[process.argv.indexOf('--precision') + 1]
    assert(out, 'Specify a working directory for BIG5 precision results')
    writeFileSync(join(out, 'big5-browser.json'), JSON.stringify(await run('precision')))
    writeFileSync(
      join(out, 'big5-r.csv'),
      execFileSync('Rscript', ['--vanilla', 'big5.R', '--precision'], {
        cwd: directory,
        input: files.get('/big'),
        stdio: ['pipe', 'pipe', 'inherit'],
      }),
    )
  } else {
    const args = process.argv.slice(2)
    const output = args.length && !args[0].startsWith('--') ? args.shift() : results
    const full = args[0] === '--full'
    if (full) args.shift()
    const methods = args.length ? [...new Set(args)] : ['WLSMV', 'LPA']
    const timings = []
    for (const method of methods) {
      assert(['WLSMV', 'LPA'].includes(method))
      const { timings: rounds } = await run(method)
      assert.deepEqual(
        rounds.map((row) => row.slice(0, 4)),
        Array.from({ length: 8 }, (_, i) => [method, 'BIG5', 19718, i]),
      )
      timings.push(...rounds)
    }
    let native, webR
    if (full) {
      const selection = methods.join(',')
      native = execFileSync('Rscript', ['--vanilla', 'big5.R'], {
        cwd: directory,
        input: files.get('/big'),
        encoding: 'utf8',
        env: { ...process.env, BIG5_METHODS: selection },
        stdio: ['pipe', 'pipe', 'inherit'],
      })
        .trim()
        .split(/\r?\n/)
      webR = await big5WebR(files.get('/big'), selection)
    }
    const rows = big5Timings(timings, native, webR)
    writeFileSync(join(output, 'big5-benchmarks.csv'), rows.join('\n') + '\n')
  }
} finally {
  server.close()
}
