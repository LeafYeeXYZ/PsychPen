import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { agrees, tolerance } from './methods.mjs'

export const cfaFile = 'package-cfa.csv'
const header = 'dataset,model,estimator,n,df,field,psychpen,R,absDiffR'

// Fit the same item blocks in both programs. The full set includes the four
// timed cases, so the two reports can also be checked against each other.
export function publicCfa(folder, cfa, check) {
  const script = fileURLToPath(new URL('./cfa.R', import.meta.url))
  execFileSync('Rscript', ['--vanilla', script], { cwd: folder, timeout: 120000 })
  const models = JSON.parse(readFileSync(join(folder, 'models.json'), 'utf8'))
  assert.equal(models.length, 35)
  const lines = [header]
  const prior = check
    ? readFileSync(join(import.meta.dirname, 'results', cfaFile), 'utf8')
        .trim()
        .split(/\r?\n/)
    : null
  if (prior) assert.equal(prior[0], header)
  for (const {
    dataset,
    model,
    method,
    factors,
    records,
    n,
    df,
    chi,
    indices,
    loadings,
  } of models) {
    const fitId = [dataset, model, method, n, df].join(',')
    const fiml = method === 'FIML'
    const result = cfa(records, {
      factors,
      estimator: fiml ? 'MLR' : method,
      missing: fiml ? 'fiml' : 'listwise',
    })
    const fit = result.fit
    assert(fit.converged && fit.proper && result.n === n && fit.df === df, fitId)
    const items = Object.values(factors).flat()
    assert.deepEqual(
      result.loadings.map((x) => x.item),
      items,
      fitId,
    )
    assert.equal(loadings.length, items.length)
    const record = (field, a, value) => {
      // jsonlite formats numeric vectors to at most 15 significant digits.
      const b = Number(value)
      const key = fitId + ',' + field
      const diff = Math.abs(a - b)
      assert(Number.isFinite(a) && Number.isFinite(b), key)
      if (field === 'chiSquare') assert(diff / n <= 1e-6, key)
      else if (field.startsWith('std.')) assert(diff <= 1e-4, key)
      else assert(diff <= 1e-6, key)
      if (prior) {
        const [x, y, dr] = prior[lines.length].split(',').slice(6).map(Number)
        assert.equal(prior[lines.length], [key, x, y, dr].join(','), key)
        assert.equal(dr, Math.abs(x - y), key)
        assert(agrees('CFA', field, a, x) && agrees('CFA', field, b, y), key)
        assert(diff <= dr + tolerance('CFA', field), key)
      }
      lines.push([key, a, b, diff].join(','))
    }
    record('chiSquare', fit.chiSquare, chi)
    record('CFI', fit.cfi, indices[0])
    record('TLI', fit.tli, indices[1])
    record('RMSEA', fit.rmsea, indices[2])
    result.loadings.forEach(({ item, standardized }, i) =>
      record('std.' + item, standardized, loadings[i]),
    )
  }
  if (prior) assert.equal(lines.length, prior.length)
  console.log('Public CFA:', models.length, 'models,', lines.length - 1, 'values')
  return lines.join('\n') + '\n'
}

// Validate the extended table offline, including the overlap with the timed cases.
export function cfaSummary(rows) {
  const [first, ...lines] = readFileSync(join(import.meta.dirname, 'results', cfaFile), 'utf8')
    .trim()
    .split(/\r?\n/)
  assert.equal(first, header)
  const common = new Map([
    ['HS1939,three-factor,ML', 'CFAml'],
    ['HS1939,three-factor,MLR', 'CFA'],
    ['bfi,N,FIML', 'FIML'],
    ['bfi,N,WLSMV', 'WLSMV'],
  ])
  const models = new Map()
  let loadings = 0,
    loadGap = 0,
    chiGap = 0
  for (const line of lines) {
    const cells = line.split(',')
    assert(cells.length === 9 && cells.every(Boolean), line)
    const id = cells.slice(0, 3).join(',')
    const [n, df] = cells.slice(3, 5).map(Number)
    const field = cells[5]
    const [a, b, dr] = cells.slice(6).map(Number)
    assert(Number.isSafeInteger(n) && n > 0 && Number.isSafeInteger(df) && df > 0, line)
    assert([a, b, dr].every(Number.isFinite) && Math.abs(a - b) === dr, line)
    if (!models.has(id)) models.set(id, { n, df, fields: new Set() })
    const model = models.get(id)
    assert(n === model.n && df === model.df && !model.fields.has(field), line)
    model.fields.add(field)
    if (field.startsWith('std.')) {
      loadings++
      loadGap = Math.max(loadGap, dr)
    } else if (field === 'chiSquare') chiGap = Math.max(chiGap, dr)
    else assert(['CFI', 'TLI', 'RMSEA'].includes(field), line)
    if (common.has(id)) {
      const row = rows.get(common.get(id))
      const pair = row.values.get(field)
      assert(n === row.n && df === row.values.get('df').r && pair, line)
      assert(Math.abs(a - pair.psychpen) < 1e-10 && Math.abs(b - pair.r) < 1e-10, line)
    }
  }
  for (const id of common.keys()) assert(models.has(id), id)
  for (const [id, { fields }] of models) {
    assert(fields.size >= 7, id)
    for (const key of ['chiSquare', 'CFI', 'TLI', 'RMSEA']) assert(fields.has(key), id)
  }
  return { models: models.size, loadings, loadGap, chiGap }
}
