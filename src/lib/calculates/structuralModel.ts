import { tx } from '../locale'
import type { Edge } from '../statistics/latent/data'
import { uniqueVariables } from './groups'

export interface StructuralOptions {
  factors?: { name: string; items: string[] }[]
  equations: { outcome: string; predictors: string[] }[]
  covariances?: string[][]
  estimator: 'ML' | 'MLR' | 'WLSMV'
  missing: 'listwise' | 'fiml'
  group?: string
  B?: number
  seed?: number
}

type Effect = { kind: string; nodes: string[]; products: number[][] }
export function structuralModel({
  factors = [],
  equations,
  covariances = [],
  group,
}: Pick<StructuralOptions, 'factors' | 'equations' | 'covariances' | 'group'>) {
  if (!equations?.length || equations.some((eq) => !eq?.outcome || !eq.predictors?.length))
    throw new Error(
      tx(
        '请为每条方程指定因变量和至少一个预测变量',
        'Specify an outcome and at least one predictor for each equation.',
      ),
    )
  const latent = factors.map((f) => f?.name?.trim())
  if (factors.some((f) => !f?.name?.trim() || f.items?.length < 2 || !f.items))
    throw new Error(
      tx(
        '请命名每个潜变量，并至少选择两个指标',
        'Name each latent variable and select at least two indicators.',
      ),
    )
  const items = factors.flatMap((f) => f.items)
  uniqueVariables([...items, ...latent])
  const edges = equations.flatMap(({ outcome, predictors }) => {
    uniqueVariables(predictors)
    return predictors.map((from) => ({ from, to: outcome }))
  })
  const outcomes = equations.map((eq) => eq.outcome)
  if (new Set(outcomes).size !== outcomes.length)
    throw new Error(
      tx(
        '同一因变量的所有预测变量请放在一条方程中',
        'Place all predictors for an outcome in one equation.',
      ),
    )
  const nodes = [...new Set(edges.flatMap((edge) => [edge.from, edge.to]))]
  if (latent.some((v) => !nodes.includes(v)))
    throw new Error(
      tx(
        '每个潜变量都需参与结构方程，请检查因子名',
        'Each latent variable must appear in a structural equation. Check the factor names.',
      ),
    )
  if (nodes.some((v) => items.includes(v)))
    throw new Error(
      tx(
        '结构方程中请用对应潜变量替换测量指标',
        'Use the latent variable in place of its indicators in structural equations.',
      ),
    )
  const observed = [...items, ...nodes.filter((v) => !latent.includes(v))]
  const names = [...observed, ...latent]
  uniqueVariables(group ? [...names, group] : names)
  const id = (name: string) => names.indexOf(name) + 1
  const exogenous = nodes.filter((v) => !outcomes.includes(v))
  const covPairs = new Set<string>()
  const pairs = covariances.map((pair): Edge => {
    if (pair?.length !== 2 || pair[0] === pair[1] || pair.some((n) => !names.includes(n)))
      throw new Error(
        tx(
          '残差相关须选择模型中两个不同的变量',
          'Select two distinct model variables for a residual correlation.',
        ),
      )
    if (pair.some((v) => exogenous.includes(v)))
      throw new Error(
        tx(
          '外生变量之间已允许相关，残差相关请选择指标或内生变量',
          'Exogenous variables already covary. Select indicators or endogenous variables for residual correlations.',
        ),
      )
    const key = pair
      .map(id)
      .toSorted((a, b) => a - b)
      .join(',')
    if (covPairs.has(key))
      throw new Error(tx('请勿重复指定同一对残差相关', 'Specify each residual pair once.'))
    covPairs.add(key)
    return [id(pair[0]) - 1, id(pair[1]) - 1]
  })
  const effects: Effect[] = []
  const totals = new Map<string, { nodes: string[]; products: number[][] }>()
  const walk = (path: string[], terms: number[]) => {
    const from = path.at(-1)
    edges.forEach((edge, i) => {
      if (edge.from !== from) return
      if (path.includes(edge.to))
        throw new Error(
          tx(
            '路径中存在循环或自我预测，请指定无环结构',
            'Remove cycles and self-prediction from the path model',
          ),
        )
      const route = [...path, edge.to],
        product = [...terms, i + 1]
      if (product.length >= 2) {
        const key = id(path[0]) + ',' + id(edge.to)
        const total = totals.get(key) ?? { nodes: [path[0], edge.to], products: [] }
        total.products.push(product)
        totals.set(key, total)
        effects.push({
          kind: tx('特定间接', 'Specific indirect'),
          nodes: route,
          products: [product],
        })
        if (effects.length > 250)
          throw new Error(
            tx(
              '间接路径超过 250 条，请简化模型',
              'More than 250 indirect paths. Simplify the model.',
            ),
          )
      }
      walk(route, product)
    })
  }
  nodes.forEach((start) => walk([start], []))
  totals.forEach(({ nodes: ends, products }) => {
    const direct = edges.findIndex(({ from, to }) => from === ends[0] && to === ends[1])
    if (products.length > 1)
      effects.push({ kind: tx('合计间接', 'Total indirect'), nodes: ends, products })
    if (direct >= 0)
      effects.push({
        kind: tx('总效应', 'Total effect'),
        nodes: ends,
        products: [...products, [direct + 1]],
      })
  })
  return {
    observed,
    names,
    edges,
    effects,
    params: {
      sizes: factors.map((f) => f.items.length),
      paths: edges.map((e): Edge => [id(e.to) - 1, id(e.from) - 1]),
      covariances: [
        ...exogenous.flatMap((a, i) =>
          exogenous.slice(i + 1).map((b): Edge => [id(a) - 1, id(b) - 1]),
        ),
        ...pairs,
      ],
      effects: effects.map((e) => e.products.map((term) => term.map((i) => i - 1))),
    },
  }
}
