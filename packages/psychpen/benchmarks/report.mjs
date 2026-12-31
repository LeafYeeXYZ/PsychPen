import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

import { contentDir, prefix, site } from '../../docs/paths.mjs'
import { cfaSummary } from './cfa.mjs'
import { bars } from './charts.mjs'
import { rateTable, summarize } from './expanded/summary.mjs'
import { big5Precision, precisionResults, precisionTable } from './precision.mjs'
import {
  addBig5Timings,
  caseTables,
  cfaRows,
  cfaTable,
  difference,
  ratio,
  results,
} from './results.mjs'

const check = process.argv.includes('--check')
const rows = results(import.meta.dirname + '/results')
const extended = cfaSummary(rows)
const packageCount = rows.size
addBig5Timings(rows)
const big5 = big5Precision(rows)
const {
  detail,
  groups: precision,
  largeDifferences,
  closer,
  rPassed,
  adjustedR,
  exceptions,
  direct,
  numeric,
} = precisionResults(rows, big5.primary)
const full = summarize(rows, detail, big5.expanded)
const passFile = new URL('./results/package-pass-rates.csv', import.meta.url)
if (check) assert.equal(readFileSync(passFile, 'utf8'), full.csv, passFile)
else writeFileSync(passFile, full.csv)
const total = full.total.toLocaleString('en-US')
const passPattern = /^\| \d+ (?:组测试|tests) +\|.*?(?:\n\|[^\n]*)+/m
console.log(
  full.total,
  'results, all passed in',
  full.scores.map((s) => s.strict).join('/'),
  'cases',
)
console.log(rateTable(full, 0))
const agreementRate = ((100 * full.agreement) / full.total).toFixed(2) + '%'
const agreementCount = full.agreement.toLocaleString('en-US')
console.log('Within 0.00005 of R defaults', agreementCount, 'of', total, agreementRate)
const all = Array.from(rows.values())
const values = all.flatMap((row) => [...row.values.values()])
const loadGap = Math.max(...cfaRows(rows).map(({ loading }) => loading.dr))
const fields = values.length
const passed = fields - exceptions.length
const adjustedPassed = rPassed - adjustedR.before + adjustedR.after
const rate = (count) => ((100 * count) / fields).toFixed(2) + '%'
const peak = Math.max(...all.map((r) => r.maxR))
const samples = new Set(all.map((row) => row.sample)).size
const close = values.filter((v) => v.dr <= 1e-8).length
const wins = all.filter(({ time: t }) => t.psychpen < Math.min(t.R, t.webR)).length
function speedup(group, engine) {
  const ratios = group.map(({ time }) => time[engine] / time.psychpen).toSorted((a, b) => a - b)
  const mid = ratios.length >> 1
  return ratio(ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2)
}
const ranked = all.toSorted((a, b) => b.time.R - a.time.R)
const third = Math.round(ranked.length / 3)
const workloads = [ranked.slice(0, third), ranked.slice(third, -third), ranked.slice(-third), all]
function speedTable(lang) {
  const labels = lang ? ['High', 'Medium', 'Low', 'Overall'] : ['高', '中', '低', '总体']
  return [
    lang
      ? '| Workload | Tests | Median speedup vs R | Median speedup vs webR |'
      : '| 计算负载 | 测试组数 | 相对 R 的中位加速 | 相对 webR 的中位加速 |',
    '| --- | ---: | ---: | ---: |',
    ...workloads.map(
      (group, i) =>
        `| ${labels[i]} | ${group.length} | ${speedup(group, 'R')}× | ${speedup(group, 'webR')}× |`,
    ),
  ].join('\n')
}
const read = (file) => readFileSync(file, 'utf8')
const sameTable = (value) => value.replaceAll(/ +/g, ' ').replaceAll(/-{3,}/g, '---')
const speedPattern = /^\| (?:Workload|计算负载) +\|.*?(?:\n\|[^\n]*)+/m
const casePattern = /^\| (?:Method · dataset|方法 · 数据集).*?(?:\n\|[^\n]*)+/m
const precisionPattern = /^\| (?:Method +\| Statistic|统计方法 +\| 统计量).*?(?:\n\|[^\n]*)+/m
function syncTables(file, tables) {
  let source = read(file)
  for (const [pattern, markdown] of tables) {
    const existing = source.match(pattern)?.[0]
    assert(existing, 'Missing results table in ' + file)
    if (check) assert.equal(sameTable(existing), sameTable(markdown), file)
    else source = source.replace(existing, markdown)
  }
  if (!check) writeFileSync(file, source)
  return source
}
if (process.argv.includes('--docs') && check) {
  const checklist = read('packages/docs/internal/verification.md')
    .split('## Public data checks')[1]
    .split('## ')[0]
  for (const value of [
    total + ' results',
    rows.size + ' tests',
    'first ' + packageCount + ' tests',
    fields - big5.primary.length + ' results',
  ])
    assert(checklist.includes(value), 'verification.md missing ' + value)
}
if (process.argv.includes('--docs'))
  for (const lang of [0, 1]) {
    const base = lang ? 'readme/en/' : 'readme/'
    const dir = contentDir(lang ? 'en' : 'zh')
    const performanceFile = dir + '/benchmarks.md'
    const file = dir + '/accuracy.md'
    const speeds = [speedPattern, speedTable(lang)]
    const cases = caseTables(rows, lang)
    const performance = syncTables(performanceFile, [speeds, [casePattern, cases.speed]])
    const source = syncTables(file, [
      [precisionPattern, precisionTable(precision, lang)],
      [/^\| CFA · .*?(?:\n\|[^\n]*)+/m, cfaTable(rows, lang)],
      [casePattern, cases.differences],
    ])
    const home = lang ? 'README.md' : 'README.zh-CN.md'
    const homepage = syncTables(home, [speeds, [passPattern, rateTable(full, lang)]])
    const path = base + 'performance.svg'
    const content = bars(rows, lang)
    if (check) {
      assert(homepage.includes('](' + path + ')'), path)
      assert.equal(read(path), content, path)
    } else writeFileSync(path, content)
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
      const precisionSection = source
        .split(lang ? '## Numerical accuracy and comparison with R' : '## 数值精度与 R 对照')[1]
        .split('\n|')[0]
      for (const count of [
        precision.length,
        direct,
        numeric,
        ...(exceptions.length ? [exceptions.length] : []),
        largeDifferences,
        close,
        rate(close),
      ]) {
        assert(precisionSection.includes(String(count)), file + ' missing precision count ' + count)
      }
      const summary = source.split('\n## ')[0]
      const readme = homepage
        .replace(/^## \[([^\]]+)\]\([^)]+\)$/gm, '## $1')
        .split(lang ? '## Performance' : '## 性能')[1]
        .split(lang ? '## License' : '## 许可')[0]
      const accuracy = readme.split(lang ? '## Numerical accuracy' : '## 数值精度')[1]
      for (const value of [total, agreementCount, agreementRate])
        assert(accuracy.includes(value), home + ' missing ' + value)
      assert(accuracy.includes('/package-pass-rates.csv)'), home)
      for (const [i, { strict, mean }] of full.scores.entries()) {
        assert(summary.includes(String(strict)), file)
        assert(summary.includes((mean * 100).toFixed(2) + '%'), file)
        const count = full.groups.reduce((sum, g) => sum + g.passed[i], 0)
        assert(precisionSection.includes(count.toLocaleString('en-US')), file)
      }
      for (const count of [fields, rPassed, adjustedPassed]) {
        assert(precisionSection.includes(String(count)), file)
      }
      const heading = lang ? 'Adjusted R settings' : 'R 的调整设置'
      const anchor = '#' + heading.toLowerCase().replaceAll(' ', '-')
      const url = site + prefix(lang ? 'en' : 'zh') + 'accuracy/' + anchor
      assert(accuracy.includes('](' + url + ')'), home + ' missing ' + anchor)
      const settings = source.split('## ' + heading + '\n')[1]?.split('\n- ')[0]
      for (const count of [
        adjustedR.count,
        adjustedR.before,
        adjustedR.after,
        fields - adjustedR.count,
      ])
        assert(settings?.includes(String(count)), file + ' missing adjusted R count ' + count)
      assert.equal(passed, fields, 'Review PsychPen pass rates in both languages')
      assert.deepEqual(full.failures, [])
      const tests = rows.size + (lang ? ' tests' : ' 组')
      const speedSummary = performance.split('\n## ')[0]
      for (const value of [samples, tests, wins, 'webR']) {
        assert(readme.includes(String(value)), home + ' missing ' + value)
        assert(speedSummary.includes(String(value)), performanceFile + ' missing ' + value)
      }
      for (const value of [tests, total])
        assert(summary.includes(value), file + ' missing ' + value)
      assert.equal(closer, largeDifferences, file + ' check which estimates are closer')
    }
  }
console.log(samples, 'datasets,', rows.size, 'cases,', fields, 'values, max |ΔR|', difference(peak))
console.log(
  'Within limits: PsychPen',
  passed,
  rate(passed),
  'R',
  rPassed,
  rate(rPassed),
  'adjusted R',
  adjustedPassed,
  rate(adjustedPassed),
)
console.log(
  'Refitted',
  adjustedR.count,
  'results:',
  adjustedR.before,
  'to',
  adjustedR.after,
  'within limits,',
  fields - adjustedR.count,
  'unchanged',
)
console.log(
  'Fastest',
  wins,
  'Median speedup vs R',
  speedup(all, 'R'),
  'vs webR',
  speedup(all, 'webR'),
)
console.log(speedTable(0))
for (const phase of ['time', 'first']) {
  for (const engine of ['R', 'webR']) {
    const faster = [...rows].filter(([, r]) => r[phase][engine] < r[phase].psychpen)
    if (faster.length) console.log(phase, engine, 'faster in', faster.length, 'cases')
  }
}
console.log('Fields within 1e-8 of R', close, 'Largest CFA loading difference', difference(loadGap))
console.log(
  largeDifferences,
  'differences above 1e-6,',
  closer,
  'closer to the independent reference in PsychPen',
)
console.log('Extended CFA', extended.models, 'models,', extended.loadings, 'loadings')

console.log(
  direct,
  'direct,',
  numeric,
  'numeric,',
  precision.length,
  'rows,',
  exceptions.length,
  'above limits',
)
if (exceptions.length) console.log('Above limits:', exceptions.join(', '))
