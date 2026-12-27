import { z } from 'zod'

import { VARIABLE_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_variable_view_type = z.strictObject({
  page: z.enum(VARIABLE_SUB_PAGES_LABELS),
})

export const nav_to_variable_view_desc: Map<VARIABLE_SUB_PAGES_LABELS, string> = new Map([
  [
    VARIABLE_SUB_PAGES_LABELS.VARIABLE_TABLE,
    '查看筛选前各列的类型、有效值数、缺失值数和统计量。上表列出源变量和缺失值处理设置，生成的子变量单独列在下表。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.FIELDS,
    '核对角色、题目范围、值标签与缺失规则。SAV 的用户缺失需在此确认。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.SCALE,
    '选择题目和反向题、量程、缺失编码与最低有效题数，核对预览后生成计分列。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.WAVES,
    '核查被试 ID 与时点、流失和组别变化，确认重复处理后转换宽长表。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.MISSING_VALUE,
    '选择一个或多个源变量，或单独选择「全部变量」。逐个输入缺失编码并按回车，点击「应用缺失值设置」替换原有定义。留空并应用可清除自定义编码。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.INTERPOLATE,
    '选择数值型源变量和插值方法，点击「应用插值设置」。最临近点和拉格朗日插值还要选另一数值列作参考，全选时会排除参考列。插值方法留空可清除设置。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.SUB_VARIABLES,
    '选好数值型源变量后，可同时选择标准化、中心化和离散化。离散化还需选择方法并填写组数。点击「应用子变量设置」生成子变量。子变量选项留空会清除所选源变量的全部子变量。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.DATA_FILTER,
    '用「插入变量」填写保留条件，核对前五行预览后点击「应用筛选」。引用的变量有缺失时排除该行。统计、绘图和导出使用筛选后的数据，点击「清除筛选」可恢复全部行。',
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.COMPUTE_VAR,
    '输入不重复的列名，用「插入变量」编写表达式。核对预览后点击「生成变量」并确认。结果写入筛选前的全部行，引用的变量有缺失时结果也缺失。新列不会随源变量自动更新。',
  ],
])

export const nav_to_variable_view = defineTool(
  Funcs.NAV_TO_VARIABLE_VIEW,
  '打开变量页面',
  '仅导航到变量方法并返回操作说明。',
  nav_to_variable_view_type,
)
