// Regenerate the Markdown tables and all four SVGs from the published CSVs.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

import { cfaSummary } from './cfa.mjs'
import { agreementBars, bars } from './charts.mjs'
import { agreement, cfaRows, cfaTable, difference, ratio, results, table } from './results.mjs'

const check = process.argv[2] === '--check'
const rows = results('docs')
const extended = cfaSummary(rows)
const all = Array.from(rows.values())
const values = all.flatMap((row) => [...row.values.values()]).filter((v) => v.dr !== null)
const loadGap = Math.max(...cfaRows(rows).map(({ loading }) => loading.dr))
const { count: fields, ranked } = agreement(rows)
const peak = Math.max(...all.map((r) => r.maxR))
const samples = new Set(all.map((row) => row.sample)).size
const within = fields - ranked.length
const close = values.filter((v) => v.dr <= 1e-8).length
const wins = all.filter(({ time: t }) => t.psychpen < Math.min(t.R, t.webR)).length
function speedup(engine) {
  const ratios = all.map(({ time }) => time[engine] / time.psychpen).toSorted((a, b) => a - b)
  const mid = ratios.length >> 1
  return ratio(ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2)
}
const read = (file) => readFileSync(file, 'utf8')
const sameTable = (value) => value.replaceAll(/ +/g, ' ').replaceAll(/-{3,}/g, '---')
for (const lang of [0, 1]) {
  const base = lang ? 'readme/en/' : 'readme/'
  const file = lang ? 'docs/en/benchmarks.md' : 'docs/benchmarks.md'
  let source = read(file)
  for (const [pattern, markdown] of [
    [/^\| CFA · .*?(?:\n\|[^\n]*)+/m, cfaTable(rows, lang)],
    [/^\| (?:Method · dataset|方法 · 数据集).*?(?:\n\|[^\n]*)+/m, table(rows, lang)],
  ]) {
    const existing = source.match(pattern)?.[0]
    assert(existing, 'Missing results table in ' + file)
    if (check) assert.equal(sameTable(existing), sameTable(markdown), file)
    else source = source.replace(existing, markdown)
  }
  if (!check) writeFileSync(file, source)
  const homepage = read(lang ? 'README.md' : 'README.zh-CN.md')
  for (const [filename, chart] of [
    ['performance.svg', bars],
    ['agreement.svg', agreementBars],
  ]) {
    const path = base + filename,
      content = chart(rows, lang)
    if (check) {
      assert(homepage.includes('](' + path + ')'), path)
      assert.equal(read(path), content, path)
    } else writeFileSync(path, content)
  }
  if (check) {
    assert(source.includes(difference(peak)), file + ' missing ' + difference(peak))
    const details = source.split('package-cfa.csv)')[1]?.split('\n')[0]
    for (const value of [
      extended.models,
      extended.loadings,
      difference(extended.loadGap),
      difference(extended.chiGap),
    ])
      assert(details?.includes(String(value)), file + ' missing extended CFA value ' + value)
    const summary = source.split('\n## ')[0]
    const readme = homepage
      .split(lang ? '## Performance' : '## 性能')[1]
      .split(lang ? '## Documentation' : '## 文档')[0]
    for (const value of [
      samples,
      rows.size,
      fields,
      ranked.length,
      within,
      ((100 * within) / fields).toFixed(2) + '%',
      close,
      ((100 * close) / fields).toFixed(2) + '%',
      wins,
    ]) {
      assert(readme.includes(String(value)), 'README missing ' + value)
      assert(summary.includes(String(value)), file + ' missing ' + value)
    }
    for (const engine of ['R', 'webR']) {
      const speed = speedup(engine) + (lang ? '×' : ' 倍')
      assert(summary.includes(speed), file + ' missing ' + speed)
      assert(readme.includes(speed), 'README missing ' + speed)
    }
  }
}
console.log(samples, 'datasets,', rows.size, 'cases,', fields, 'values, max |ΔR|', difference(peak))
console.log('Fastest', wins, 'Median speedup vs R', speedup('R'), 'vs webR', speedup('webR'))
for (const phase of ['time', 'first']) {
  for (const engine of ['R', 'webR']) {
    const faster = [...rows].filter(([, r]) => r[phase][engine] < r[phase].psychpen)
    if (faster.length) console.log(phase, engine, 'faster in', faster.length, 'cases')
  }
}
console.log('Fields within 1e-8 of R', close, 'Largest CFA loading difference', difference(loadGap))
console.log('Extended CFA', extended.models, 'models,', extended.loadings, 'loadings')
