import { z } from 'zod'

import { VARIABLE_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { tx } from '../../../lib/locale'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_variable_view_type = z.strictObject({
  page: z.enum(VARIABLE_SUB_PAGES_LABELS),
})

export const nav_to_variable_view_desc: Map<VARIABLE_SUB_PAGES_LABELS, () => string> = new Map([
  [
    VARIABLE_SUB_PAGES_LABELS.VARIABLE_TABLE,
    () =>
      tx(
        '查看筛选前各列的类型、有效值数、缺失值数和统计量。上表列出源变量和缺失值处理设置，生成的子变量单独列在下表。',
        'Check column types, valid and missing counts, and statistics before filtering. Derived variables appear below the source variables.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.FIELDS,
    () =>
      tx(
        '核对角色、题目范围、值标签与缺失规则。SAV 的用户缺失需在此确认。',
        'Review roles, item ranges, value labels and missing codes. Confirm user-defined missing codes from SAV files here.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.SCALE,
    () =>
      tx(
        '可添加多个量表和维度，分别设置最低有效题数和求和或均分。维度沿用量表的量程、题目方向与缺失编码。按筛选和插值前的作答计分，先排除缺失再反向。',
        'Add scales and dimensions, each with its own minimum item count and choice of sum or mean. Dimensions share the scale’s range, item keys and missing codes. Scoring uses responses before filtering or imputation and excludes missing values before reversal.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.EXPERIMENT,
    () =>
      tx(
        '选择被试、反应时及条件或区组列，指定练习和作答编码。核对排除原因，确认使用长表或宽表。反应时剔除不改变正确率、错误率和遗漏率。',
        'Choose participant, reaction time and any condition or block columns. Specify practice and response codes. Review exclusions before applying the long or wide table. Reaction time exclusions do not change accuracy, error or omission rates.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.WAVES,
    () =>
      tx(
        '核查被试 ID 与时点、流失和组别变化，确认重复处理后转换宽长表。',
        'Check IDs, waves, attrition and group changes. Resolve duplicates before reshaping between long and wide formats.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.MISSING_VALUE,
    () =>
      tx(
        '选择一个或多个源变量，或单独选择「全部变量」。逐个输入缺失编码并按回车，点击「应用缺失值设置」替换原有定义。留空并应用可清除自定义编码。',
        'Select source variables or all variables. Enter each missing code and press Enter. Apply to replace existing codes or apply an empty list to clear them.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.INTERPOLATE,
    () =>
      tx(
        '选择数值型源变量和插值方法，点击「应用插值设置」。最临近点和拉格朗日插值还要选另一数值列作参考，全选时会排除参考列。插值方法留空可清除设置。',
        'Select numeric variables and an imputation method. For nearest neighbor or Lagrange, choose a separate numeric reference. Apply with no method selected to clear imputation.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.SUB_VARIABLES,
    () =>
      tx(
        '选好数值型源变量后，可同时选择标准化、中心化和离散化。离散化还需选择方法并填写组数。留空并应用可清除本页设置。',
        'Choose numeric source variables. Combine standardization, centering or binning. For bins, specify a method and count. Apply with no options selected to clear these transformations.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.DUMMY,
    () =>
      tx(
        '选择分类源变量和参照组，核对新列名。参照组各列为 0，缺失保留为空白。编码使用筛选和插值前的全部记录。',
        'Choose a categorical source and a reference. Review the column names. The reference has all zeros and missing values stay blank. Coding uses all rows before filtering and imputation.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.DATA_FILTER,
    () =>
      tx(
        '用「插入变量」填写保留条件，核对前五行预览后点击「应用筛选」。引用的变量有缺失时排除该行。统计、绘图和导出使用筛选后的数据，点击「清除筛选」可恢复全部行。',
        'Insert variables in the filter expression. Preview five rows, then apply the filter to analyses, plots and exports. Rows missing a referenced value drop out. Clear the filter to restore all rows.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.RANDOM,
    () =>
      tx(
        '在当前筛选范围内抽样或分组。可指定分层变量或唯一 ID。预览后确认新增抽取次数或组号列，保留原表和筛选。',
        'Sample or assign filtered rows, optionally by stratum or with a unique ID. Review and confirm the new draw count or group column. The original rows and filter stay in place.',
      ),
  ],
  [
    VARIABLE_SUB_PAGES_LABELS.COMPUTE_VAR,
    () =>
      tx(
        '输入不重复的列名，用「插入变量」编写表达式。核对预览后点击「生成变量」并确认。结果写入筛选前的全部行，引用的变量有缺失时结果也缺失。新列不会随源变量自动更新。',
        'Enter a unique name and expression. Review the preview and confirm. Values are computed once for all rows before filtering. Missing inputs produce missing results.',
      ),
  ],
])

export const nav_to_variable_view = defineTool(
  Funcs.NAV_TO_VARIABLE_VIEW,
  '打开变量页面',
  '仅导航到变量方法并返回操作说明。',
  nav_to_variable_view_type,
)
