import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import { analysisTools } from '../../tools/funcs/statistics'
import type { Variable } from '../../types'
import { tx } from '../locale'
import { menuName } from '../menu'
import type { Method } from './archive'

/**
 * Convert saved form fields to validated tool arguments for replay.
 * 将已保存的表单字段转换为工具参数并校验，供复算使用。
 */
export function parameters(method: Method, form: object) {
  const v: Record<string, unknown> = { ...form }
  const candidates = analysisTools.filter((t) => t.method === method)
  let raw: Record<string, unknown> = v
  if (method === methods.DESCRIPTION) {
    raw = {
      variables: v.type === 'independent' ? [v.variable] : v.variables,
      group: v.type === 'independent' ? v.group : undefined,
      statistic: v.statistic,
      ...(v.percentiles !== undefined && { percentiles: v.percentiles }),
      ...(v.scores !== undefined && { scores: v.scores }),
      ...(v.alpha !== undefined && { alpha: v.alpha }),
    }
  } else if (method === methods.PEARSON_CORRELATION_TEST) {
    raw = { variables: v.variable, alpha: v.alpha, correction: v.correction }
  } else if (method === methods.ONE_LINEAR_REGRESSION) {
    raw = { independent_var: v.x, dependent_var: v.y }
  } else if (candidates.length > 1) {
    if (v.type !== 'independent' && v.type !== 'paired')
      throw new Error(tx('请选择数据排列方式', 'Select the data layout'))
    raw =
      v.type === 'independent'
        ? { dataVar: v.variable, groupVar: v.group }
        : { variables: v.variables }
    if (method === methods.LEVENE_TEST) raw.center = v.center
  }
  const tool = candidates.find((t) => t.schema.safeParse(raw).success)
  if (!tool)
    throw new Error(
      tx(
        '{0} 的参数不完整或当前版本不支持，请恢复参数后检查',
        'Restore and check the settings for {0}',
        menuName(method),
      ),
    )
  return { tool, raw }
}

export function validateForm(method: Method, form: object, cols: Variable[]) {
  const { tool, raw } = parameters(method, form)
  return tool.resolve(raw, cols)
}
