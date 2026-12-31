import { tx } from '../../locale.ts'
import type { Data, Edge, SemInput } from './data.ts'
import type { structuralModel, StructuralOptions } from './structural.ts'

type Paths = ReturnType<typeof structuralModel>

export function pathOptions(
  { equalPaths = [], indirectContrasts = [] }: StructuralOptions,
  edges: Paths['edges'],
  effects: Paths['effects'],
  labels: string[],
) {
  if (!Array.isArray(equalPaths) || !Array.isArray(indirectContrasts))
    throw new RangeError(
      tx(
        '路径约束和间接效应对比须为数组',
        'Use arrays for path constraints and indirect contrasts.',
      ),
    )
  if (!equalPaths.length && !indirectContrasts.length) return {}
  const group = (name: string) => {
    const index = labels.indexOf(name)
    if (index < 0) throw new RangeError(tx('找不到组别 {0}', 'Unknown group {0}.', name))
    return index
  }
  const used = new Set<number>()
  const blocks = equalPaths.map((block) => {
    const members: Edge[] = []
    if (!Array.isArray(block))
      throw new RangeError(tx('路径区块须为数组', 'Supply an array for each path block.'))
    for (const tuple of block) {
      const path = edges.findIndex(({ from, to }) => from === tuple?.[0] && to === tuple?.[1])
      if (!Array.isArray(tuple) || tuple.length < 2 || tuple.length > 3 || path < 0)
        throw new RangeError(
          tx(
            '请按预测变量、因变量和可选组别指定现有路径',
            'Specify an existing path by predictor, outcome and optional group.',
          ),
        )
      const groups = tuple[2] === undefined ? labels.keys() : [group(tuple[2])]
      for (const g of groups) {
        const key = g * edges.length + path
        if (used.has(key))
          throw new RangeError(
            tx('请勿重复约束同一组的同一路径', 'Constrain each path in a given group only once.'),
          )
        used.add(key)
        members.push([g, path])
      }
    }
    if (members.length < 2)
      throw new RangeError(
        tx('每个区块至少需要两个路径系数', 'Each block needs at least two coefficients.'),
      )
    return members
  })
  const contrasts: [Edge, Edge][] = []
  const route = (names: readonly string[]) =>
    effects.findIndex(
      ({ kind, nodes }) =>
        kind === 'indirect' &&
        Array.isArray(names) &&
        nodes.length === names.length &&
        nodes.every((v, i) => v === names[i]),
    )
  const specified = new Set<string>()
  for (const contrast of indirectContrasts) {
    const a = route(contrast?.first),
      b = route(contrast?.second)
    if (
      a < 0 ||
      b < 0 ||
      contrast.first[0] !== contrast.second[0] ||
      contrast.first.at(-1) !== contrast.second.at(-1) ||
      (contrast.firstGroup === undefined) !== (contrast.secondGroup === undefined)
    )
      throw new RangeError(
        tx(
          '请指定起终点相同的两条间接路径，并同时填写或省略两个组别',
          'Choose indirect paths with the same endpoints and supply both group labels or neither.',
        ),
      )
    const pairs: Edge[] =
      contrast.firstGroup === undefined
        ? labels.map((_, g): Edge => [g, g])
        : [[group(contrast.firstGroup), group(contrast.secondGroup)]]
    for (const [g, h] of pairs) {
      const key = [g, a, h, b].join('/')
      if ((g === h && a === b) || specified.has(key))
        throw new RangeError(
          tx(
            '请使用不同的效应且不要重复对比',
            'Use distinct effects and avoid duplicate contrasts.',
          ),
        )
      specified.add(key)
      contrasts.push([
        [g, a],
        [h, b],
      ])
    }
  }
  return {
    ...(blocks.length && { equalPaths: blocks }),
    ...(contrasts.length && { indirectContrasts: contrasts }),
  }
}

function checkIndices({
  groups,
  paths,
  effects,
  equalPaths = [],
  indirectContrasts = [],
}: SemInput) {
  const valid = (pair: Edge, count: number) =>
    Array.isArray(pair) &&
    pair.length === 2 &&
    pair.every(Number.isInteger) &&
    pair[0] >= 0 &&
    pair[0] < groups.length &&
    pair[1] >= 0 &&
    pair[1] < count
  const used = new Set<number>()
  function newPath(pair: Edge) {
    if (!valid(pair, paths.length)) return false
    const key = pair[0] * paths.length + pair[1]
    if (used.has(key)) return false
    used.add(key)
    return true
  }
  if (
    !Array.isArray(equalPaths) ||
    equalPaths.some((block) => !Array.isArray(block) || block.length < 2 || !block.every(newPath))
  )
    throw new RangeError(
      tx(
        '请核对路径约束中的组别与路径索引',
        'Check group and path indices for equal coefficients.',
      ),
    )
  function route(pair: Edge) {
    if (!valid(pair, effects.length)) return
    const terms = effects[pair[1]]
    if (terms.length !== 1 || terms[0].length < 2) return
    return terms[0]
  }
  if (
    !Array.isArray(indirectContrasts) ||
    indirectContrasts.some((pair) => {
      if (!Array.isArray(pair) || pair.length !== 2) return true
      const [a, b] = pair
      const first = route(a),
        second = route(b)
      return (
        !first ||
        !second ||
        (a[0] === b[0] && a[1] === b[1]) ||
        paths[first[0]][1] !== paths[second[0]][1] ||
        paths[first[first.length - 1]][0] !== paths[second[second.length - 1]][0]
      )
    })
  )
    throw new RangeError(
      tx(
        '请核对间接效应对比中的组别与效应索引',
        'Check group and effect indices for indirect contrasts.',
      ),
    )
}

// Sharing a path ID requires equal conversion factors back to raw units. Use a common
// scale for linked predictors, and likewise for outcomes. A factor follows its marker.
export function alignPathScales(input: SemInput, { p, data, scale, ordinal }: Data) {
  if (input.equalPaths === undefined && input.indirectContrasts === undefined) return
  checkIndices(input)
  if (!input.equalPaths?.length) return
  const parent = scale.map((_, i) => i)
  let marker = 0
  for (const [i, size] of input.sizes.entries()) {
    parent[p + i] = marker
    marker += size
  }
  function root(i: number): number {
    while (parent[i] !== i) i = parent[i]
    return i
  }
  for (const block of input.equalPaths) {
    const first = input.paths[block[0][1]]
    for (const [, k] of block)
      for (const side of [0, 1]) {
        const a = root(first[side]),
          b = root(input.paths[k][side])
        parent[Math.max(a, b)] = Math.min(a, b)
      }
  }
  for (let i = ordinal; i < scale.length; i++) {
    const target = scale[root(i)]
    if (target === scale[i]) continue
    if (i < p)
      for (const group of data) {
        const column = group[i]
        for (let j = 0; j < column.length; j++) column[j] *= scale[i] / target
      }
    scale[i] = target
  }
}
