import { expect, it } from 'vite-plus/test'

import type { ReportChart } from '../src/lib/calculates/analysisResult'
import { setLanguage } from '../src/lib/locale'
import { reportFigure } from '../src/lib/publication/chart'
import type { CaseMark } from '../src/lib/publication/multivariateFigure'

it('uses one scale for both axes and shows the multiplier for large covariance loadings', () => {
  const chart: ReportChart = {
    title: 'PCA',
    x: 'PC1',
    y: 'PC2',
    series: [
      {
        name: 'Cases',
        scatter: true,
        data: [
          [1, 1],
          [0, 0],
          [-1, -1],
        ],
      },
    ],
    vectorLabel: 'Loadings',
    vectors: [
      { name: 'A', x: 1e6, y: 0 },
      { name: 'B', x: 0, y: 1e6 },
    ],
  }
  const figure = reportFigure(chart)
  expect(figure.description).toContain('Loadings × 7.5e-7')
  expect(figure.table.slice(1)).toEqual([
    ['1', 'A', '1000000', '0'],
    ['2', 'B', '0', '1000000'],
  ])
  const arrows = figure.marks.filter((m) => m.kind === 'path' && m.width === 2.4)
  expect(arrows).toHaveLength(2)
  const lengths = arrows.map((mark) => {
    if (mark.kind !== 'path') throw new Error('Missing arrow')
    const [x, y, u, v] = mark.d.slice(1).split(/[ L]/).map(Number)
    return Math.hypot(x - u, y - v)
  })
  expect(lengths[0]).toBeGreaterThan(0)
  expect(lengths[0]).toBeCloseTo(lengths[1], 1)
})

it('preserves overlapping points and row gaps in the preview and the exported chart', () => {
  const chart: ReportChart = {
    title: 'Scatter',
    x: 'X',
    y: 'Y',
    series: [
      {
        name: 'A',
        scatter: true,
        cases: [1, 5],
        data: [
          [0, 1],
          [2, 3],
        ],
      },
      {
        name: 'B',
        scatter: true,
        cases: [3, 7],
        data: [
          [0, 1],
          [3, 5],
        ],
      },
    ],
  }
  const points: CaseMark[] = []
  const preview = reportFigure(chart, points)
  expect(points.map(({ row, name }) => [row, name])).toEqual([
    [1, 'A'],
    [5, 'A'],
    [3, 'B'],
    [7, 'B'],
  ])
  expect(points[0].position).toEqual(points[2].position)
  expect(preview.table[3]).toEqual(['3', 'B', '0', '1'])
  try {
    setLanguage('en', false)
    expect(reportFigure(structuredClone(chart)).marks).toEqual(preview.marks)
  } finally {
    setLanguage('zh', false)
  }
})

it('uses merge order for tied heights without implying a horizontal cut exists', () => {
  const tree: ReportChart = {
    title: 'Tree',
    x: 'Row',
    y: 'Height',
    series: [],
    dendrogram: {
      cases: [3, 5, 9, 12],
      order: [2, 3, 0, 1],
      clusters: 2,
      merges: [
        { left: -3, right: -4, height: 0 },
        { left: -1, right: -2, height: 1 },
        { left: 1, right: 2, height: 1 },
      ],
    },
  }
  const tied = reportFigure(tree)
  expect(tied.table.slice(1)).toEqual([
    ['#1', '9', '12', '0'],
    ['#2', '3', '5', '1'],
    ['#3', '#1', '#2', '1'],
  ])
  expect(tied.marks.some((m) => m.kind === 'path' && m.dash)).toBe(false)
  if (!tree.dendrogram) throw new Error('Missing tree')
  tree.dendrogram.clusters = 3
  const cut = reportFigure(tree)
  expect(cut.marks.some((m) => m.kind === 'path' && m.dash)).toBe(true)
  expect(cut.table).toEqual(tied.table)
})

it('draws even a long chain of 5,000 leaves in bounded batches', () => {
  const order = Array.from({ length: 5000 }, (_, i) => i)
  const figure = reportFigure({
    title: 'Tree',
    x: 'Row',
    y: 'Height',
    series: [],
    dendrogram: {
      cases: order.map((i) => i + 1),
      order,
      clusters: 2,
      merges: order.slice(1).map((i) => ({ left: i === 1 ? -1 : i - 1, right: -i - 1, height: i })),
    },
  })
  expect(figure.table).toHaveLength(5000)
  expect(figure.marks.length).toBeLessThan(150)
  expect(JSON.stringify(figure.marks)).not.toMatch(/NaN|undefined|Infinity/)
})
