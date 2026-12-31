import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { efaSchema, efaSettings } from '../../../lib/calculates/efaSettings'
import { Funcs } from '../../enum'
import { analysis } from './analysis'

export const exploratoryTool = analysis(
  Funcs.EFA,
  methods.EFA,
  '探索量表结构。ordinal 为 true 时全为有序题，mixed 时另列 ordinalItems。含有序题可选 permutation 平行分析。省略 factors 时用平行分析选因子数，compare 比较其他模型，retention 另算 MAP、EKC 或 VSS。target 和 reference 按变量顺序每题一行，每因子一列，用空格或逗号分隔。scores 生成得分 CSV，bootstrap 估计载荷区间和结构稳定性。',
  efaSchema,
  (values) => {
    efaSettings(values)
    return { values, numeric: values.variables }
  },
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/efaReport')).efaReport(rows, values, signal),
)
