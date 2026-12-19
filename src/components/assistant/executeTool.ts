import type OpenAI from 'openai'

import { useNav, MAIN_PAGES_LABELS } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { compileExpression } from '../../lib/calculates/expression'
import { numericColumns, splitGroups } from '../../lib/calculates/groups'
import { runMediation } from '../../lib/calculates/runMediation'
import { tTestReport } from '../../lib/calculates/tTest'
import { isNumeric, isVariable } from '../../lib/checkers'
import { Funcs } from '../../tools/enum.ts'
import { custom_export_type } from '../../tools/funcs/data/custom_export.ts'
import { export_data_type } from '../../tools/funcs/data/export_data.ts'
import {
  nav_to_plots_view_desc,
  nav_to_plots_view_type,
} from '../../tools/funcs/nav/nav_to_plots_view.ts'
import {
  nav_to_statistics_view_desc,
  nav_to_statistics_view_type,
} from '../../tools/funcs/nav/nav_to_statistics_view.ts'
import {
  nav_to_tools_view_desc,
  nav_to_tools_view_type,
} from '../../tools/funcs/nav/nav_to_tools_view.ts'
import {
  nav_to_variable_view_desc,
  nav_to_variable_view_type,
} from '../../tools/funcs/nav/nav_to_variable_view.ts'
import {
  kolmogorov_smirnov_test_for_independent_vars_type,
  kolmogorov_smirnov_test_for_paired_vars_type,
} from '../../tools/funcs/statistics/kolmogorov_smirnov_test.ts'
import {
  kurtosis_skewness_test_for_independent_vars_type,
  kurtosis_skewness_test_for_paired_vars_type,
} from '../../tools/funcs/statistics/kurtosis_skewness_test.ts'
import {
  levene_test_for_independent_vars_type,
  levene_test_for_paired_vars_type,
} from '../../tools/funcs/statistics/levene_test.ts'
import { one_linear_regression_type } from '../../tools/funcs/statistics/one_linear_regression.ts'
import { one_sample_t_test_type } from '../../tools/funcs/statistics/one_sample_t_test.ts'
import { peer_sample_t_test_type } from '../../tools/funcs/statistics/peer_sample_t_test.ts'
import { simple_mediator_test_type } from '../../tools/funcs/statistics/simple_mediator_test.ts'
import { two_sample_t_test_type } from '../../tools/funcs/statistics/two_sample_t_test'
import { welch_t_test_type } from '../../tools/funcs/statistics/welch_t_test.ts'
import { apply_filter_type } from '../../tools/funcs/variable/apply_filter.ts'
import { create_new_var_type } from '../../tools/funcs/variable/create_new_var.ts'
import {
  clear_sub_var_type,
  create_sub_var_type,
} from '../../tools/funcs/variable/create_sub_var.ts'
import {
  clear_interpolate_type,
  define_interpolate_type,
} from '../../tools/funcs/variable/interpolate.ts'
import {
  clear_missing_value_type,
  define_missing_value_type,
} from '../../tools/funcs/variable/missing_value.ts'
import { funcsLabel } from '../../tools/tools'
import type { DataRow, Variable } from '../../types.ts'
import { ALLOWED_INTERPOLATION_METHODS } from '../../types.ts'
import { kolmogorovSmirnovTestCalculator } from '../statistics/KolmogorovSmirnovTest.tsx'
import { kurtosisSkewnessCalculator } from '../statistics/KurtosisSkewness.tsx'
import { leveneTestCalculator } from '../statistics/LeveneTest.tsx'
import { oneLinearRegressionCalculator } from '../statistics/OneLinearRegression.tsx'

const report = (text: string) => '##### 统计结果\n\n' + text

/** 可直接返回统计结果和导航信息。更改数据或下载文件的请求只生成待确认操作。 */
export async function executeTool(
  call: OpenAI.Chat.ChatCompletionMessageFunctionToolCall,
  cols: Variable[],
  rows: DataRow[],
  signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted()
  const fn = call.function.name
  const raw: unknown = JSON.parse(call.function.arguments || '{}')
  const nav = useNav.getState()
  switch (fn) {
    case Funcs.GET_USER_STAT_RESULT: {
      const result = useStates.getState().statResult
      if (nav.activeMainPage !== MAIN_PAGES_LABELS.STATISTICS) return '用户当前页面不在统计视图'
      return result ? report(result) : '用户还未进行统计分析'
    }
    case Funcs.NAV_TO_DATA_VIEW:
      nav.setMainPage('数据')
      return '已跳转到数据页'
    case Funcs.NAV_TO_VARIABLE_VIEW: {
      const { page } = nav_to_variable_view_type.parse(raw)
      nav.setMainPage('变量')
      nav.setVariableViewSubPage(page)
      return '已跳转到' + page + '。' + nav_to_variable_view_desc.get(page)
    }
    case Funcs.NAV_TO_PLOTS_VIEW: {
      const { page } = nav_to_plots_view_type.parse(raw)
      nav.setMainPage('绘图')
      nav.setPlotsViewSubPage(page)
      return '已跳转到' + page + '。' + nav_to_plots_view_desc.get(page)
    }
    case Funcs.NAV_TO_STATISTICS_VIEW: {
      const { page } = nav_to_statistics_view_type.parse(raw)
      nav.setMainPage('统计')
      nav.setStatisticsViewSubPage(page)
      return '已跳转到' + page + '。' + nav_to_statistics_view_desc.get(page)
    }
    case Funcs.NAV_TO_TOOLS_VIEW: {
      const { page } = nav_to_tools_view_type.parse(raw)
      nav.setMainPage('工具')
      nav.setToolsViewSubPage(page)
      return '已跳转到' + page + '。' + nav_to_tools_view_desc.get(page)
    }
    case Funcs.ONE_LINEAR_REGRESSION: {
      const { independent_var: x, dependent_var: y } = one_linear_regression_type.parse(raw)
      isNumeric([x, y], cols)
      const [xData, yData] = numericColumns(rows, [x, y])
      return report(oneLinearRegressionCalculator({ x, y, xData, yData }))
    }
    case Funcs.ONE_SAMPLE_T_TEST: {
      const config = one_sample_t_test_type.parse(raw)
      isNumeric([config.variable], cols)
      return report(tTestReport(rows, { ...config, kind: 'one' }))
    }
    case Funcs.PEER_SAMPLE_T_TEST: {
      const config = peer_sample_t_test_type.parse(raw)
      const names = [config.variable1, config.variable2]
      isNumeric(names, cols)
      return report(tTestReport(rows, { ...config, kind: 'paired' }))
    }
    case Funcs.TWO_SAMPLE_T_TEST:
    case Funcs.WELCH_T_TEST: {
      const welch = fn === Funcs.WELCH_T_TEST
      const config = (welch ? welch_t_test_type : two_sample_t_test_type).parse(raw)
      isNumeric([config.dataVar], cols)
      isVariable([config.groupVar], cols)
      return report(tTestReport(rows, { ...config, kind: welch ? 'welch' : 'independent' }))
    }
    case Funcs.SIMPLE_MEDIATOR_TEST: {
      const config = simple_mediator_test_type.parse(raw)
      const names = [config.x, config.m, config.y]
      isNumeric(names, cols)
      const [xData, mData, yData] = numericColumns(rows, names)
      return report(await runMediation({ ...config, xData, mData, yData, N: xData.length }, signal))
    }
    case Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_INDEPENDENT_VARS:
    case Funcs.KURTOSIS_SKEWNESS_TEST_FOR_INDEPENDENT_VARS: {
      const ks = fn === Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_INDEPENDENT_VARS
      const { dataVar, groupVar } = (
        ks
          ? kolmogorov_smirnov_test_for_independent_vars_type
          : kurtosis_skewness_test_for_independent_vars_type
      ).parse(raw)
      isNumeric([dataVar], cols)
      isVariable([groupVar], cols)
      const calc = ks ? kolmogorovSmirnovTestCalculator : kurtosisSkewnessCalculator
      return report(
        calc({
          type: 'independent',
          variable: dataVar,
          group: groupVar,
          ...splitGroups(rows, dataVar, groupVar),
        }),
      )
    }
    case Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_PAIRED_VARS:
    case Funcs.KURTOSIS_SKEWNESS_TEST_FOR_PAIRED_VARS: {
      const ks = fn === Funcs.KOLMOGOROV_SMIRNOV_TEST_FOR_PAIRED_VARS
      const { variables } = (
        ks
          ? kolmogorov_smirnov_test_for_paired_vars_type
          : kurtosis_skewness_test_for_paired_vars_type
      ).parse(raw)
      isNumeric(variables, cols)
      const calc = ks ? kolmogorovSmirnovTestCalculator : kurtosisSkewnessCalculator
      const data = variables.map((name) => numericColumns(rows, [name])[0])
      return report(calc({ type: 'paired', variables, data }))
    }
    case Funcs.LEVENE_TEST_FOR_INDEPENDENT_VARS: {
      const { dataVar, groupVar, center } = levene_test_for_independent_vars_type.parse(raw)
      isNumeric([dataVar], cols)
      isVariable([groupVar], cols)
      const { groups, data } = splitGroups(rows, dataVar, groupVar)
      return report(
        leveneTestCalculator({
          type: 'independent',
          variable: dataVar,
          group: groupVar,
          center,
          data: data.flat(),
          groups: data.flatMap((list, i) => list.map(() => groups[i])),
        }),
      )
    }
    case Funcs.LEVENE_TEST_FOR_PAIRED_VARS: {
      const { variables, center } = levene_test_for_paired_vars_type.parse(raw)
      isNumeric(variables, cols)
      const samples = variables.map((name) => numericColumns(rows, [name])[0])
      return report(
        leveneTestCalculator({
          type: 'paired',
          variables,
          center,
          data: samples.flat(),
          groups: samples.flatMap((list, i) => list.map(() => variables[i])),
        }),
      )
    }
    case Funcs.CUSTOM_EXPORT:
      custom_export_type.parse(raw)
      break
    case Funcs.EXPORT_DATA:
      export_data_type.parse(raw)
      break
    case Funcs.DEFINE_MISSING_VALUE:
      isVariable(define_missing_value_type.parse(raw).variable_names, cols, true)
      break
    case Funcs.CLEAR_MISSING_VALUE:
      isVariable(clear_missing_value_type.parse(raw).variable_names, cols, true)
      break
    case Funcs.DEFINE_INTERPOLATE: {
      const { variable_names, method, reference_variable } = define_interpolate_type.parse(raw)
      isNumeric(variable_names, cols, true)
      if (
        method === ALLOWED_INTERPOLATION_METHODS.NEAREST ||
        method === ALLOWED_INTERPOLATION_METHODS.LAGRANGE
      ) {
        if (!reference_variable) throw new Error('插值缺少参考变量')
        isNumeric([reference_variable], cols)
      }
      break
    }
    case Funcs.CLEAR_INTERPOLATE:
      isNumeric(clear_interpolate_type.parse(raw).variable_names, cols, true)
      break
    case Funcs.CREATE_SUB_VAR:
      isNumeric(create_sub_var_type.parse(raw).variable_names, cols)
      break
    case Funcs.CLEAR_SUB_VAR:
      isNumeric(clear_sub_var_type.parse(raw).variable_names, cols)
      break
    case Funcs.APPLY_FILTER: {
      const { filter_expression } = apply_filter_type.parse(raw)
      if (filter_expression.trim()) compileExpression(filter_expression, cols)
      break
    }
    case Funcs.CREATE_NEW_VAR: {
      const { calc_expression } = create_new_var_type.parse(raw)
      compileExpression(calc_expression, cols)
      break
    }
    default:
      throw new Error('未知工具 ' + fn)
  }
  return '已请求「' + funcsLabel.get(fn) + '」，等待用户手动确认。'
}
