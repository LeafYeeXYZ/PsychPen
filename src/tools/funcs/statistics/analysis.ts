import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { analysisOutput, type AnalysisResult } from '../../../lib/calculates/analysisResult'
import { checkColumns } from '../../../lib/checkers'
import { tx } from '../../../lib/locale'
import { checkReverse } from '../../../lib/study/score'
import type { DataRow, Variable } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

interface Context {
  rows: DataRow[]
  cols: Variable[]
  signal: AbortSignal
}

type Method = (typeof methods)[keyof typeof methods]

/**
 * Map tool arguments to the same form values used for calculation and display.
 * 将工具参数映射为计算和表单回填共用的值。
 */
export function analysis<N extends Funcs, S extends z.ZodObject, V extends object>(
  name: N,
  method: Method,
  help: string,
  schema: S,
  prepare: (input: z.output<S>) => {
    values: V
    numeric: string[]
    group?: string
    groups?: string[]
  },
  calculate: (values: V, context: Context) => Promise<AnalysisResult>,
) {
  function resolve(raw: unknown, cols: Variable[]) {
    const { values, numeric, group, groups = group ? [group] : [] } = prepare(schema.parse(raw))
    if (method === methods.ITEM_ANALYSIS && 'reverse' in values && Array.isArray(values.reverse))
      checkReverse(values.reverse, cols)
    checkColumns(cols, numeric, groups)
    const columns = [...numeric, ...groups]
    if (new Set(columns).size !== columns.length)
      throw new Error(
        tx('请选择互不重复的数据变量和分组变量', 'Choose distinct data and grouping variables.'),
      )
    return { values, columns }
  }
  return {
    ...defineTool(name, method, method + '。' + help, schema),
    method,
    resolve,
    async execute(raw: unknown, context: Context) {
      const { values } = resolve(raw, context.cols)
      context.signal.throwIfAborted()
      const output = analysisOutput(await calculate(values, context))
      context.signal.throwIfAborted()
      return { method, values, ...output }
    },
  }
}

export const column = z.string().min(1)
