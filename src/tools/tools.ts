import { getLanguage } from '../lib/locale'
import { menuName } from '../lib/menu'
import { custom_export } from './funcs/data/custom_export'
import { export_data } from './funcs/data/export_data'
import { get_user_stat_result } from './funcs/data/get_user_stat_result'
import { openPublicDataset, getCurrentPlot, exportResult } from './funcs/data/workspace'
import { nav_to_data_view } from './funcs/nav/nav_to_data_view'
import { nav_to_plots_view } from './funcs/nav/nav_to_plots_view'
import { nav_to_statistics_view } from './funcs/nav/nav_to_statistics_view'
import { nav_to_tools_view } from './funcs/nav/nav_to_tools_view'
import { nav_to_variable_view } from './funcs/nav/nav_to_variable_view'
import { analysisTools } from './funcs/statistics'
import { clear_sub_var, create_sub_var } from './funcs/variable/create_sub_var'
import { dummy_code } from './funcs/variable/dummy'
import { experimentTool } from './funcs/variable/experiment'
import { apply_filter, create_new_var } from './funcs/variable/expressions'
import { variableInfo } from './funcs/variable/info'
import { clear_interpolate, define_interpolate } from './funcs/variable/interpolate'
import { clear_missing_value, define_missing_value } from './funcs/variable/missing_value'
import { randomize } from './funcs/variable/randomize'
import { scoreScales } from './funcs/variable/scales'
import { plotTool } from './plots'
import { utilityTools } from './utilities'

const variableChanges = [
  create_new_var,
  scoreScales,
  create_sub_var,
  clear_sub_var,
  dummy_code,
  randomize,
  apply_filter,
  define_missing_value,
  clear_missing_value,
  define_interpolate,
  clear_interpolate,
]
export const dataChanges: ReadonlySet<string> = new Set(
  [...variableChanges, openPublicDataset].map((func) => func.name),
)

// Check data and permissions at execution time because both can change after registration.
const funcs = [
  nav_to_data_view,
  nav_to_tools_view,
  ...utilityTools,
  export_data,
  custom_export,
  nav_to_variable_view,
  nav_to_plots_view,
  nav_to_statistics_view,
  variableInfo,
  experimentTool,
  ...variableChanges,
  ...analysisTools,
  plotTool,
  getCurrentPlot,
  exportResult,
  get_user_stat_result,
  openPublicDataset,
]
export const funcsTools = funcs.map((func) => func.tool)
export const funcsLabel: ReadonlyMap<string, string> = new Map(
  funcs.map((func) => [func.name, func.label]),
)

const actions = new Map(
  Object.entries({
    下载当前结果: 'Download result',
    导出数据: 'Export data',
    打开变量页面: 'Open Variables',
    打开工具页面: 'Open Tools',
    打开数据页: 'Open Data',
    打开公开数据集: 'Open public dataset',
    打开绘图页面: 'Open Plots',
    打开统计页面: 'Open Statistics',
    查看变量摘要: 'View variable summary',
    预览实验汇总: 'Preview trial summaries',
    查看绘图参数: 'View plot settings',
    概率分布图: 'Distribution plot',
    抽样与覆盖率演示: 'Sampling and coverage',
    '正态分布与 t 分布动态演示': 'Distribution demo',
    清除子变量: 'Clear derived columns',
    清除插值方法: 'Clear imputation',
    清除缺失值定义: 'Clear missing codes',
    生成子变量: 'Create derived columns',
    绘制图表: 'Draw plot',
    '统计量与 P 值互转': 'Convert statistics and p values',
    自定义导出: 'Custom export',
    获取当前统计结果: 'Read report',
    设置插值方法: 'Set imputation',
    设置数据筛选规则: 'Filter rows',
  }),
)
export function toolLabel(name: string) {
  const label = funcsLabel.get(name)
  if (!label || getLanguage() === 'zh') return label
  return actions.get(label) ?? menuName(label, 'en')
}
