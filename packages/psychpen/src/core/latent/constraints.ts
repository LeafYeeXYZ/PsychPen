import { tx } from '../../locale.ts'
import { identity, zeros } from '../matrix.ts'
import { evaluate, expressionTokens, validLabel, type Value } from './expressions.ts'
import { sequence, topology, type Model } from './model.ts'

// Eliminate each target exactly. Shared labels already have one ID, including when used
// by several equations. Expansion follows dependency order, independent of JSON key order.
export function constraints(
  rules: Readonly<Record<string, string>> | undefined,
  model: Model,
  starts: Map<number, number>,
) {
  if (!rules || !Object.keys(rules).length) return
  const byName = new Map<string, number>()
  for (const { label, id } of model.groups[0].parameters)
    if (label && id >= 0) byName.set(label, id)
  const resolve = (label: string) => {
    const id = byName.get(label)
    if (id === undefined) throw new RangeError(tx('未知参数 {0}', 'Unknown parameter {0}.', label))
    return id
  }
  const targets = Object.entries(rules).map(([label, expression]) => {
    const id = resolve(label)
    if (starts.has(id))
      throw new RangeError(
        tx('受约束参数 {0} 不能指定初值', 'Omit the start for constrained parameter {0}.', label),
      )
    return { label, expression, id }
  })
  const dependent = new Set(targets.map((t) => t.id))
  const free = sequence(model.k).filter((id) => !dependent.has(id))
  const initial = free.map((id) => model.initial[id])
  const used = new Set<number>()
  const index = new Map(targets.map(({ id }, i) => [id, i]))
  const parents = targets.map(({ expression }) =>
    expressionTokens(expression)
      .filter(validLabel)
      .map((name) => {
        const id = resolve(name)
        used.add(id)
        return index.get(id) ?? -1
      })
      .filter((i) => i >= 0),
  )
  let order: number[]
  try {
    order = topology(parents)
  } catch {
    throw new RangeError(tx('拟合约束不能循环依赖', 'Fitting constraints cannot be circular.'))
  }
  if (!free.length)
    throw new RangeError(
      tx(
        '至少保留一个独立参数，常数请用 fixed 指定',
        'Keep one independent parameter. Use fixed for constants.',
      ),
    )
  const basis = identity(free.length)
  const source = [...byName].filter(([, id]) => !dependent.has(id) && used.has(id))
  function expand(values: number[], column?: number) {
    const x: number[] = [],
      jacobian: number[][] = [],
      labels = new Map<string, Value>()
    for (const [i, id] of free.entries()) {
      x[id] = values[i]
      jacobian[id] = basis[i]
    }
    for (const [name, id] of source) labels.set(name, { value: x[id], gradient: jacobian[id] })
    for (const i of order) {
      const { label, expression, id } = targets[i]
      const term = evaluate(expression, labels, free.length, column)
      x[id] = term.value
      jacobian[id] = term.gradient
      labels.set(label, term)
    }
    return { x, jacobian, labels }
  }
  function project(gradient: number[], jacobian: number[][]) {
    const reduced = free.map((id) => gradient[id])
    for (const { id } of targets) {
      for (let i = 0; i < free.length; i++) reduced[i] += gradient[id] * jacobian[id][i]
    }
    return reduced
  }
  function curvature(values: number[], gradient: number[]) {
    const h = zeros(free.length)
    for (let j = 0; j < free.length; j++) {
      if (!used.has(free[j])) continue
      const { labels } = expand(values, j)
      for (const { label, id } of targets) {
        const direction = labels.get(label)?.curvature
        if (direction) for (let i = 0; i <= j; i++) h[j][i] = h[i][j] += gradient[id] * direction[i]
      }
    }
    return h
  }
  return { initial, expand, project, curvature, targets }
}
export type Mapping = NonNullable<ReturnType<typeof constraints>>
