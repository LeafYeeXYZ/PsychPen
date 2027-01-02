import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Use integer observations so all three engines and the high-precision reference
// receive identical inputs. The same labels identify separated
// clusters in two variables and overlapping classes in the other four.
export function multivariate(p, folder) {
  const n = 96
  const indices = Array.from({ length: n }, (_, i) => i)
  const groups = indices.map((i) => String(1 + (i % 3)))
  const folds = p.randomizeRows(groups, { kind: 'equal', groups: 5 }, 2026).values
  const rows = indices.map((i) => {
    const g = i % 3
    const a = (i * 17 + i ** 2 * 7) % 101
    const b = (i * 19 + i ** 2 * 13) % 103
    const c = (i * 23 + i ** 3) % 107
    const d = (i * 29 + i ** 3 * 3) % 109
    return [a + 20 * g, b - 13 * g, a + c, b - c + d, a + 400 * g, b + 300 * g, g + 1, folds[i]]
  })
  const files = {
    'io.R': readFileSync(new URL('io.R', import.meta.url)),
    'sample.csv': Buffer.from(rows.map((row) => row.join(',')).join('\n') + '\n'),
  }
  if (folder)
    for (const [name, data] of Object.entries(files)) writeFileSync(join(folder, name), data)
  const cols = rows[0].map((_, j) => rows.map((row) => row[j]))
  const x = cols.slice(0, 4)
  const cloud = cols.slice(4, 6)
  const test = (fields, fn) => ({ sample: 'Constructed', n, fields: fields.split(' '), fn })
  const groupStats = (fit) => [
    fit.membership.filter((value, i) => value !== Number(groups[i])).length,
    ...fit.counts,
    fit.silhouette,
  ]
  const classify = (method) =>
    test('training validation trainPr1 trainPr2 cvPr1 cvPr2', () => {
      const { training, validation } = p.discriminantAnalysis(x, groups, {
        method,
        seed: 2026,
        folds: 5,
      })
      return [
        training.accuracy,
        validation.accuracy,
        ...training.probabilities[0].slice(0, 2),
        ...validation.probabilities[0].slice(0, 2),
      ]
    })
  const clusterFields = 'errors n1 n2 n3 silhouette '
  const tests = {
    PCA: test('e1 e2 e3 e4 loading score', () => {
      const fit = p.principalComponents(x)
      return [...fit.eigenvalues, fit.loadings[0][0], fit.scores[0][0]]
    }),
    CCA: test('r1 r2 lambda chiSquare p redundancyX redundancyY', () => {
      const fit = p.canonicalCorrelation(x.slice(0, 2), x.slice(2))
      const { lambda, chiSquare, p: probability } = fit.tests[0]
      return [
        ...fit.correlations,
        lambda,
        chiSquare,
        probability,
        fit.x.redundancy[0],
        fit.y.redundancy[0],
      ]
    }),
    KMeansMulti: test(clusterFields + 'withinSS', () => {
      const fit = p.kMeans(cloud, { clusters: 3, seed: 2026, starts: 10 })
      return [...groupStats(fit), fit.totalWithinSS]
    }),
    Hierarchical: test(clusterFields + 'height', () => {
      const fit = p.hierarchicalClustering(cloud, { clusters: 3 })
      return [...groupStats(fit), fit.merges.at(-1).height]
    }),
    LDA: classify('lda'),
    QDA: classify('qda'),
  }
  return { tests, files }
}
