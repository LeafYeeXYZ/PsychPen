import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const datasets = fileURLToPath(new URL('./datasets/', import.meta.url))
// Keys for the callbacks, dataset, package, complete rows, SHA-256 of the source.
const manifest = [
  [
    'items',
    'bfi',
    'psych',
    2694,
    '68ae71a96c2157b0c49b8d8f8ccaee1292f5e92adce9a3f202fdc7efac883dc9',
  ],
  [
    'sat',
    'sat.act',
    'psych',
    687,
    '06fb2589849842bf5ef20efa0306476b8ab2fabce2ff0fdb97a0d0021959955d',
  ],
  [
    'vocab',
    'Vocab',
    'carData',
    30351,
    '176d0c333e2092d4097ddb5e5b57b44209f6cbfa315fdb1c7b271245bac9b601',
  ],
  [
    'growth',
    'VocabGrowth',
    'heplots',
    64,
    'ae7e0e22e97f5762e88c5c76fe3a3f02c93f6cfac381a745be4f1fc12563bbca',
  ],
  [
    'neuro',
    'NeuroCog',
    'heplots',
    242,
    'd85d33954969af64e4b75b860a0b57b8e5d507812f94a40bc3e4ffcde7171c9f',
  ],
  [
    'treatment',
    'anorexia',
    'MASS',
    72,
    '6f44d7ac59e879a4b206c801a985630f21aef7feb025a94d0f98444a93d80ccd',
  ],
  [
    'visits',
    'schizophrenia2',
    'HSAUR',
    38,
    'd0a555f180018df2ab297b761be2a47044d61de138c670c35b8dff008f86a2b9',
  ],
  [
    'long',
    'sleepstudy',
    'lme4',
    180,
    '20922ddc87d538bf2344f73d49000eeb2d7e14934b6191a3e071fefc329942c4',
  ],
  [
    'schools',
    'MathAchieve',
    'nlme',
    7185,
    '4d27c8692c3757f34ea9b2f6ecd0f5e86aa43f978c84bebd66a932501d51d15f',
  ],
  [
    'words',
    'WordMemory',
    'Stat2Data',
    10,
    'fdae880f441689bd44f5baecc179f815473c6aa302369cfb3702bd1dcd447889',
  ],
  [
    'aggression',
    'VerbAgg',
    'lme4',
    316,
    '4d3c3a0c4497e5a87b873038996a9878136b188ec5bef3b873dcb4858c18b75b',
  ],
  [
    'protest',
    'Garcia',
    'psych',
    129,
    'c348699e39bf36e40ceee76a7f9ae6e39a7313682e7e94436ab6f01ff9c3424b',
  ],
  [
    'stress',
    'StressAnxiety',
    'betareg',
    166,
    '5be004806662d8800ab2e1b7d78f18fbcd7c6285f1be996b60b420b5b8ad2d64',
  ],
  [
    'recall',
    'Friendly',
    'carData',
    30,
    'c0aa3363621927e90d69638455df5c320bd236d0be8d381779cb72a0e472e750',
  ],
  [
    'mood',
    'small.msq',
    'psych',
    197,
    '96c5663a314442c0481c82097d5c13f5a3ec943db010a3bee307051b32f0a7e4',
  ],
  [
    'adhd',
    'ADHD_df',
    'NeuroDataSets',
    355,
    '958ed31c531c311b25c0c48ae2b2ba93be93519391022e1c70611ee7333a7063',
  ],
  [
    'sleep',
    'sleep_disorder_df',
    'NeuroDataSets',
    82,
    '2c3c5d53a76fb0d4b526bf32e980c7ea41edeaaf8042dfef42d053b97300c6e1',
  ],
  [
    'health',
    'AddHealth',
    'heplots',
    4344,
    'e83a2922b701c15cc8c12c1996c26f649ced7c4de6713f16c759a8d02859d2f1',
  ],
  [
    'jury',
    'MockJury',
    'heplots',
    114,
    'add9a5b15595ae7f1ee1da9d644bc4828f2a7d19e042e809a19347c35213ab32',
  ],
  [
    'couples',
    'SexualFun',
    'vcd',
    16,
    'dc7da883596a3801475250545fd1c0667efb9cda7584664b7213d20ab5f30b57',
  ],
  [
    'hs',
    'HS1939',
    'lavaan',
    301,
    '17eaf75bc8c6bcbcf1e7a9340b01709c791710c272557c8fdafeeeb1ce9dbcaf',
  ],
]
export const counts = Object.fromEntries(manifest.map(([, name, , n]) => [name, n]))
// A published frequency table has 16 cells for 91 couples.
counts.SexualFun = 91
export const totalBfi = 2800
export const completeHS = 300
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')

export async function sources() {
  const raw = {}
  for (const [key, name, , , hash] of manifest) {
    const file = name + '.csv'
    // Existing override directories only contain the 20 Rdatasets files.
    const dir = name === 'HS1939' ? datasets : (process.env.PSYCHPEN_DATA ?? datasets)
    const bytes = await readFile(resolve(dir, file))
    assert.equal(digest(bytes), hash, file)
    raw[key] = { file, bytes }
  }
  return raw
}

export async function prepare(folder) {
  const source = join(folder, 'raw')
  mkdirSync(source)
  for (const { file, bytes } of Object.values(await sources()))
    writeFileSync(join(source, file), bytes)
  const files = { 'io.R': readFileSync(new URL('io.R', import.meta.url)) }
  writeFileSync(join(folder, 'io.R'), files['io.R'])
  execFileSync(
    'Rscript',
    ['--vanilla', fileURLToPath(new URL('data.R', import.meta.url)), source, folder],
    { timeout: 60000 },
  )
  function load(name, n, keepMissing = false) {
    const header = name + '.names',
      file = name + '.bin'
    files[header] = readFileSync(join(folder, header))
    files[file] = readFileSync(join(folder, file))
    const names = files[header].toString().trim().split(/\r?\n/)
    assert.equal(files[file].length, names.length * n * 8, file)
    const columns = names.map((_, j) => {
      const column = []
      for (let i = 0; i < n; i++) {
        const x = files[file].readDoubleLE((j * n + i) * 8)
        if (keepMissing && Number.isNaN(x)) column.push(null)
        else {
          assert(Number.isFinite(x), file)
          column.push(x)
        }
      }
      return column
    })
    return { names, columns }
  }
  const data = {
    hsFactors: load('HSFactors', completeHS).columns,
    wordConditions: load('WordConditions', counts.WordMemory).columns,
  }
  for (const [key, name, , n] of manifest) {
    const { names, columns } = load(name, n)
    if (name === 'HS1939') {
      assert.equal(names.join(','), 'x1,x2,x3,x4,x5,x6,x7,x8,x9')
      assert.equal(
        digest(files[name + '.bin']),
        'ddb3ea7de5085364a3a0eda2c2a0e732df9f7005af9ff3dd5fea49f694a90964',
        name,
      )
    }
    data[key] = columns
  }
  assert.equal(
    data.couples[2].reduce((sum, n) => sum + n, 0),
    counts.SexualFun,
  )
  const { names, columns } = load('bfiAll', totalBfi, true)
  assert.equal(names.join(','), 'N1,N2,N3,N4,N5')
  data.allItems = Array.from({ length: totalBfi }, (_, i) => {
    const cells = columns.map((column) => column[i])
    assert(
      cells.every((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 6)),
      'bfiAll',
    )
    return Object.fromEntries(cells.map((v, j) => [names[j], v]))
  })
  assert.equal(
    data.allItems.filter((row) => Object.values(row).every(Number.isFinite)).length,
    counts.bfi,
  )
  return { files, data }
}
