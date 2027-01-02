import { correlationTable, type CorrelationTableOptions } from 'psychpen/correlation'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { bounded, tableMarkdown, value, type Cell, type ResultTable } from '../publication/table'
import { tableColumns, type CorrelationTableValues } from './correlationTableOptions'

export function tableInput(rows: DataRow[], options: CorrelationTableValues) {
  const { variables, method = 'pearson', missing, diagonal, reliability, stars = true } = options
  const columns = new Map(
    tableColumns(options).map((name) => [
      name,
      rows.map((row) => {
        const v = row[name]
        return typeof v === 'number' && Number.isFinite(v) ? v : undefined
      }),
    ]),
  )
  const column = (name: string) => columns.get(name) ?? []
  const settings: CorrelationTableOptions = {
    method,
    missing,
    diagonal,
    reliability:
      diagonal === 'reliability'
        ? variables.map((name) => {
            const entry = reliability?.find((e) => e.variable === name)
            return entry?.coefficient ?? entry?.items?.map(column)
          })
        : undefined,
  }
  return {
    data: variables.map(column),
    variables,
    stars,
    options: settings,
    itemCount: columns.size - variables.length,
  }
}

export type TableInput = ReturnType<typeof tableInput>

export function buildCorrelationTable({ data, variables, stars, options }: TableInput) {
  const { rows, pairs } = correlationTable(data, options)
  const pairwise = options.missing === 'pairwise'
  const title =
    options.method === 'spearman'
      ? tx('描述统计与 Spearman 等级相关', 'Descriptive statistics and Spearman correlations')
      : tx('描述统计与 Pearson 相关', 'Descriptive statistics and Pearson correlations')
  const sample = pairwise
    ? tx(
        '成对删除，n 为各变量的有效样本量，上三角为每对变量的样本量。',
        'Pairwise deletion. The n column gives valid counts by variable and the upper triangle gives pair counts.',
      )
    : tx('整行删除，N = {0}。', 'Listwise deletion, N = {0}.', rows[0].n)
  const notes: string[] = []
  const matrix = rows.map((row, i) => {
    const cells = Array<Cell>(rows.length).fill('')
    if (options.diagonal === 'reliability')
      cells[i] = row.diagonal === undefined ? '' : bounded(row.diagonal)
    else if (row.diagonal === 1) cells[i] = 1
    return cells
  })
  for (const { i, j, r, p, n } of pairs) {
    matrix[j][i] = bounded(r, stars ? p : undefined)
    if (pairwise) matrix[i][j] = n
  }
  if (options.diagonal === 'reliability') {
    const estimated = rows.flatMap((row, i) => (row.alphaN !== undefined ? [i + 1] : []))
    const supplied = rows.flatMap((row, i) =>
      row.diagonal !== undefined && row.alphaN === undefined ? [i + 1] : [],
    )
    const separator = tx('、', ', ')
    if (estimated.length) {
      notes.push(
        supplied.length
          ? tx(
              '对角线中，变量 {0} 列出 Cronbach α，变量 {1} 列出已知信度。',
              'The diagonal shows Cronbach’s α for {0} and supplied reliability for {1}.',
              estimated.join(separator),
              supplied.join(separator),
            )
          : tx('对角线为 Cronbach α。', 'The diagonal shows Cronbach’s α.'),
      )
      const changed = rows.flatMap((row, i) =>
        row.alphaN !== undefined && row.alphaN !== row.n
          ? [tx('变量 {0}（n = {1}）', 'variable {0} (n = {1})', i + 1, row.alphaN)]
          : [],
      )
      if (changed.length)
        notes.push(
          tx(
            '{0} 的 α 仅按题目完整的记录估计。',
            'Estimates of α exclude incomplete item responses for {0}.',
            changed.join(separator),
          ),
        )
    } else
      notes.push(tx('对角线为已知信度。', 'The diagonal shows supplied reliability coefficients.'))
  }
  if (pairs.some(({ r }) => r === undefined))
    notes.push(
      tx(
        '样本不足或变量无变异的相关系数记为横线。',
        'A dash marks too few pairs or a constant variable.',
      ),
    )
  if (stars && pairs.some(({ p }) => p !== undefined))
    notes.push(
      tx(
        '双侧检验，p 值未校正。* p < .05，** p < .01，*** p < .001。',
        'Two-sided tests, unadjusted p values. * p < .05, ** p < .01, *** p < .001.',
      ),
    )
  const table: ResultTable = {
    id: 'correlationTable',
    title,
    sample,
    notes,
    headers: [
      tx('变量', 'Variable'),
      ...(pairwise ? ['n'] : []),
      'M',
      'SD',
      ...variables.map((_, i) => String(i + 1)),
    ],
    rows: rows.map((row, i) => [
      i + 1 + '. ' + variables[i],
      ...(pairwise ? [row.n] : []),
      value(row.mean),
      value(row.sd),
      ...matrix[i],
    ]),
  }
  return {
    report: ['## ' + title, tableMarkdown(table), [sample, ...notes].join(tx('', ' '))].join(
      '\n\n',
    ),
    tables: [table],
  }
}
