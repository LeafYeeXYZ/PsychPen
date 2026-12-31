import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { completeHS, counts, totalBfi } from './data.mjs'
import { big5Header } from './gpuData.mjs'
import { checkFit, labels } from './methods.mjs'

const engines = ['psychpen', 'R', 'webR']
export const accuracyHeader = 'method,dataset,n,field,psychpen,R,absDiffR'
function csv(dir, file, columns, callback) {
  const [header, ...lines] = readFileSync(join(dir, file), 'utf8').trim().split(/\r?\n/)
  assert.equal(header, columns)
  for (const line of lines) {
    const cells = line.split(',')
    assert.equal(cells.length, header.split(',').length, line)
    const [method, sample, n, key, ...raw] = cells
    assert(labels.has(method), method)
    assert(Object.hasOwn(counts, sample), sample)
    const size = { FIML: totalBfi, Factorial: completeHS }[method] ?? counts[sample]
    assert.equal(Number(n), size, line)
    const values = raw.map((x) => {
      assert(x !== '' && Number.isFinite(Number(x)), line)
      return Number(x)
    })
    callback(method, sample, Number(n), key, values)
  }
}

export function results(dir) {
  const rows = new Map()
  csv(
    dir,
    'package-benchmarks.csv',
    'method,dataset,n,engine,batch,firstMs,medianMs,round1,round2,round3,round4,round5,round6,round7',
    (method, sample, n, engine, [batch, first, median, ...rounds]) => {
      if (!rows.has(method))
        rows.set(method, { sample, n, time: {}, first: {}, values: new Map(), maxR: 0 })
      const row = rows.get(method)
      assert(engines.includes(engine) && !Object.hasOwn(row.time, engine), method)
      assert(row.n === n && row.sample === sample, method)
      assert(
        Number.isSafeInteger(batch) && batch > 0 && first >= 0 && rounds.every((t) => t > 0),
        method,
      )
      assert.equal(median, rounds.toSorted((a, b) => a - b)[3], method)
      row.time[engine] = median
      row.first[engine] = first
    },
  )
  csv(
    dir,
    'package-accuracy.csv',
    accuracyHeader,
    (method, sample, n, field, [psychpen, r, dr]) => {
      const row = rows.get(method)
      assert(row && row.n === n && row.sample === sample, method)
      assert(field && !row.values.has(field), method + ' ' + field)
      row.values.set(field, { psychpen, r, dr })
      assert.equal(dr, Math.abs(psychpen - r), method + ' ' + field)
      if (dr > row.maxR) row.field = field
      row.maxR = Math.max(row.maxR, dr)
    },
  )
  assert.deepEqual(new Set(rows.keys()), new Set(labels.keys()))
  assert.deepEqual(
    new Set([...rows.values()].map((row) => row.sample)),
    new Set(Object.keys(counts)),
  )
  for (const [method, row] of rows) {
    assert.equal(Object.keys(row.time).length, 3, method)
    assert(row.values.size > 0, method)
    for (const [field, { psychpen, r }] of row.values)
      assert(
        checkFit(method, field, psychpen, r, row.n, (key) => row.values.get(key).r),
        method + ' ' + field + ' R',
      )
  }
  return rows
}

export function addBig5Timings(rows) {
  const [header, ...lines] = readFileSync(
    new URL('./results/gpu-benchmarks.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split('\n')
  assert.equal(header, big5Header)
  assert.equal(lines.length, 16)
  for (const [index, id] of ['WLSMV', 'LPA'].entries()) {
    const rounds = lines
      .slice(index * 8, index * 8 + 8)
      .map((record, i) => {
        const [method, sample, n, round, ...ms] = record.split(',')
        assert.deepEqual([method, sample, n, round], [id, 'BIG5', '19718', String(i)])
        assert(ms.length === 4 && ms.every((x) => Number.isFinite(+x) && +x > 0))
        return ms.map(Number)
      })
      .slice(1)
    const median = (j) => rounds.map((round) => round[j]).toSorted((a, b) => a - b)[3]
    rows.set(id + 'Big5', {
      values: new Map(),
      maxR: 0,
      first: {},
      n: 19718,
      sample: 'BIG5',
      time: { psychpen: median(0), gpu: median(1), R: median(2), webR: median(3) },
    })
  }
}

export const ratio = (value) => String(Number(value.toPrecision(3)))
export const number = (value) => value.toLocaleString('en-US')
const superscript = (n) =>
  String(n)
    .split('')
    .map((x) => (x === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[x]))
    .join('')
export function difference(x, tiny) {
  if (x === 0 && tiny) return ratio(tiny.mantissa) + ' × 10' + superscript(tiny.power)
  if (x === 0) return '0'
  if (x >= 0.001) return ratio(x)
  const [value, power] = x.toExponential(2).split('e')
  return Number(value) + ' × 10' + superscript(Number(power))
}
export function table(rows, lang) {
  const lines = [
    lang
      ? '| Method · dataset | N | Speed vs R | Speed vs webR | ΔR |'
      : '| 方法 · 数据集 | N | 相对 R | 相对 webR | ΔR |',
    '| --- | ---: | ---: | ---: | ---: |',
  ]
  for (const id of [...labels.keys(), 'WLSMVBig5', 'LPABig5']) {
    const label = labels.get(id.replace(/Big5$/, ''))
    const { sample, n, time, maxR } = rows.get(id)
    const row = [
      label[lang] + ' · ' + sample,
      number(n),
      ratio(time.R / time.psychpen) + '×',
      ratio(time.webR / time.psychpen) + '×',
      difference(maxR),
    ]
    lines.push('| ' + row.join(' | ') + ' |')
  }
  return lines.join('\n')
}

// Each row uses the same indicator order as its reference fit.
export function cfaRows(rows) {
  return [
    ['CFAml', 'ML'],
    ['CFA', 'MLR'],
    ['FIML', 'MLR + FIML'],
    ['WLSMV', 'WLSMV'],
    ['WLSMVBig5', 'WLSMV'],
  ].map(([id, estimator]) => {
    const { n, sample, values } = rows.get(id)
    const loadings = [...values].filter(([field]) => field.startsWith('std.'))
    assert.equal(loadings.length, sample === 'HS1939' ? 9 : sample === 'BIG5' ? 30 : 5, id)
    const [item, loading] = loadings.toSorted((a, b) => b[1].dr - a[1].dr)[0]
    const se = [...values].filter(([field]) => field.endsWith('SE'))
    const chi = values.get('chiSquare')
    assert.equal(values.get('df').dr, 0, id)
    return {
      id,
      name: estimator + ' · ' + sample,
      n,
      item,
      loading,
      chi,
      se: se.length ? Math.max(...se.map(([, v]) => v.dr)) : null,
    }
  })
}

export function cfaTable(rows, lang) {
  const lines = [
    lang
      ? '| CFA · dataset | N | PsychPen χ² | R χ² | Δχ² | ΔLoading | ΔSE |'
      : '| CFA · 数据集 | N | PsychPen χ² | R χ² | Δχ² | 载荷差 | ΔSE |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  for (const { name, n, loading, chi, se } of cfaRows(rows)) {
    const row = [
      name,
      number(n),
      chi.psychpen.toFixed(6),
      chi.r.toFixed(6),
      difference(chi.dr),
      difference(loading.dr),
      se === null ? '—' : difference(se),
    ]
    lines.push('| ' + row.join(' | ') + ' |')
  }
  return lines.join('\n')
}
