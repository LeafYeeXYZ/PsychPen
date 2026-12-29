import { tx } from '../../locale.ts'
/**
 * Index edges and indirect paths in column order (X, mediators, Y, controls).
 * Serial models include every nonempty subsequence of mediators in the supplied order.
 * 按列顺序（X、中介变量、Y、控制变量）为边和间接路径编号。
 * 链式模型包含按给定顺序选取一个或多个中介变量构成的所有路径。
 */
export function mediationPaths(nM: number, nControls: number, serial: boolean) {
  const edges: [number, number][] = []
  const paths: number[][] = []
  const y = nM + 1
  for (let i = 1; i <= y; i++) {
    edges.push([0, i])
    if (i === y || serial) for (let j = 1; j < i; j++) edges.push([j, i])
    for (let c = 1; c <= nControls; c++) edges.push([y + c, i])
    if (i < y) {
      if (serial) paths.push(...paths.map((path) => [...path, i]))
      paths.push([i])
    }
  }
  const routes = paths.toSorted((a, b) => a.length - b.length).map((path) => [0, ...path, y])
  const indices = new Map(edges.map(([a, b], i) => [a * (y + 1) + b, i]))
  const pathIndex = routes.map((path) =>
    path.slice(1).map((to, i) => {
      const index = indices.get(path[i] * (y + 1) + to)
      if (index === undefined)
        throw new Error(tx('缺少中介路径', 'Specify at least one mediation path'))
      return index
    }),
  )
  return { edges, routes, pathIndex }
}
