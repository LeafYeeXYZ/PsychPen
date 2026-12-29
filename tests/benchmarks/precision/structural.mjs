// Keep the same path and effect order in both engines, even when a total
// effect has the same endpoints as a direct path.
export function structural(add, sem, data) {
  function model(name, sample, columns, equations, pathNames, effectNames, factors, groups) {
    const records = columns[0].map((_, i) =>
      Object.fromEntries(columns.map((col, j) => ['x' + j, col[i]])),
    )
    if (groups) records.forEach((row, i) => (row.g = groups[i]))
    const options = { equations, factors, estimator: 'ML', group: groups ? 'g' : undefined }
    const terms = []
    for (const prefix of groups ? ['0.', '1.'] : ['']) {
      for (const path of pathNames) terms.push(prefix + 'path.' + path)
      for (const path of effectNames)
        terms.push(prefix + (path.split('.').length === 2 ? 'total.' : 'indirect.') + path)
    }
    if (groups) for (const path of pathNames) terms.push('difference.path.' + path)
    const fields = terms.flatMap((term) =>
      ['estimate', 'se', 'z', ...(term.startsWith('difference.') ? [] : ['standardized'])].map(
        (key) => term + '.' + key,
      ),
    )
    add(
      name,
      sample,
      [...fields, 'chiSquare', 'df'].join(' '),
      () => {
        const { fit, paths, effects, differences, likelihoodRatio } = sem(records, options)
        if (!Number.isFinite(fit.chiSquare)) throw Error('Invalid ' + name + ' fit')
        const byTerm = new Map()
        for (const row of [...paths, ...effects, ...differences]) {
          const prefix = differences.includes(row) ? 'difference.' : groups ? row.group + '.' : ''
          const label = [row.kind ?? 'path', ...(row.nodes ?? [row.from, row.to])].join('.')
          byTerm.set(prefix + label, row)
        }
        const test = groups ? likelihoodRatio : fit
        return [
          ...terms.flatMap((term) => {
            const row = byTerm.get(term)
            return [
              row.estimate,
              row.se,
              row.z,
              ...(term.startsWith('difference.') ? [] : [row.standardized]),
            ]
          }),
          test.chiSquare,
          test.df,
        ]
      },
      records.length,
    )
  }
  const factors = { A: ['x0', 'x1', 'x2'], B: ['x3', 'x4', 'x5'], C: ['x6', 'x7', 'x8'] }
  model(
    'SEMABC',
    'HS1939',
    data.hs,
    { B: ['A'], C: ['B', 'A'] },
    ['A.B', 'B.C', 'A.C'],
    ['A.B.C', 'A.C'],
    factors,
  )
  model(
    'SEMACB',
    'HS1939',
    data.hs,
    { C: ['A'], B: ['C', 'A'] },
    ['A.C', 'C.B', 'A.B'],
    ['A.C.B', 'A.B'],
    factors,
  )
  const serial = [
    { x1: ['x0'], x2: ['x1'], x3: ['x2', 'x0'] },
    ['x0.x1', 'x1.x2', 'x2.x3', 'x0.x3'],
    ['x0.x1.x2', 'x1.x2.x3', 'x0.x1.x2.x3', 'x0.x3'],
  ]
  model('SEMSerial', 'NeuroCog', data.neuro.slice(2, 6), ...serial)
  model('SEMGrowth', 'VocabGrowth', data.growth, ...serial)
  model(
    'SEMGroups',
    'NeuroCog',
    data.neuro.slice(2, 5),
    { x1: ['x0'], x2: ['x0', 'x1'] },
    ['x0.x1', 'x0.x2', 'x1.x2'],
    ['x0.x1.x2', 'x0.x2'],
    undefined,
    data.neuro[1],
  )
}
