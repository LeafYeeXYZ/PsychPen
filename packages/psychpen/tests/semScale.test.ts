import { compareSem, fitSem } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

function check(value: number | undefined, expected: number) {
  expect(Math.abs(Number(value) - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(
    1e-12,
  )
}

it('协方差缩放后仍恢复饱和模型，标准误与模型比较保持原有量纲', () => {
  const term = { lhs: 'x', op: '~~', rhs: 'y' } as const
  for (const scale of [1e-14, 1, 1e14]) {
    const {
      models: [fit],
      comparisons: [test],
    } = compareSem(
      {
        variables: ['x', 'y'],
        covariance: [
          [scale, scale / 2],
          [scale / 2, scale],
        ],
        n: 100,
        divisor: 'n',
      },
      [
        { estimator: 'ML', terms: [term] },
        { estimator: 'ML', terms: [{ ...term, fixed: 0 }] },
      ],
    )
    expect(fit.fit.df).toBe(0)
    check(fit.fit.srmr, 0)
    const [covariance] = fit.parameters.filter((p) => p.lhs !== p.rhs)
    check(covariance.estimate / scale, 0.5)
    check(covariance.se / scale, Math.sqrt(1.25 / 100))
    check(test.chi, -100 * Math.log(0.75))
    check(test.deltaAic, -100 * Math.log(0.75) - 2)
  }
})

it('各题方差不同，六个共享协方差在原始单位下相等', () => {
  // The ML solution in precision/semDiagnostics.py has off-diagonals of 1.
  // Its score vanishes along the common covariance and all four free variances.
  const variables = ['a', 'b', 'c', 'd']
  const covariance = [
    [2.05, 1.125, 0.975, 1.025],
    [1.125, 3.2, 1.1, 1.15],
    [0.975, 1.1, 1.9, 0.75],
    [1.025, 1.15, 0.75, 2.9],
  ]
  const terms = variables.flatMap((lhs, i) =>
    variables.slice(i + 1).map((rhs) => ({ lhs, op: '~~' as const, rhs, label: 'r' })),
  )
  for (const scale of [1e-6, 1, 1e4, 1e6]) {
    const fit = fitSem(
      {
        variables,
        covariance: covariance.map((row) => row.map((v) => v * scale)),
        n: 200,
        divisor: 'n',
      },
      { estimator: 'ML', terms },
    )
    for (const [i, row] of fit.diagnostics.implied.entries())
      for (const [j, value] of row.entries()) check(value / scale, i === j ? 2 + (i % 2) : 1)
  }
})
