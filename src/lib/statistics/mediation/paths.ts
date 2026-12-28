import { tx } from '../../locale.ts'
/** 边和编号均按列顺序。链式中介列举保持给定先后顺序的每条非空子路径。 */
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
