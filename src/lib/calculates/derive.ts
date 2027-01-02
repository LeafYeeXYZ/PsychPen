import { centralize, kmeans1d, max, min } from 'psychpen/descriptive'

import { ALLOWED_DISCRETE_METHODS, type DataRow, type Variable } from '../../types.ts'
import { tx } from '../locale'
import { derivedNames } from './derivedNames'
import { dummyValues, indicatorName } from './dummy'

/**
 * Write derived values into the input rows and prepend their column definitions.
 * 将子变量值直接写入输入行，并把子变量的列定义排在原有列之前。
 */
export function derive(
  dataCols: Variable[],
  dataRows: DataRow[],
  source: DataRow[] = dataRows,
): {
  updatedCols: Variable[]
  updatedRows: DataRow[]
} {
  const derivedCols: Variable[] = []
  for (const col of dataCols) {
    if (col.derived) continue
    if (col.dummy) {
      const { reference, prefix } = col.dummy
      const { columns } = dummyValues(source, col, reference)
      for (const [label, values] of columns) {
        const name = indicatorName(prefix, label)
        derivedCols.push({ name, derived: true, dummySource: col.name })
        for (let i = 0; i < dataRows.length; i++) dataRows[i][name] = values[i]
      }
    }
    if (!col.subVars) continue
    const names = derivedNames(col.name, col.subVars)
    if (names.standard || names.center) {
      if (col.type === '称名或等级数据') {
        throw new Error(
          names.standard
            ? tx(
                '请选择等距或等比变量进行标准化',
                'Select an interval or ratio variable to standardize',
              )
            : tx(
                '请选择等距或等比变量进行中心化',
                'Select an interval or ratio variable to center',
              ),
        )
      }
      if (names.standard && (col.mean === undefined || !col.std)) {
        throw new Error(
          tx(
            '变量 {0} 至少需要两个有效值且标准差须大于零',
            '{0} needs at least two valid values and a positive standard deviation',
            col.name,
          ),
        )
      }
      if (col.mean === undefined) {
        throw new Error(
          tx(
            '变量 {0} 缺少均值，请核对有效值',
            'Missing mean for {0}. Check the valid values',
            col.name,
          ),
        )
      }
      for (const name of [names.standard, names.center]) {
        if (name)
          derivedCols.push({
            name,
            derived: true,
            count: col.count,
            missing: col.missing,
            valid: col.valid,
            unique: col.unique,
            type: col.type,
          })
      }
      const values: number[] = []
      for (const row of dataRows) {
        const value = row[col.name]
        if (typeof value === 'number') values.push(value)
      }
      const centered = centralize(values)
      let index = 0
      for (const row of dataRows) {
        const value = typeof row[col.name] === 'number' ? centered[index++] : undefined
        if (names.standard && col.std)
          row[names.standard] = value === undefined ? undefined : value / col.std
        if (names.center) row[names.center] = value
      }
    }
    if (col.subVars.discrete && names.discrete) {
      const name = names.discrete
      if (col.type === '称名或等级数据') {
        throw new Error(
          tx('请选择等距或等比变量进行离散化', 'Select an interval or ratio variable to bin'),
        )
      }
      const data = dataRows.map((row) => row[col.name])
      if (data.some((v) => typeof v === 'string')) {
        throw new Error(tx('变量 {0} 含有非数值数据', '{0} contains nonnumeric values', col.name))
      }
      const valid = data.filter((v) => typeof v === 'number')
      const { groups, method } = col.subVars.discrete
      if (!Number.isInteger(groups) || groups < 2 || groups > valid.length)
        throw new Error(
          tx(
            '分组数须在 2 与有效样本数之间',
            'Choose between 2 and the number of valid observations',
          ),
        )
      const labels = discretize(valid, groups, method)
      derivedCols.push({
        name,
        derived: true,
        count: col.count,
        missing: col.missing,
        valid: col.valid,
        unique: groups,
        type: col.type,
      })
      let index = 0
      for (const row of dataRows) {
        row[name] = typeof row[col.name] === 'number' ? labels[index++] : undefined
      }
    }
  }
  const updatedCols = [...derivedCols, ...dataCols]
  const updatedRows = dataRows
  return { updatedCols, updatedRows }
}

function discretize(data: number[], groups: number, method: ALLOWED_DISCRETE_METHODS) {
  switch (method) {
    case ALLOWED_DISCRETE_METHODS.EQUAL_WIDTH: {
      const low = min(data)
      const width = (max(data) - low) / groups
      return data.map((value) =>
        width === 0 ? 0 : Math.min(groups - 1, Math.floor((value - low) / width)),
      )
    }
    case ALLOWED_DISCRETE_METHODS.EQUAL_FREQUENCY: {
      const ranks = new Map<number, number>()
      data
        .toSorted((a, b) => a - b)
        .forEach((value, i) => {
          if (!ranks.has(value)) ranks.set(value, Math.floor((i * groups) / data.length))
        })
      return data.map((value) => ranks.get(value))
    }
    case ALLOWED_DISCRETE_METHODS.CLUSTER:
      return kmeans1d(data, groups)
  }
}
