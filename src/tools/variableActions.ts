import { useData } from '../hooks/useData'
import { dummyValues, prepareDummy } from '../lib/calculates/dummy'
import { compileExpression } from '../lib/calculates/expression'
import { prepareVariableChange, type VariableChange } from '../lib/calculates/variableActions'
import { getLanguage, tx } from '../lib/locale'
import { batchScorer, captureRule, describeRule, validateScoreNames } from '../lib/study/score'
import { dateSeed } from '../lib/utils'
import type { Variable } from '../types'
import { Funcs } from './enum'
import { clear_sub_var, create_sub_var } from './funcs/variable/create_sub_var'
import { dummy_code } from './funcs/variable/dummy'
import { apply_filter, create_new_var } from './funcs/variable/expressions'
import { clear_interpolate, define_interpolate } from './funcs/variable/interpolate'
import { clear_missing_value, define_missing_value } from './funcs/variable/missing_value'
import { randomize } from './funcs/variable/randomize'
import { scoreScales } from './funcs/variable/scales'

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

export async function prepareRandomAction(raw: unknown, signal: AbortSignal) {
  const { seed = dateSeed(), ...settings } = randomize.schema.parse(raw)
  const { previewRandom, randomSummary } = await import('../lib/study/randomPreview')
  const preview = await previewRandom({ ...settings, seed }, signal)
  return { summary: randomSummary(preview), run: () => useData.getState().applyRandom(preview) }
}

export function prepareVariableAction(
  fn: string,
  raw: unknown,
  cols: Variable[],
): { summary: string; expression?: string; run: () => Promise<void> } {
  if (fn === Funcs.SCORE_SCALES) {
    const { scales, replace = false } = scoreScales.schema.parse(raw)
    const saved = useData.getState().study?.recipe.steps
    const rules = scales.map((rule) => {
      const old = saved?.findLast((step) => step.kind === 'score' && step.rule.name === rule.name)
      const english = old?.kind === 'score' ? old.rule.english : getLanguage() === 'en' || undefined
      if (
        replace &&
        old?.kind === 'score' &&
        old.rule.itemMissing &&
        old.rule.duration === rule.duration &&
        old.rule.items.length === rule.items.length &&
        old.rule.items.every((item) => rule.items.includes(item))
      )
        return { ...rule, english, itemMissing: old.rule.itemMissing }
      return captureRule({ ...rule, english }, cols)
    })
    validateScoreNames(cols, rules, replace)
    batchScorer(cols, rules)
    return {
      summary: [
        replace
          ? tx(
              '替换同名量表并重算后续处理。',
              'Replace matching scales and rerun subsequent steps.',
            )
          : tx(
              '保留原题，生成得分、同向题目和核查列。',
              'Keep original items and add scores, keyed items and checks.',
            ),
        ...rules.map((rule) => describeRule(rule, true)),
      ].join('\n'),
      async run() {
        await useData.getState().applyScale(rules, replace)
      },
    }
  }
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
  if (fn === Funcs.DUMMY_CODE) {
    const { variable, reference, prefix, clear } = dummy_code.schema.parse(raw)
    const source = cols.find((c) => c.name === variable && !c.derived)
    if (!source) throw new Error(tx('请选择已有的源变量', 'Select an existing source variable.'))
    if (clear && (prefix !== undefined || reference !== undefined))
      throw new Error(
        tx(
          '清除虚拟编码时请移除前缀和参照组设置',
          'Remove the prefix and reference when clearing dummy coding.',
        ),
      )
    const coding = clear ? undefined : dummyValues(useData.getState().data ?? [], source, reference)
    const { summary, columns } = prepareDummy(cols, source, coding, prefix)
    return { summary, run: () => useData.getState().updateData(columns) }
  }
  const change = parseChange(fn, raw)
  const { columns, summary } = prepareVariableChange(cols, change)
  return {
    summary,
    async run() {
      await useData.getState().updateData(columns)
    },
  }
}
