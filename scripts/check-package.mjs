import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { STATISTICS_SUB_PAGES_LABELS } from '../src/lib/catalog.ts'
import { practiceCsv } from './practice.ts'

const project = fileURLToPath(new URL('../', import.meta.url))
const pkg = join(project, 'packages/psychpen')
const read = (file) => readFileSync(join(project, file), 'utf8')
const manifest = JSON.parse(read('packages/psychpen/package.json'))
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
  assert.equal(manifest.version, JSON.parse(read('package.json')).version)
  assert.equal(read('LICENSE').replaceAll('\r\n', '\n'), read('packages/psychpen/LICENSE'))
  assert.equal(read('public/licenses/jstat.txt'), read('packages/psychpen/licenses/jstat.txt'))
  const [archive] = JSON.parse(npm(['pack', '--json', '--pack-destination', scratch], pkg))
  assert.equal(archive.name, 'psychpen')
  const files = new Set(archive.files.map((v) => v.path))
  for (const f of ['LICENSE', 'README.md', 'package.json', 'licenses/jstat.txt'])
    assert(files.has(f), f)
  for (const f of files) {
    if (['LICENSE', 'README.md', 'package.json', 'licenses/jstat.txt'].includes(f)) continue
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
  for (const file of ['packageData.mjs', 'packageExamples.mjs', 'packageConsumer.mts'])
    copyFileSync(join(project, 'tests', file), join(scratch, file))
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
    run(resolve(project, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.json'])
  } catch (error) {
    console.error(error.stdout)
    throw error
  }
  const samples = {
    practice: practiceCsv(),
    mixed: read('public/datasets/mixed.csv'),
    profiles: read('public/datasets/profiles.csv'),
  }
  writeFileSync(join(scratch, 'samples.json'), JSON.stringify(samples))
  const imports = Object.keys(manifest.exports).map((key) => 'psychpen' + key.slice(1))
  const output = JSON.parse(
    run(process.execPath, [
      '--input-type=module',
      '-e',
      `
    import { readFileSync } from 'node:fs'
    import { quickStart, sampleSize, figureStatistics } from './packageConsumer.mjs'
    import { examples } from './packageExamples.mjs'
    for(const name of ${JSON.stringify(imports)}) await import(name)
    const demo=quickStart([1,2,3,4,5],[1,3,2,5,4])
    const values=await examples(JSON.parse(readFileSync('samples.json','utf8')))
    console.log(JSON.stringify({values,demo,sampleSize,figures:figureStatistics([1,2,3,4,5],[1,3,2,5,4])}))
  `,
    ]),
  )
  const methods = Object.keys(STATISTICS_SUB_PAGES_LABELS)
  assert.equal(methods.length, 48)
  assert.deepEqual(new Set(Object.keys(output.values)), new Set([...methods, 'POWER']))
  for (const [name, value] of Object.entries(output.values)) assert(Number.isFinite(value), name)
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
  assert.deepEqual(output.demo.clusters, [0, 0, 0, 1, 1])
  assert.equal(output.sampleSize, 85)
  assert(Math.abs(output.demo.rho - 0.8) < 1e-14)
  assert(
    Math.abs(output.values.STRUCTURAL_EQUATION_MODEL - output.values.SIMPLE_MEDIATOR_TEST) < 1e-8,
  )
  console.log(archive.id, archive.size, 'bytes packed,', archive.unpackedSize, 'bytes installed')
  console.log(
    imports.length,
    'entry points, 48 methods, power, figure statistics, ESM and declarations passed',
  )
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
