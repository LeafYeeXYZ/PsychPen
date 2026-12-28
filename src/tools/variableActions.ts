import { useData } from '../hooks/useData'
import { compileExpression } from '../lib/calculates/expression'
import { prepareVariableChange, type VariableChange } from '../lib/calculates/variableActions'
import { tx } from '../lib/locale'
import { fieldText } from '../lib/study/labels'
import type { Variable } from '../types'
import { Funcs } from './enum'
import { apply_filter } from './funcs/variable/apply_filter'
import { create_new_var } from './funcs/variable/create_new_var'
import { clear_sub_var, create_sub_var } from './funcs/variable/create_sub_var'
import { clear_interpolate, define_interpolate } from './funcs/variable/interpolate'
import { clear_missing_value, define_missing_value } from './funcs/variable/missing_value'

function parseChange(fn: string, raw: unknown): VariableChange {
  switch (fn) {
    case Funcs.DEFINE_MISSING_VALUE: {
      const { variable_names, missing_values } = define_missing_value.schema.parse(raw)
      return {
        kind: 'missing',
        names: variable_names,
        values: [...new Set(missing_values.map(String))],
      }
    }
    case Funcs.CLEAR_MISSING_VALUE:
      return { kind: 'missing', names: clear_missing_value.schema.parse(raw).variable_names }
    case Funcs.DEFINE_INTERPOLATE: {
      const { variable_names, method, reference_variable } = define_interpolate.schema.parse(raw)
      return { kind: 'interpolation', names: variable_names, method, reference: reference_variable }
    }
    case Funcs.CLEAR_INTERPOLATE:
      return { kind: 'interpolation', names: clear_interpolate.schema.parse(raw).variable_names }
    case Funcs.CREATE_SUB_VAR: {
      const { variable_names, standardize, centralize, discretize } =
        create_sub_var.schema.parse(raw)
      return {
        kind: 'subVariables',
        names: variable_names,
        subVars: { standard: standardize, center: centralize, discrete: discretize },
      }
    }
    case Funcs.CLEAR_SUB_VAR:
      return { kind: 'subVariables', names: clear_sub_var.schema.parse(raw).variable_names }
    default:
      throw new Error(tx('未知变量操作 {0}', 'Unknown variable action {0}', fn))
  }
}

function describeChange(change: VariableChange, all: boolean, count: number) {
  const target = all
    ? change.kind === 'missing'
      ? tx('全部 {0} 个源变量', 'all {0} source variables', count)
      : tx('全部 {0} 个可插值的数值型源变量', 'all {0} eligible numeric source variables', count)
    : change.names.map((name) => tx('「{0}」', '“{0}”', name)).join(tx('、', ', '))
  switch (change.kind) {
    case 'missing':
      return change.values
        ? tx(
            '将{0}的缺失值定义替换为 {1}。',
            'Replace the missing codes for {0} with {1}.',
            target,
            change.values.map((value) => JSON.stringify(value)).join(tx('、', ', ')),
          )
        : tx(
            '清除{0}的自定义缺失值，恢复原始取值。',
            'Clear custom missing codes for {0} and restore the original values.',
            target,
          )
    case 'interpolation': {
      const reference = change.reference
        ? tx('，以「{0}」为参考（参考变量不变）', ' using “{0}” as the reference', change.reference)
        : ''
      return change.method
        ? tx(
            '对{0}应用{1}{2}。',
            'Apply {1} to {0}{2}.',
            target,
            fieldText(change.method),
            reference,
          )
        : tx(
            '清除{0}的插值设置，保留缺失值定义。',
            'Clear imputation for {0}. Keep the missing codes.',
            target,
          )
    }
    case 'subVariables': {
      if (!change.subVars)
        return tx(
          '清除{0}的所有子变量，保留源变量。',
          'Remove all derived variables for {0}. Keep the source variables.',
          target,
        )
      const { standard, center, discrete } = change.subVars
      const types = [
        standard && tx('标准化', 'standardization'),
        center && tx('中心化', 'centering'),
        discrete &&
          tx(
            '{0}离散化（{1} 组）',
            '{0} binning ({1} groups)',
            fieldText(discrete.method),
            discrete.groups,
          ),
      ]
      return tx(
        '为{0}生成{1}子变量。{2}',
        'Create derived variables for {0} using {1}.{2}',
        target,
        types.filter(Boolean).join(tx('、', ', ')),
        discrete
          ? tx('已有的离散化设置将被替换。', ' This replaces existing binning settings.')
          : '',
      )
    }
  }
}

export function prepareVariableAction(
  fn: string,
  raw: unknown,
  cols: Variable[],
): { summary: string; expression?: string; run: () => Promise<void> } {
  if (fn === Funcs.APPLY_FILTER) {
    const { filter_expression: expression } = apply_filter.schema.parse(raw)
    if (expression) compileExpression(expression, cols)
    return {
      summary: expression
        ? tx(
            '替换筛选条件，仅保留满足下列表达式的行。',
            'Replace the filter and keep rows matching this expression.',
          )
        : tx('清除筛选条件，恢复全部数据行。', 'Clear the filter and restore all rows.'),
      expression: expression || undefined,
      async run() {
        await useData.getState().setFilterExpression(expression)
      },
    }
  }
  if (fn === Funcs.CREATE_NEW_VAR) {
    const { variable_name: name, calc_expression: expression } = create_new_var.schema.parse(raw)
    if (cols.some((col) => col.name === name))
      throw new Error(tx('变量名 {0} 已存在', 'Variable {0} already exists', name))
    compileExpression(expression, cols)
    return {
      summary: tx(
        '在筛选前的全部行生成新变量「{0}」。生成后不随源变量的变化自动更新。',
        'Create “{0}” for all rows before filtering. Values stay fixed when source data change.',
        name,
      ),
      expression,
      async run() {
        await useData.getState().addNewVar(name, expression)
      },
    }
  }
  const change = parseChange(fn, raw)
  const { columns, all, count } = prepareVariableChange(cols, change)
  return {
    summary: describeChange(change, all, count),
    async run() {
      await useData.getState().updateData(columns)
    },
  }
}
