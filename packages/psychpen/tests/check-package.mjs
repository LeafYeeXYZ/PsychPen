import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const read = (file) => readFileSync(join(project, file), 'utf8')
const manifest = JSON.parse(read('package.json'))
const scratch = mkdtempSync(join(tmpdir(), 'psychpen-check-'))
const run = (cmd, args, cwd = scratch) =>
  execFileSync(cmd, args, {
    cwd,
    timeout: 120000,
    encoding: 'utf8',
    env: { ...process.env, NODE_PATH: '', npm_config_cache: join(scratch, 'cache') },
  })
const npm = (args, cwd) =>
  run(
    'npm',
    [...args, '--offline', '--ignore-scripts', '--no-audit', '--no-fund', '--loglevel=error'],
    cwd,
  )

try {
  const [archive] = JSON.parse(npm(['pack', '--json', '--pack-destination', scratch], project))
  assert.equal(archive.name, 'psychpen')
  assert.equal(archive.version, manifest.version)
  const files = new Set(archive.files.map((v) => v.path))
  const assets = [
    'LICENSE',
    'README.md',
    'package.json',
    'licenses/jstat.txt',
    'licenses/savvy.txt',
    'wasm/build.mjs',
    'wasm/bootstrap.c',
    'wasm/gram.c',
    'wasm/profiles.c',
    'wasm/matrix.c',
    'wasm/normal.c',
    'wasm/random.c',
    'wasm/logit.c',
    'wasm/mixed.c',
    'wasm/qr.c',
    'wasm/products.h',
  ]
  for (const f of assets) assert(files.has(f), f)
  for (const f of files) {
    if (assets.includes(f)) continue
    const match = /^(src|dist)\/(.+?)\.(d\.ts|ts|js)$/.exec(f)
    assert(match, f)
    const base = match[2]
    assert.equal(match[1], match[3] === 'ts' ? 'src' : 'dist', f)
    for (const other of ['src/' + base + '.ts', 'dist/' + base + '.js', 'dist/' + base + '.d.ts'])
      assert(files.has(other), other)
  }
  writeFileSync(join(scratch, 'package.json'), '{"private":true,"type":"module"}')
  npm(['install', join(scratch, archive.filename)])
  const installed = JSON.parse(readFileSync(join(scratch, 'package-lock.json'), 'utf8'))
  assert.deepEqual(Object.keys(installed.packages).toSorted(), ['', 'node_modules/psychpen'])
  copyFileSync(join(project, 'tests/packageConsumer.mts'), join(scratch, 'packageConsumer.mts'))
  writeFileSync(
    join(scratch, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        module: 'NodeNext',
        target: 'ES2023',
        lib: ['ES2023'],
        strict: true,
        types: [],
        skipLibCheck: false,
      },
      include: ['packageConsumer.mts'],
    }),
  )
  try {
    run('tsc', ['-p', 'tsconfig.json'])
  } catch (error) {
    console.error(error.stdout)
    throw error
  }
  const imports = Object.keys(manifest.exports).map((key) => 'psychpen' + key.slice(1))
  const output = JSON.parse(
    run(process.execPath, [
      '--input-type=module',
      '-e',
      `
    import { multivariate, teaching, questionnaire, comparisons, spreadsheets, extended, scale, customFit, competing, interval, detection, foundations, exactTests, factorialModels, regression, sampleSize, figureStatistics } from './packageConsumer.mjs'
    for(const name of ${JSON.stringify(imports)}) await import(name)
    const results=regression([1,2,3,4,5],[1,3,2,5,4])
    console.log(JSON.stringify({multivariate,teaching,questionnaire,comparisons,sheets:await spreadsheets(),extended, scale, custom: [customFit.defined[0].estimate, competing.comparisons[0].df],interval,detection,foundations,exactTests,results,sampleSize,anova:await factorialModels(),figures:figureStatistics([1,2,3,4,5],[1,3,2,5,4])}))
  `,
    ]),
  )
  const expected = [0.5, 0.5, 0.5, 10, 10, 0.05, 1, 1 / Math.PI, 0, 2, 2]
  assert.equal(output.teaching.length, expected.length)
  expected.forEach((target, i) =>
    assert(Number.isFinite(output.teaching[i]) && Math.abs(output.teaching[i] - target) < 1e-12),
  )
  assert.deepEqual(output.multivariate, [2, 1, [6, 6], [6, 6], 1, 1])
  assert.deepEqual(output.questionnaire, [355, 7, 4, 1, 1, [4], [1, 0, 0, null], 3, 'welchT'])
  assert.deepEqual(output.comparisons, [2.5, 0.5, 3, 'williams', 4, 4, 4, 5, 5, 5])
  assert.deepEqual(output.sheets, [
    [{ id: '001', score: -2.5 }],
    [{ id: '001', score: -2.5 }],
    true,
  ])
  const extended = [-0.5, 0.5, 64, 64, 0.5, 0, 1, 0, 1]
  assert.equal(output.extended.length, extended.length)
  extended.forEach((target, i) => {
    const actual = output.extended[i]
    assert(
      Number.isFinite(actual) && Math.abs(actual - target) <= 1e-12,
      [i, actual, target].join(' '),
    )
  })
  assert.deepEqual(output.scale.slice(0, 4), [6, 64, 24, 12])
  assert(Math.abs(output.scale[4] - 1) < 1e-12)
  assert(output.scale[5] > 0 && output.scale[5] < 1)
  assert.deepEqual(output.custom, [1, 1])
  assert.equal(output.interval.ci[0], 16)
  assert(Math.abs(output.interval.ci[1] - 73.59714551109094) < 1e-12)
  assert.equal(output.detection.hitRate, 0.7)
  assert(Math.abs(output.detection.dPrime - 2.169254139659513) < 1e-12)
  assert.deepEqual(output.foundations, [3, -1, 0, 0.3, -1, 2, 1, 1, 4, 2.5, 2, 1, 1])
  for (const p of output.exactTests) assert(Math.abs(p - 0.125) < 1e-12)
  assert.deepEqual(output.anova, [
    [4, 4, 4],
    [2, 2, 2],
  ])
  const { figures } = output
  assert.equal(figures.n, 5)
  assert(Math.abs(figures.se - Math.sqrt(0.5)) < 1e-12)
  assert.equal(figures.median, 3)
  assert.deepEqual(figures.counts, [2, 3])
  assert.equal(figures.bandwidth, 1)
  assert.equal(figures.quantiles, 5)
  assert.equal(figures.midpoint, 0.2)
  assert.equal(figures.fitted, 3)
  assert(figures.interval[0] < 3 && figures.interval[1] > 3)
  assert(figures.slope[0] < 0.8 && figures.slope[1] > 0.8)
  assert.deepEqual(output.results.clusters, [0, 0, 0, 1, 1])
  assert.equal(output.sampleSize, 85)
  assert(Math.abs(output.results.rho - 0.8) < 1e-14)
  console.log(archive.id, archive.size, 'bytes packed,', archive.unpackedSize, 'bytes installed')
  console.log(
    imports.length,
    'entry points, CSV, XLSX, ZIP, factorial ANOVA, power, figure statistics, ESM and declarations passed',
  )
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
