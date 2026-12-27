import {
  ALL_VARS_IDENTIFIER,
  ALLOWED_DISCRETE_METHODS,
  ALLOWED_INTERPOLATION_METHODS,
  type Variable,
} from '../../types'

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
  // 若导入数据已有同名列，始终按真实列名解释，避免误改整张表。
  return (
    (kind === 'missing' || kind === 'interpolation') &&
    !cols.some((col) => col.name === ALL_VARS_IDENTIFIER)
  )
}

export function variableOptions(cols: Variable[], kind: Selection) {
  const options = cols
    .filter((col) => editable(col, kind))
    .map(({ name }) => ({ label: name, value: name }))
  if (options.length && allowsAll(cols, kind)) {
    options.unshift({
      label:
        kind === 'missing' ? `全部变量 (共${options.length}个)` : '全部数值变量 (参考变量除外)',
      value: ALL_VARS_IDENTIFIER,
    })
  }
  return options
}

function validateSubVariables(
  col: Variable,
  subVars: NonNullable<Variable['subVars']>,
  byName: Map<string, Variable>,
) {
  const { standard, center, discrete } = subVars
  if (!standard && !center && !discrete) throw new Error('请至少选择一种子变量')
  if (standard && (col.std === 0 || (col.valid !== undefined && col.valid < 2)))
    throw new Error(`变量 ${col.name} 至少需要两个有效值且标准差须大于零`)
  if (discrete) {
    const { groups, method } = discrete
    if (!Number.isInteger(groups) || groups < 2 || (col.valid !== undefined && groups > col.valid))
      throw new Error('分组数须为 2 与有效样本数之间的整数')
    if (
      method === ALLOWED_DISCRETE_METHODS.CLUSTER &&
      col.unique !== undefined &&
      groups > col.unique
    )
      throw new Error('聚类分组数不能超过不同取值的数量')
  }
  for (const suffix of [
    standard && '标准化',
    center && '中心化',
    discrete && discrete.method + '离散',
  ]) {
    if (!suffix) continue
    const existing = byName.get(col.name + '_' + suffix)
    if (existing && !existing.derived) throw new Error('子变量与已有变量重名：' + existing.name)
  }
}

/** 手动表单和 AI 确认卡共用同一套选择范围、校验与修改逻辑。不修改输入快照。 */
export function prepareVariableChange(cols: Variable[], change: VariableChange) {
  const { kind, names } = change
  const targets = new Set(names)
  if (!targets.size) throw new Error('请选择变量')
  if (targets.size !== names.length) throw new Error('变量名不能重复')
  const byName = new Map(cols.map((col) => [col.name, col]))
  const reference = kind === 'interpolation' ? change.reference : undefined
  if (kind === 'interpolation') {
    if (needsReference(change.method)) {
      if (!reference) throw new Error('请选择插值参考变量')
      const ref = byName.get(reference)
      if (!ref || !editable(ref, 'reference')) throw new Error('插值参考变量须为已有数值型源变量')
    } else if (reference) throw new Error('所选插值方法无需参考变量')
  }
  if (kind === 'missing' && change.values?.some((value) => !value.trim()))
    throw new Error('不能将空白字符设为缺失值')

  const all = targets.has(ALL_VARS_IDENTIFIER) && allowsAll(cols, kind)
  if (all) {
    if (targets.size !== 1) throw new Error('全部变量不能与其他变量同时选择')
    targets.clear()
    for (const col of cols) {
      if (editable(col, kind) && col.name !== reference) targets.add(col.name)
    }
    if (!targets.size) throw new Error('没有可处理的源变量')
  } else {
    for (const name of targets) {
      const col = byName.get(name)
      if (!col) throw new Error(`变量 ${name} 不存在`)
      if (col.derived) throw new Error(`${name} 是子变量，请选择对应的源变量`)
      if (!editable(col, kind)) throw new Error(`变量 ${name} 不是数值变量`)
      if (name === reference) throw new Error('插值参考变量不能与待插值变量相同')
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
        validateSubVariables(col, change.subVars, byName)
        const { standard, center, discrete } = change.subVars
        return {
          ...col,
          subVars: {
            standard: standard || col.subVars?.standard,
            center: center || col.subVars?.center,
            discrete: discrete ?? col.subVars?.discrete,
          },
        }
      }
    }
  })
  return { columns, all, count: targets.size }
}
