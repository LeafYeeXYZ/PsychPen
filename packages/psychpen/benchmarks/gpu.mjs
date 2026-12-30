import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { unzipSync, strFromU8 } from 'fflate'
import { build } from 'vite-plus'

const { chromium } = createRequire(import.meta.url)('playwright')
const directory = fileURLToPath(new URL('./', import.meta.url))
const datasets = process.env.PSYCHPEN_DATA ?? join(directory, 'datasets')
const results = join(directory, 'results')

function source(file, hash) {
  const bytes = readFileSync(join(datasets, file))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), hash, file)
  return bytes
}
function columns(text, sep, start, p, n) {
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
const data = {
  bfi: columns(
    source(
      'bfi.csv',
      '68ae71a96c2157b0c49b8d8f8ccaee1292f5e92adce9a3f202fdc7efac883dc9',
    ).toString(),
    ',',
    16,
    5,
    2694,
  ),
  neuro: columns(
    source(
      'NeuroCog.csv',
      'd85d33954969af64e4b75b860a0b57b8e5d507812f94a40bc3e4ffcde7171c9f',
    ).toString(),
    ',',
    2,
    4,
    242,
  ),
  big: columns(
    strFromU8(
      unzipSync(
        source('BIG5.zip', '67953298d75d3279d0486e7f4ec0195efc26a9e790b15e511cbcf4551751ba53'),
      )['BIG5/data.csv'],
    ),
    '\t',
    7,
    50,
    19718,
  ),
}
const bundles = await build({
  root: directory,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  resolve: { conditions: ['psychpen-source', 'browser', 'module', 'production'] },
  build: {
    write: false,
    lib: { entry: join(directory, 'gpuWorker.ts'), formats: ['es'], fileName: () => 'worker.js' },
  },
})
const files = new Map(
  [bundles]
    .flat()
    .flatMap((b) => b.output)
    .map((f) => ['/' + f.fileName, f.code]),
)
for (const [key, cols] of Object.entries(data))
  files.set('/' + key, Buffer.from(new Float64Array(cols.flat()).buffer))
const server = createServer((req, res) => {
  if (req.url === '/') return res.end('<!doctype html><title>WebGPU benchmark</title>')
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
  const result = await run('checks')
  for (const [id, values] of Object.entries(result.checks)) {
    const refs = ['precision', 'expanded'].flatMap((file, i) =>
      readFileSync(join(results, `package-${file}.csv`), 'utf8')
        .trim()
        .split('\n')
        .filter((l) => l.startsWith(id + ','))
        .map((l) => {
          const cells = l.split(',')
          return [cells[1], Number(cells[i ? 6 : 4])]
        }),
    )
    assert.equal(refs.length, values.length)
    let peak = 0
    for (const [i, [field, r]] of refs.entries()) {
      const diff = Math.abs(values[i] - r) / Math.max(1, Math.abs(r))
      assert(
        diff <= (Number.isInteger(r) ? 0 : 1e-12),
        id + ' ' + field + ' ' + values[i] + ' vs ' + r,
      )
      if (r !== 0) assert.notEqual(values[i], 0)
      peak = Math.max(peak, diff)
    }
    console.log(id, refs.length, 'checks, maximum scaled error', peak)
  }
  if (process.argv.includes('--precision')) {
    const out = process.argv[process.argv.indexOf('--precision') + 1]
    assert(out, 'Specify a working directory for BIG5 precision results')
    writeFileSync(join(out, 'big5-browser.json'), JSON.stringify(await run('precision')))
    writeFileSync(
      join(out, 'big5-r.csv'),
      execFileSync('Rscript', ['--vanilla', 'gpu.R', '--precision'], {
        cwd: directory,
        input: files.get('/big'),
        stdio: ['pipe', 'pipe', 'inherit'],
      }),
    )
  } else {
    const timings = []
    for (const method of ['WLSMV', 'LPA']) timings.push(...(await run(method)).timings)
    const native = execFileSync('Rscript', ['--vanilla', 'gpu.R'], {
      cwd: directory,
      input: files.get('/big'),
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'inherit'],
    })
      .trim()
      .split(/\r?\n/)
    assert.equal(native.length, timings.length)
    const rows = ['method,dataset,n,round,cpuMs,gpuMs,rMs']
    for (const [i, row] of timings.entries()) {
      const [method, round, ms] = native[i].split(',')
      assert.equal(method, row[0])
      assert.equal(round, String(row[3]))
      assert(Number.isFinite(+ms) && +ms > 0)
      rows.push([...row, ms].join(','))
    }
    writeFileSync(join(results, 'gpu-benchmarks.csv'), rows.join('\n') + '\n')
  }
} finally {
  server.close()
}
