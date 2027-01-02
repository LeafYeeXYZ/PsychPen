import { expect, it } from 'vite-plus/test'

import { oneWayAnovaReport, peerAnovaReport } from '../src/lib/calculates/analysisReports'
import { standardizedCI } from '../src/lib/calculates/effectIntervals'
import { factorialReport } from '../src/lib/calculates/factorialReport'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { blockReport } from '../src/lib/calculates/regressionReports'
import { runFactorial } from '../src/lib/calculates/runFactorial'
import { tTestReport } from '../src/lib/calculates/tTest'
import { reportTables } from '../src/lib/reportMarkdown'

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
const z = [3, 1, 7, 8, 6, 17, 8, 12]
const rows = x.map((v, i) => ({
  x: v,
  y: y[i],
  z: z[i],
  group: Math.floor(i / 2),
  pair: Number(i >= 3),
}))
const signal = new AbortController().signal

const limits = (report: string) =>
  reportTables(report)
    .find((t) => t.header.includes('偏 η²'))
    ?.rows.map((r) => r.at(-1))

// Displayed limits were checked by inverting R pt or pf at both tail levels.
it('uses the signed departure from the null, retaining a two-sided effect interval for one-sided t tests', () => {
  const options = { alpha: 0.05, alternative: 'less', expect: 1 } as const
  const { report: one } = tTestReport(rows, {
    ...options,
    kind: 'one',
    variable: 'x',
    expect: 7,
    alpha: 0.1,
  })
  expect(one).toContain('d 90% CI')
  expect(one).toContain('[<i>-.423</i>, <i>.749</i>]')
  const { report: paired } = tTestReport([...rows, { x: 100 }], {
    ...options,
    kind: 'paired',
    variable1: 'x',
    variable2: 'y',
  })
  expect(paired).toContain('dz 的置信区间为双侧')
  expect(paired).toContain('配对差值的标准差')
  expect(paired).toContain('[<i>-1.228</i>, <i>.251</i>]')
  const groups = { ...options, dataVar: 'x', groupVar: 'pair', expect: -1 }
  const { report: independent } = tTestReport(rows, { ...groups, kind: 'independent' })
  expect(independent).toContain('[<i>-4.226</i>, <i>-.365</i>]')
  const { report: welch } = tTestReport(rows, { ...groups, kind: 'welch' })
  expect(welch).not.toContain('d 95% CI')
  expect(welch).toContain('合并标准差')
  expect(welch).toContain('(−∞,')
})

// Independent 44-digit quadrature of the conditional normal CDF over χ²(df).
it.each([
  [2, 1_000_000, 0.5, -0.8859055084905147, 1.8859052584906053],
  [3, 10_000_000, -0.1, -1.2315859021627085, 1.031585907162708],
  [1_000_000, 5, 2, 1.1234703855495576, 2.8765286144630386],
])('preserves the d interval for samples of %i and %i', (a, b, d, low, high) => {
  const ci = standardizedCI(d, a, 0.05, b)
  expect(ci).toEqual([expect.closeTo(low, 12), expect.closeTo(high, 12)])
})

it('reports fixed-design η² and f without applying their intervals to repeated measures', () => {
  const opt = { value: 'x', group: 'group' }
  const test = reportTables(oneWayAnovaReport(rows, opt))[0]
  expect(test.rows[0][6]).toBe('[<i>.163</i>, <i>.942</i>]')
  expect(test.rows[0][8]).toBe('[<i>.441</i>, <i>4.041</i>]')
  const zero = oneWayAnovaReport(
    rows.map((r, i) => ({ ...r, x: i % 2 })),
    opt,
  )
  expect(reportTables(zero)[0].rows[0].slice(-3)).toEqual(['—', '<i>.000</i>', '—'])
  expect(peerAnovaReport(rows, { value: ['x', 'y'] })).not.toContain('η² 95% CI')
})

it('uses the complete-case count for partial η² and leaves follow-up p adjustments intact', async () => {
  const { report: ancova } = await ancovaReport(
    [...rows, { x: 15, group: 1 }],
    { group: 'group', value: 'x', controls: ['z'], correction: 'holm' },
    signal,
  )
  expect(reportTables(ancova)[0].rows[0].at(-1)).toBe('[<i>.000</i>, <i>.919</i>]')
  const { report: manova } = await manovaReport(
    rows,
    { group: 'group', variables: ['x', 'y'], controls: ['z'] },
    signal,
  )
  const followUp = reportTables(manova)[1]
  expect(followUp.header.slice(-2)).toEqual(['95% CI', 'Holm p'])
  expect(followUp.rows[0].at(-2)).toBe('[<i>.000</i>, <i>.919</i>]')
})

it('matches the two-factor and factorial intervals for the same between-subjects design', async () => {
  const cells = rows.map((r, i) => ({ ...r, a: Math.floor(i / 4), b: Math.floor(i / 2) % 2 }))
  const two = await factorialReport(
    cells,
    { value: 'x', factorA: 'a', factorB: 'b', correction: 'holm' },
    signal,
  )
  const multi = await runFactorial(cells, { value: 'x', between: ['a', 'b'] }, signal)
  expect(limits(two.report)?.[0]).toContain('[')
  expect(limits(multi.report)).toEqual(limits(two.report))
  const mixed = await factorialReport(
    cells,
    { group: 'a', variables: ['x', 'y'], correction: 'holm' },
    signal,
  )
  expect(mixed.report).not.toContain('偏 η² | 95% CI')
})

it('retains unrounded incremental f² bounds for export and omits inference for a perfect fit', () => {
  const options = { y: 'x', blocks: [['z'], ['y']] }
  const { tables } = blockReport(rows, options)
  // Invert the Poisson mixture of beta CDFs at 60 digits. R pf loses about 8 digits here.
  expect(tables[0].rows[1].at(-1)).toMatchObject({
    kind: 'interval',
    lower: expect.closeTo(0.03480697100407489, 12),
    upper: expect.closeTo(5.105798392980168, 12),
  })
  const perfect = blockReport(
    rows.map((r) => ({ ...r, x: r.y + r.z })),
    options,
  )
  expect(perfect.tables[0].rows[1].slice(-2)).toEqual(['—', '—'])
})
