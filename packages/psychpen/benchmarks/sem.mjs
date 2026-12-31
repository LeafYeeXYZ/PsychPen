import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { boundFor, error } from './precision.mjs'

// Refit the same five public models through the general parameter interface.
// Keep repeated results and the extra diagnostic checks out of the timed totals.
export function checkSem({ fitSem, compareSem }, data) {
  const rows = data.hs[0].map((_, i) =>
    Object.fromEntries(data.hs.map((col, j) => ['x' + (j + 1), col[i]])),
  )
  const factors = { A: ['x1', 'x2', 'x3'], B: ['x4', 'x5', 'x6'], C: ['x7', 'x8', 'x9'] }
  const references = new Map()
  for (const file of ['package-precision', 'sem-diagnostics']) {
    const [header, ...lines] = readFileSync(
      import.meta.dirname + '/results/' + file + '.csv',
      'utf8',
    )
      .trim()
      .split(/\r?\n/)
    const column = header.split(',').indexOf('reference')
    for (const line of lines) {
      const cells = line.split(',')
      const key = file === 'sem-diagnostics' ? 'CFAml.' + cells[0] : cells[0] + '.' + cells[1]
      if (file === 'sem-diagnostics') {
        const [estimate, r, gap] = cells.slice(1, 4).map(Number)
        assert.equal(Math.abs(estimate - r), gap, key)
        assert(
          error(estimate, cells[column]) <= boundFor('CFAml', cells[0], cells[column], rows.length),
          key,
        )
      }
      references.set(key, cells[column])
    }
  }
  let count = 0
  function check(result) {
    const { name, fit, n, diagnostics } = result
    assert(result.converged && diagnostics.proper && diagnostics.identified, name)
    assert.equal(n, name === 'WLSMV' ? data.items[0].length : rows.length, name)
    function verify(field, value) {
      const key = name + '.' + field
      const ref = references.get(key)
      const message = key + ': ' + value + ' vs ' + ref
      assert(Number.isFinite(value) && references.delete(key), message)
      const bound = boundFor(name, field, ref, n)
      assert(error(value, ref) <= bound, message)
      if (field === 'p' && +ref < 1e-8)
        assert(Math.abs(Math.log(value) / Math.log(+ref) - 1) <= bound, message)
      count++
    }
    verify('chiSquare', fit.chi)
    verify('df', fit.df)
    return verify
  }

  for (const [name, estimator] of [
    ['CFAml', 'ML'],
    ['CFA', 'MLR'],
    ['WLSMV', 'WLSMV'],
  ]) {
    const result =
      estimator === 'WLSMV'
        ? fitSem(data.allItems, { name, estimator, factors: { N: Object.keys(data.allItems[0]) } })
        : fitSem(rows, {
            name,
            estimator,
            factors: { visual: factors.A, textual: factors.B, speed: factors.C },
          })
    const verify = check(result)
    verify('p', result.fit.p)
    for (const field of [
      'cfi',
      'tli',
      'rmsea',
      'srmr',
      ...(estimator === 'WLSMV' ? [] : ['aic', 'bic']),
    ])
      verify(field.toUpperCase(), result.fit[field])
    for (const term of result.parameters) {
      if (term.op !== '=~' || term.fixed) continue
      verify(term.rhs, term.estimate)
      verify(term.rhs + 'SE', term.se)
    }
    if (name === 'CFAml') {
      const { diagnostics, variables } = result
      for (const key of ['visual=~x9', 'x7~~x8']) {
        const term = diagnostics.modifications.find((t) => t.lhs + t.op + t.rhs === key)
        for (const field of ['mi', 'epc', 'standardizedEpc']) verify(key + '.' + field, term[field])
      }
      for (const field of ['implied', 'residuals', 'standardizedResiduals'])
        verify(
          'x7~~x8.' + field,
          diagnostics[field][variables.indexOf('x7')][variables.indexOf('x8')],
        )
    }
  }

  const models = ['ABC', 'ACB'].map(([x, m, y]) => ({
    name: 'SEM' + x + m + y,
    estimator: 'ML',
    meanStructure: true,
    factors,
    terms: [
      { lhs: m, op: '~', rhs: x, label: 'a' },
      { lhs: y, op: '~', rhs: m, label: 'b' },
      { lhs: y, op: '~', rhs: x, label: 'c' },
    ],
    defined: { indirect: 'a*b', total: 'a*b+c' },
  }))
  const comparison = compareSem(rows, models)
  assert.equal(comparison.comparisons.length, 1)
  assert.equal(comparison.comparisons[0].chi, undefined)
  for (const result of comparison.models) {
    const verify = check(result)
    const [x, m, y] = result.name.slice(-3)
    for (const field of ['estimate', 'se', 'z']) {
      for (const { op, lhs, rhs, ...term } of result.parameters)
        if (op === '~') verify(['path', rhs, lhs, field].join('.'), term[field])
      for (const term of result.defined) {
        const nodes = term.name === 'indirect' ? [x, m, y] : [x, y]
        verify([term.name, ...nodes, field].join('.'), term[field])
      }
    }
  }
  assert.equal(count, 100)
  console.log('Custom SEM:', count, 'checks within limits across five public models')
}
