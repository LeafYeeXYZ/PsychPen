import { kmeans } from 'ml-kmeans'

import { ALLOWED_DISCRETE_METHODS, type DataRow, type Variable } from '../../types.ts'
import { max, min } from '../statistics/base'

/**
 * 生成子变量
 * @param dataCols 数据列
 * @param dataRows 数据行
 */
export function derive(
  dataCols: Variable[],
  dataRows: DataRow[],
): {
  updatedCols: Variable[]
  updatedRows: DataRow[]
} {
  const derivedCols: Variable[] = []
  for (const col of dataCols) {
    if (col.derived) {
      continue
    }
    if (col.subVars?.standard) {
      if (col.type === '称名或等级数据') {
        throw new Error('请选择等距或等比变量进行标准化')
      }
      if (col.mean === undefined || !col.std) {
        throw new Error(`变量 ${col.name} 至少需要两个有效值且标准差须大于零`)
      }
      derivedCols.push({
        name: `${col.name}_标准化`,
        derived: true,
        count: col.count,
        missing: col.missing,
        valid: col.valid,
        unique: col.unique,
        type: col.type,
      })
      for (const row of dataRows) {
        const value = row[col.name]
        row[`${col.name}_标准化`] =
          typeof value === 'number' ? (value - col.mean) / col.std : undefined
      }
    }
    if (col.subVars?.center) {
      if (col.type === '称名或等级数据') {
        throw new Error('请选择等距或等比变量进行中心化')
      }
      if (col.mean === undefined) {
        throw new Error(`变量 ${col.name} 没有计算均值, 可能为内部错误`)
      }
      derivedCols.push({
        name: `${col.name}_中心化`,
        derived: true,
        count: col.count,
        missing: col.missing,
        valid: col.valid,
        unique: col.unique,
        type: col.type,
      })
      for (const row of dataRows) {
        const value = row[col.name]
        row[`${col.name}_中心化`] = typeof value === 'number' ? value - col.mean : undefined
      }
    }
    if (col.subVars?.discrete) {
      if (col.type === '称名或等级数据') {
        throw new Error('请选择等距或等比变量进行离散化')
      }
      const data = dataRows.map((row) => row[col.name])
      if (data.some((v) => typeof v === 'string')) {
        throw new Error(`变量 ${col.name} 含有非数值数据, 可能为内部错误`)
      }
      const groups = col.subVars.discrete.groups
      if (
        !Number.isInteger(groups) ||
        groups < 2 ||
        groups > data.filter((v) => v !== undefined).length
      )
        throw new Error('分组数须在 2 与有效样本数之间')
      const method = col.subVars.discrete.method
      const discrete = new Discrete(
        data.filter((v) => typeof v === 'number'),
        groups,
        method,
      )
      const predictedData = data.map((v) =>
        typeof v === 'number' ? discrete.predictor(v) : undefined,
      )
      derivedCols.push({
        name: `${col.name}_${method}离散`,
        derived: true,
        count: col.count,
        missing: col.missing,
        valid: col.valid,
        unique: groups,
        type: col.type,
      })
      predictedData.forEach((v, i) => {
        dataRows[i][`${col.name}_${method}离散`] = v
      })
    }
  }
  const updatedCols = [...derivedCols, ...dataCols]
  const updatedRows = dataRows
  return { updatedCols, updatedRows }
}

/** 变量离散化 */
class Discrete {
  /**
   * 变量离散化
   * @param data 原始数据
   * @param groups 分组数
   * @param methed 离散化方法
   */
  constructor(data: number[], groups: number, methed: ALLOWED_DISCRETE_METHODS) {
    this.method = methed
    this.groups = groups
    this.#data = data.toSorted((a, b) => a - b)
    this.#min = min(data)
    this.#max = max(data)
    switch (methed) {
      case ALLOWED_DISCRETE_METHODS.EQUAL_WIDTH: {
        this.predictor = (sample: number | undefined) => {
          if (sample === undefined || sample === null) {
            return undefined
          }
          return this.#range === 0
            ? 0
            : Math.min(
                this.groups - 1,
                Math.floor((sample - this.#min) / (this.#range / this.groups)),
              )
        }
        break
      }
      case ALLOWED_DISCRETE_METHODS.EQUAL_FREQUENCY: {
        const ranks = new Map<number, number>()
        this.#data.forEach((value, i) => {
          if (!ranks.has(value)) ranks.set(value, Math.floor((i * this.groups) / this.#count))
        })
        this.predictor = (sample) => (sample === undefined ? undefined : ranks.get(sample))
        break
      }
      case ALLOWED_DISCRETE_METHODS.CLUSTER: {
        if (new Set(data).size < groups) throw new Error('聚类分组数上限为不同取值的数量')
        const { clusters } = kmeans(
          data.map((v) => [v]),
          groups,
          { seed: 42 },
        )
        this.#kmeans = new Map(clusters.map((v, i) => [data[i], v]))
        this.predictor = (index: number | undefined) => {
          if (typeof index === 'undefined') {
            return undefined
          }
          return this.#kmeans?.get(index)
        }
        break
      }
    }
  }

  /** 分组器 */
  predictor: (data: number | undefined) => number | undefined
  /** 分组方法 */
  method: ALLOWED_DISCRETE_METHODS
  /** 分组数 */
  groups: number
  /** 排序后数据 */
  #data: number[]
  /** 数据最小值 */
  #min: number
  /** 数据最大值 */
  #max: number
  /** 数据全距 */
  get #range() {
    return this.#max - this.#min
  }
  /** 数据量 */
  get #count() {
    return this.#data.length
  }
  /** 聚类分析的分析结果 (原始数据 => 分组) */
  #kmeans?: Map<number, number>
}
