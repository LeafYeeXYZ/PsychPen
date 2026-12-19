import { custom_export } from './funcs/data/custom_export'
import { export_data } from './funcs/data/export_data'
import { get_user_stat_result } from './funcs/data/get_user_stat_result'
import { openExample, getCurrentPlot, exportResult } from './funcs/data/workspace'
import { nav_to_data_view } from './funcs/nav/nav_to_data_view'
import { nav_to_plots_view } from './funcs/nav/nav_to_plots_view'
import { nav_to_statistics_view } from './funcs/nav/nav_to_statistics_view'
import { nav_to_tools_view } from './funcs/nav/nav_to_tools_view'
import { nav_to_variable_view } from './funcs/nav/nav_to_variable_view'
import { analysisTools } from './funcs/statistics'
import { apply_filter } from './funcs/variable/apply_filter'
import { create_new_var } from './funcs/variable/create_new_var'
import { clear_sub_var, create_sub_var } from './funcs/variable/create_sub_var'
import { variableInfo } from './funcs/variable/info'
import { clear_interpolate, define_interpolate } from './funcs/variable/interpolate'
import { clear_missing_value, define_missing_value } from './funcs/variable/missing_value'
import { plotTool } from './plots'
import { utilityTools } from './utilities'

const variableChanges = [
  create_new_var,
  create_sub_var,
  clear_sub_var,
  apply_filter,
  define_missing_value,
  clear_missing_value,
  define_interpolate,
  clear_interpolate,
]
export const dataChanges: ReadonlySet<string> = new Set(
  [...variableChanges, openExample].map((func) => func.name),
)

// 完整工具按固定顺序注册。是否允许操作取决于执行时的实际数据和用户确认。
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
  ...variableChanges,
  ...analysisTools,
  plotTool,
  getCurrentPlot,
  exportResult,
  get_user_stat_result,
  openExample,
]
export const funcsTools = funcs.map((func) => func.tool)
export const funcsLabel: ReadonlyMap<string, string> = new Map(
  funcs.map((func) => [func.name, func.label]),
)
