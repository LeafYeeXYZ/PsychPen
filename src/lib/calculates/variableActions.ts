import {
  ALL_VARS_IDENTIFIER,
  ALLOWED_DISCRETE_METHODS,
  ALLOWED_INTERPOLATION_METHODS,
  type Variable,
} from '../../types'
import { getLanguage, tx } from '../locale'
import { fieldText } from '../study/labels'
import { derivedNames } from './derivedNames'

export type VariableChange =
  | { kind: 'missing'; names: string[]; values?: string[] }
  | {
      kind: 'interpolation'
      names: string[]
      method?: ALLOWED_INTERPOLATION_METHODS
      reference?: string
    }
  | { kind: 'subVariables'; names: string[]; subVars?: Variable['subVars'] }

type Selection = VariableChange['kind'] | 'reference'

export function needsReference(method?: ALLOWED_INTERPOLATION_METHODS) {
  return (
    method === ALLOWED_INTERPOLATION_METHODS.NEAREST ||
    method === ALLOWED_INTERPOLATION_METHODS.LAGRANGE
  )
}

function editable(col: Variable, kind: Selection) {
  return !col.derived && (kind === 'missing' || col.type === '等距或等比数据')
}

function allowsAll(cols: Variable[], kind: Selection) {
  // A real column matching the all-columns token must never trigger a table-wide change.
  return (
    (kind === 'missing' || kind === 'interpolation') &&
    !cols.some((col) => col.name === ALL_VARS_IDENTIFIER)
  )
}

export function variableOptions(cols: Variable[], kind: Selection, tr = tx) {
  const options = cols
    .filter((col) => editable(col, kind))
    .map(({ name }) => ({ label: name, value: name }))
  if (options.length && allowsAll(cols, kind)) {
    options.unshift({
      label:
        kind === 'missing'
          ? tr('全部变量 (共{0}个)', 'All variables ({0})', options.length)
          : tr('全部数值变量 (参考变量除外)', 'All numeric variables except the reference'),
      value: ALL_VARS_IDENTIFIER,
    })
  }
  return options
}

export function targetOptions(
  cols: Variable[],
  kind: VariableChange['kind'],
  names: string[],
  reference?: string,
) {
  const options = variableOptions(cols, kind)
  const all = allowsAll(cols, kind)
  const every = all && names.includes(ALL_VARS_IDENTIFIER)
  return options.map((option) => ({
    ...option,
    disabled:
      option.value === reference ||
      (all && names.length > 0 && (option.value === ALL_VARS_IDENTIFIER) !== every),
  }))
}

function validateSubVariables(
  col: Variable,
  subVars: NonNullable<Variable['subVars']>,
  byName: Map<string, Variable>,
) {
  const { standard, center, discrete } = subVars
  if (!standard && !center && !discrete)
    throw new Error(tx('请至少选择一种子变量', 'Select at least one transformation'))
  if (standard && (col.std === 0 || (col.valid !== undefined && col.valid < 2)))
    throw new Error(
      tx(
        '变量 {0} 至少需要两个有效值且标准差须大于零',
        '{0} needs at least two valid values and a positive standard deviation',
        col.name,
      ),
    )
  if (discrete) {
    const { groups, method } = discrete
    if (!Number.isInteger(groups) || groups < 2 || (col.valid !== undefined && groups > col.valid))
      throw new Error(
        tx(
          '分组数须为 2 与有效样本数之间的整数',
          'Enter an integer between 2 and the number of valid cases',
        ),
      )
    if (
      method === ALLOWED_DISCRETE_METHODS.CLUSTER &&
      col.unique !== undefined &&
      groups > col.unique
    )
      throw new Error(
        tx(
          '聚类分组数上限为不同取值的数量',
          'The number of clusters must not exceed the number of distinct values',
        ),
      )
  }
  for (const name of Object.values(derivedNames(col.name, subVars))) {
    if (!name) continue
    const existing = byName.get(name)
    if (existing && !existing.derived)
      throw new Error(
        tx('子变量与已有变量重名：{0}', 'A column named {0} already exists', existing.name),
      )
  }
}

/**
 * Validate and prepare a variable change without mutating the input columns.
 * 校验并准备变量变更，保留输入列不变。
 */
export function prepareVariableChange(cols: Variable[], change: VariableChange) {
  const { kind, names } = change
  const targets = new Set(names)
  if (!targets.size) throw new Error(tx('请选择变量', 'Select variables'))
  if (targets.size !== names.length) throw new Error(tx('变量名有重复', 'Duplicate variable names'))
  const byName = new Map(cols.map((col) => [col.name, col]))
  const reference = kind === 'interpolation' ? change.reference : undefined
  if (kind === 'interpolation') {
    if (needsReference(change.method)) {
      if (!reference) throw new Error(tx('请选择插值参考变量', 'Choose an imputation reference'))
      const ref = byName.get(reference)
      if (!ref || !editable(ref, 'reference'))
        throw new Error(
          tx(
            '插值参考变量须为已有数值型源变量',
            'Select an existing numeric source column as the reference',
          ),
        )
    } else if (reference)
      throw new Error(
        tx('所选插值方法无需参考变量', 'Remove the reference variable for this imputation method'),
      )
  }
  if (kind === 'missing' && change.values?.some((value) => !value.trim()))
    throw new Error(tx('请输入非空白的缺失编码', 'Enter a nonblank missing code'))

  const all = targets.has(ALL_VARS_IDENTIFIER) && allowsAll(cols, kind)
  if (all) {
    if (targets.size !== 1)
      throw new Error(
        tx('选择全部变量后，请取消单列选择', 'Choose either all variables or individual columns'),
      )
    targets.clear()
    for (const col of cols) {
      if (editable(col, kind) && col.name !== reference) targets.add(col.name)
    }
    if (!targets.size) throw new Error(tx('没有可处理的源变量', 'No source columns available'))
  } else {
    for (const name of targets) {
      const col = byName.get(name)
      if (!col) throw new Error(tx('变量 {0} 不存在', 'Variable {0} does not exist', name))
      if (col.derived)
        throw new Error(
          tx('{0} 是子变量，请选择对应的源变量', '{0} is derived. Select its source column', name),
        )
      if (!editable(col, kind))
        throw new Error(
          tx('请将 {0} 换为数值变量', 'Choose a numeric variable instead of {0}', name),
        )
      if (name === reference)
        throw new Error(
          tx(
            '请选择另一列作为插值参考变量',
            'Select a different column as the imputation reference',
          ),
        )
    }
  }

  const columns = cols.map((col) => {
    if (!targets.has(col.name)) return col
    switch (change.kind) {
      case 'missing':
        return {
          ...col,
          missingRange: undefined,
          missingValues: change.values?.length ? change.values : undefined,
        }
      case 'interpolation':
        return { ...col, missingMethod: change.method, missingRefer: reference }
      case 'subVariables': {
        if (!change.subVars) return { ...col, subVars: undefined }
        const english = [...(col.subVars?.english ?? [])]
        if (getLanguage() === 'en') {
          for (const key of ['standard', 'center', 'discrete'] as const) {
            if (change.subVars[key] && !col.subVars?.[key] && !english.includes(key))
              english.push(key)
          }
        }
        validateSubVariables(col, { ...change.subVars, english }, byName)
        const { standard, center, discrete } = change.subVars
        return {
          ...col,
          subVars: {
            ...(english.length ? { english } : {}),
            standard: standard || col.subVars?.standard,
            center: center || col.subVars?.center,
            discrete: discrete ?? col.subVars?.discrete,
          },
        }
      }
    }
  })
  return { columns, all, count: targets.size, summary: describeChange(change, all, targets.size) }
}

function describeChange(change: VariableChange, all: boolean, count: number) {
  const target = all
    ? change.kind === 'missing'
      ? tx('全部 {0} 个源变量', 'all {0} source variables', count)
      : tx('全部 {0} 个可插值的数值型源变量', 'all {0} eligible numeric source variables', count)
    : change.names.map((name) => tx('「{0}」', '“{0}”', name)).join(tx('、', ', '))
  switch (change.kind) {
    case 'missing':
      return change.values?.length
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
          '清除{0}的标准化、中心化和离散化设置，保留源变量。',
          'Remove standardization, centering and binning for {0}. Keep the source variables.',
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
