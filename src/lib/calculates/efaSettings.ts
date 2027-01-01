import { z } from 'zod'

import { tx } from '../locale'
import { extractionKeys, rotationKeys } from './analysisOptions'
import { seedSchema } from './seedSchema'

const count = z.int().positive()
const item = z.string().min(1)
export const efaSchema = z.strictObject({
  variables: z.array(item).min(3),
  ordinal: z.union([z.boolean(), z.literal('mixed')]).default(false),
  ordinalItems: z.array(item).min(1).optional().describe('混合题目中有序题的列名'),
  factors: count.optional(),
  compare: z.array(count).optional(),
  retention: z.array(z.enum(['map', 'ekc', 'vss'])).optional(),
  vssMax: count.optional(),
  extraction: z.enum(extractionKeys).default('minres'),
  rotation: z.enum(rotationKeys).default('geominQ'),
  target: z.string().optional().describe('目标旋转须指定至少两个因子。* 表示自由载荷'),
  reference: z.string().optional().describe('用于 Tucker 一致性检验的数值载荷矩阵'),
  parallel: z.enum(['normal', 'permutation']).optional(),
  iterations: z.int().min(10).max(1000).default(100),
  seed: seedSchema,
  scores: z.enum(['regression', 'bartlett']).optional(),
  crossLoading: z.number().positive().max(1).optional(),
  bootstrap: z.int().min(10).max(10000).optional(),
  confidence: z.number().gt(0).lt(1).optional(),
})

export type EfaOptions = z.output<typeof efaSchema>

function loadingMatrix<T>(
  text: string,
  p: number,
  k: number | undefined,
  parse: (value: string) => T,
) {
  const lines = text.trim().split(/\r?\n/)
  const rows = lines.map((line) =>
    line
      .trim()
      .split(/\s*[,，]\s*|\s+/)
      .map(parse),
  )
  const width = k || rows[0].length
  if (rows.length !== p || rows.some((row) => row.length !== width))
    throw new Error(
      tx(
        '载荷矩阵应有 {0} 行、{1} 列，每题一行、每个因子一列',
        'Use {0} rows and {1} columns for the loadings, one row per item and one column per factor.',
        p,
        width,
      ),
    )
  return rows
}

function loading(value: string) {
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
    throw new Error(tx('请检查载荷矩阵中的数值', 'Check the numbers in the loading matrix.'))
  return Number(value)
}

export function efaSettings(options: EfaOptions) {
  const {
    variables,
    ordinal,
    ordinalItems,
    target,
    reference,
    factors,
    compare = [],
    ...rest
  } = options
  const p = variables.length
  const indices = ordinalItems?.map((name) => variables.indexOf(name))
  if (ordinal === 'mixed') {
    if (
      !indices?.length ||
      indices.includes(-1) ||
      new Set(indices).size !== indices.length ||
      indices.length === p
    )
      throw new Error(
        tx(
          '请从已选题目中指定不重复的有序题，至少保留一道连续题',
          'Select distinct ordinal items from the chosen columns and leave at least one continuous item.',
        ),
      )
  } else if (indices)
    throw new Error(
      tx('仅混合模式可指定部分有序题', 'Choose mixed items to specify an ordinal subset.'),
    )
  if (!ordinal && rest.parallel === 'permutation')
    throw new Error(tx('逐题置换需包含有序题', 'Item permutation requires ordinal items.'))
  if (rest.rotation === 'target') {
    if (!factors || factors < 2 || !target?.trim())
      throw new Error(
        tx(
          '目标旋转需指定至少两个因子并填写目标矩阵',
          'Specify at least two factors and enter a target matrix for target rotation.',
        ),
      )
  } else if (target?.trim())
    throw new Error(
      tx('填写目标矩阵时请选择目标旋转', 'Select target rotation to use a target matrix.'),
    )
  if (rest.vssMax !== undefined && !rest.retention?.includes('vss'))
    throw new Error(tx('指定 VSS 上限时请选择 VSS', 'Select VSS to set its maximum factor count.'))
  if (rest.confidence !== undefined && !rest.bootstrap)
    throw new Error(
      tx(
        '设置置信水平时请填写 Bootstrap 次数',
        'Enter a bootstrap count to set the confidence level.',
      ),
    )
  return {
    ...rest,
    ordinal: ordinal === true,
    ordinalItems: indices,
    requested: factors ?? 0,
    compare,
    target: target?.trim()
      ? loadingMatrix(target, p, factors, (value) =>
          value === '*' || value === 'null' ? null : loading(value),
        )
      : undefined,
    reference: reference?.trim() ? loadingMatrix(reference, p, factors, loading) : undefined,
  }
}
