import { tx } from '../../locale.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { latentColumns } from './columns.ts'
import type { CfaInput, SemInput, Estimator } from './data.ts'
import { structuralModel, type StructuralOptions } from './structural.ts'

export const invarianceLevels = ['configural', 'metric', 'scalar', 'strict'] as const
export type CfaPreparationOptions = {
  factors: { name: string; items: string[] }[]
  estimator: Estimator
  missing: 'listwise' | 'fiml'
  compare?: boolean
  meanStructure?: boolean
  group?: string
  invariance?: (typeof invarianceLevels)[number]
}

export function prepareCfa(
  rows: readonly Observation[],
  {
    factors,
    estimator,
    missing,
    compare = false,
    meanStructure,
    group,
    invariance = 'strict',
  }: CfaPreparationOptions,
) {
  const ordinal = estimator === 'WLSMV'
  if (ordinal && missing === 'fiml')
    throw new Error(
      tx('WLSMV 仅支持整行删除，请更改缺失处理方式', 'Use listwise deletion with WLSMV.'),
    )
  const minimum = factors.length === 1 ? 3 : 2
  if (
    !factors.length ||
    factors.some((f) => !f?.name?.trim() || !f.items || f.items.length < minimum)
  )
    throw new Error(
      tx(
        '请填写因子名称，并为每个因子分配至少 {0} 道题',
        'Name each factor and assign at least {0} items to it.',
        minimum,
      ),
    )
  const labels = factors.map((f) => f.name.trim())
  if (new Set(labels).size !== labels.length)
    throw new Error(tx('因子名称有重复', 'Give each factor a unique name.'))
  const items = factors.flatMap((f) => f.items)
  uniqueVariables(group ? [...items, group] : items)
  const {
    groups,
    labels: groupLabels,
    levels,
  } = latentColumns(rows, items, group, missing === 'fiml', ordinal ? items.length : 0, true)
  const orderedGroups = Boolean(ordinal && group)
  const binary = orderedGroups && levels.includes(2)
  const last = group ? invarianceLevels.indexOf(invariance) : 0
  if (binary && last === 1)
    throw new Error(
      tx(
        '含二分类题时需联合约束阈值、载荷和截距，请选强等价或严格等价',
        'With binary items, constrain thresholds, loadings and intercepts jointly. Choose scalar or strict invariance.',
      ),
    )
  // Three categories give just enough thresholds to identify location and scale,
  // leaving no degrees of freedom for a separate threshold test.
  const steps = orderedGroups
    ? [
        ...(!binary && last >= 1 && levels.some((n) => n > 3) ? [1] : []),
        ...(!binary && last >= 1 ? [2] : []),
        ...(last >= 2 ? [3] : []),
        ...(last >= 3 ? [4] : []),
      ]
    : Array.from({ length: last }, (_, i) => i + 1)
  const input: CfaInput = {
    kind: 'cfa',
    groups,
    estimator,
    fiml: missing === 'fiml',
    compare,
    meanStructure,
    sizes: factors.map((f) => f.items.length),
    steps,
  }
  return { input, labels, items, ordinal, groupLabels, levels, orderedGroups, binary, last }
}
export function prepareSem(rows: readonly Observation[], options: StructuralOptions) {
  const { estimator, missing, group, B = 0, seed = 2026 } = options
  const { observed, names, edges, effects, params } = structuralModel(options)
  const ordinal = estimator === 'WLSMV',
    latent = names.length > observed.length
  if (ordinal && (!latent || group || missing !== 'listwise'))
    throw new Error(
      tx(
        'WLSMV 需要有序测量指标，只支持单组整行删除。多组请选 ML 或 MLR',
        'WLSMV requires ordinal indicators, one group and listwise deletion. For multiple groups, choose ML or MLR.',
      ),
    )
  if (!Number.isInteger(B) || B < 0 || B > 10000 || (B > 0 && B < 100))
    throw new Error(
      tx(
        'Bootstrap 次数请填 0 或 100 至 10000 的整数',
        'Use 0 or a whole number from 100 to 10,000 for bootstrap samples.',
      ),
    )
  if (B && estimator !== 'ML')
    throw new Error(
      tx(
        '重抽样请使用 ML 估计，其他估计方法请将次数设为 0',
        'Choose ML for bootstrapping or set the sample count to 0.',
      ),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const nItems = params.sizes.reduce((a, b) => a + b, 0)
  const { groups, labels: groupLabels } = latentColumns(
    rows,
    observed,
    group,
    missing === 'fiml',
    ordinal ? nItems : 0,
    false,
  )
  if ((names.length ** 2 + effects.length) * groups.length * B > 30_000_000)
    throw new Error(
      tx(
        '重抽样模型过大，请减少抽样次数、变量或组别',
        'Reduce the number of bootstrap samples, variables or groups.',
      ),
    )
  const input: SemInput = {
    kind: 'sem',
    groups,
    estimator,
    fiml: missing === 'fiml',
    ...params,
    B,
    seed,
  }
  return { input, names, edges, effects, ordinal, latent, groupLabels }
}
