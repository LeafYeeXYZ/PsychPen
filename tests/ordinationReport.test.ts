import { canonicalCorrelation, principalComponents } from 'psychpen/ordination'
import { describe, expect, it } from 'vite-plus/test'

import { buildCCA, buildPCA } from '../src/lib/calculates/ordinationReport'
import { sheetText } from '../src/lib/publication/book'

const columns = [
  [1, 3, 4, 4, 2, 1, 2, 5],
  [10, 3, 6, 9, 14, 2, 8, 7],
  [8, 7, 6, 9, 5, 1, 2, 6],
  [7, 8, 9, 2, 3, 1, 4, 2],
]
const x = ['a|b', 'c']
const y = ['d', 'e']
const rows = columns[0].map((_, i) =>
  Object.fromEntries([...x, ...y].map((name, j) => [name, columns[j][i]])),
)
const incomplete = [{ d: 1 }, ...rows.slice(0, 3), { c: 8 }, ...rows.slice(3)]

describe('主成分分析报告', () => {
  it.each(['correlation', 'covariance'] as const)(
    '保留 %s 矩阵、载荷和成分得分的精度，双标图使用标准化得分',
    (matrix) => {
      const fit = principalComponents(columns.slice(0, 2), { matrix })
      const { report, chart, tables, derived } = buildPCA(incomplete, { variables: x, matrix })
      expect(derived.map((col) => col.name)).toEqual(['PC1', 'PC2'])
      expect(derived[0].values).toEqual([
        undefined,
        ...fit.scores.slice(0, 3).map((v) => v[0]),
        undefined,
        ...fit.scores.slice(3).map((v) => v[0]),
      ])
      expect(report).toContain('a\\|b')
      expect(chart.series[0].data).toEqual(fit.eigenvalues)
      expect(chart.companion?.series[0].data).toEqual(
        fit.scores.map((v) => v.map((s, j) => s / Math.sqrt(fit.eigenvalues[j]))),
      )
      expect(chart.companion?.vectors?.[0]).toEqual({
        name: x[0],
        x: fit.loadings[0][0],
        y: fit.loadings[0][1],
      })
      expect(sheetText(tables[1], true)).toContain(String(fit.loadings[1][1]))
      expect(sheetText(tables[2], true)).toContain(String(fit.matrix[0][1]))
    },
  )

  it('保留一个成分仍显示全部特征值，省略双标图', () => {
    const { chart, derived } = buildPCA(rows, {
      variables: x,
      matrix: 'correlation',
      components: 1,
    })
    expect(chart.companion).toBeUndefined()
    expect(chart.series[0].data).toHaveLength(2)
    expect(derived).toHaveLength(1)
  })

  it('变量共线时提示矩阵秩，省略零方差成分的得分', () => {
    const data = rows.map((row) => ({ ...row, other: 2 * row.c }))
    const { report, derived, chart } = buildPCA(data, {
      variables: ['c', 'other'],
      matrix: 'correlation',
    })
    expect(report).toContain('秩为 1')
    expect(derived).toHaveLength(1)
    expect(chart.companion).toBeUndefined()
  })
})

describe('典型相关分析报告', () => {
  it('两组变量共同筛选完整记录，按原顺序回填两组得分', () => {
    const fit = canonicalCorrelation(columns.slice(0, 2), columns.slice(2))
    const data = [
      rows[0],
      { ...rows[1], d: undefined },
      ...rows.slice(1),
      { ...rows[3], c: undefined },
    ]
    const { derived, tables } = buildCCA(data, { x, y })
    expect(derived.map((col) => col.name)).toEqual(['U1', 'U2', 'V1', 'V2'])
    for (const [i, column] of derived.entries()) {
      const scores = (i < 2 ? fit.x : fit.y).scores.map((v) => v[i % 2])
      expect(column.values).toEqual([scores[0], undefined, ...scores.slice(1), undefined])
    }
    expect(tables[0].rows[0][5]).toEqual({ kind: 'probability', value: fit.tests[0].p })
    expect(tables[1].rows).toHaveLength(8)
    expect(sheetText(tables[0], true)).toContain(String(fit.x.redundancy[1]))
    expect(sheetText(tables[1], true)).toContain(String(fit.y.structure[1][1]))
  })

  it('拒绝两组中重复的变量', () => {
    expect(() => buildCCA(rows, { x, y: ['c', 'd'] })).toThrow('重复')
  })
})
