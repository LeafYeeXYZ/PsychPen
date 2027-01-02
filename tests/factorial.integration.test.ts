import { expect, it } from 'vite-plus/test'

import { factorialInput, runFactorial } from '../src/lib/calculates/runFactorial'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../src/lib/catalog'
import { reportFigure } from '../src/lib/publication/chart'
import { parameters } from '../src/lib/records/parameters'
import type { DataRow, Variable } from '../src/types'

const variables = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
const rows: DataRow[] = Array.from({ length: 40 }, (_, i) => ({
  group: i % 2,
  site: Math.floor(i / 2) % 2,
  ...Object.fromEntries(variables.map((v, j) => [v, ((i + j) ** 3 + 17 * j) % 31])),
}))
const within = [
  { name: 'A', levels: ['a', 'b'] },
  { name: 'B', levels: ['1', '2', '3'] },
]
const opt = {
  variables,
  within,
  between: ['group', 'site'],
  x: 'B',
  line: 'A',
  facet: 'group',
  hold: [{ name: 'site', level: '0' }],
  test: ['A'],
  by: ['B', 'site'],
  error: 'se' as const,
}
const signal = new AbortController().signal

it('uses a common complete sample for model, slices and panels and matches the analysis tool', async () => {
  const incomplete = [...rows, { ...rows[0], a1: undefined }]
  const result = await runFactorial(incomplete, opt, signal)
  expect(result.report).toContain('纳入 40 条完整记录，因缺失排除 1 条')
  expect(result.report).toContain('group × site × A × B')
  expect(result.report).not.toMatch(/undefined|NaN/)
  const chart = result.chart
  if (!chart) throw new Error('Expected interaction plot')
  expect(chart.categories).toEqual(['1', '2', '3'])
  expect(chart.series.map((s) => s.panel)).toEqual([
    'group = 0',
    'group = 0',
    'group = 1',
    'group = 1',
  ])
  const figure = reportFigure(chart)
  expect(figure.table).toHaveLength(13)
  expect(figure.table.every((r) => r.length === 5)).toBe(true)
  const observed = rows.filter((r) => !r.group && !r.site).map((r) => Number(r.a1))
  expect(chart.series[0].data[0]).toBeCloseTo(
    observed.reduce((s, v) => s + v, 0) / observed.length,
    12,
  )
  const cols: Variable[] = [...variables, 'group', 'site'].map((name) => ({
    name,
    type: '等距或等比数据',
  }))
  const { tool, raw } = parameters(methods.FACTORIAL_REPEATED_ANOVA, opt)
  const output = await tool.execute(raw, { rows: incomplete, cols, signal })
  expect(output.report).toEqual(result.report)
  expect(output.chart).toEqual(result.chart)
})

it('rejects reused columns, unmatched cells and invalid plot dimensions', async () => {
  expect(() => factorialInput(rows, { ...opt, variables: [...variables.slice(1), 'b3'] })).toThrow()
  expect(() => factorialInput(rows, { ...opt, variables: variables.slice(1) })).toThrow()
  await expect(runFactorial(rows, { ...opt, facet: 'A' }, signal)).rejects.toThrow()
  await expect(
    runFactorial(rows, { ...opt, hold: [{ name: 'site', level: '2' }] }, signal),
  ).rejects.toThrow()
})

it('omits duplicate adjusted columns when no multiplicity correction is selected', async () => {
  const { report, tables } = await runFactorial(rows, { ...opt, correction: 'none' }, signal)
  expect(report).toContain('未作多重比较校正')
  expect(
    tables?.filter((t) => ['指定效应', '两两比较'].includes(t.title)).map((t) => t.headers.at(-1)),
  ).toEqual(['偏 η²', '95% CI'])
})
