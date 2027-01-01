import { expect, it } from 'vite-plus/test'

import { descriptionAnalysis } from '../src/lib/calculates/analysisReports'
import { calculate, prepareRows } from '../src/lib/calculates/pipeline'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { validateForm } from '../src/lib/records/parameters'

it('preserves interval settings, custom levels and score order in grouped reports and replay', () => {
  const rows = [
    { x: 1, g: 'a' },
    { x: 2, g: 'a' },
    { x: 3, g: 'a' },
    { x: 4, g: 'b' },
    { x: 4, g: 'b' },
  ]
  const options = {
    type: 'independent' as const,
    variable: 'x',
    group: 'g',
    statistic: ['ci', 'percentileRanks', 'percentiles', 'cv', 'excess'] as const,
    alpha: 0.1,
    scores: [4, 1],
    percentiles: [90, 10],
  }
  const form = { ...options, statistic: [...options.statistic] }
  const { cols, rows: data } = prepareRows(rows)
  expect(validateForm(labels.DESCRIPTION, form, calculate(cols, data).dataCols)).toEqual({
    values: form,
    columns: ['x', 'g'],
  })
  const { headers, rows: result } = descriptionAnalysis(rows, form).tables[0]
  expect(headers[1]).toContain('90%')
  expect(headers.slice(4, 6)).toEqual(['P90', 'P10'])
  expect(result[0][2]).toMatchObject({ value: 100 })
  expect(result[1][3]).toMatchObject({ value: 0 })
  expect(result[0][4]).toMatchObject({ value: 2.8 })
  expect(result[1][4]).toMatchObject({ value: 4 })
  expect(result[1][7]).toBe('—')
})

it('fills all custom columns for an empty sample and rejects missing settings', () => {
  const input = {
    type: 'peer' as const,
    variables: ['x'],
    statistic: ['percentiles' as const, 'percentileRanks' as const, 'ci' as const],
  }
  expect(() => descriptionAnalysis([], input)).toThrow()
  const { rows } = descriptionAnalysis([], { ...input, scores: [0], percentiles: [25, 80] })
    .tables[0]
  expect(rows).toEqual([['x', '—', '—', '—', '—']])
})
