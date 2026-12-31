import { fitSem } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

function check(value: number | undefined, ref: number) {
  expect(Math.abs(Number(value) - ref) / Math.max(1, Math.abs(ref))).toBeLessThanOrEqual(1e-12)
}

it('逐项释放固定载荷、残差协方差和载荷相等约束，符合独立的高精度参考值', () => {
  // precision/semDiagnostics.py differentiates the full likelihood at 100 and 150 digits.
  const variables = ['a', 'b', 'c', 'd']
  const covariance = [
    [2.05, 1.125, 0.975, 1.025],
    [1.125, 3.2, 1.1, 1.15],
    [0.975, 1.1, 1.9, 0.75],
    [1.025, 1.15, 0.75, 2.9],
  ]
  const { diagnostics: d } = fitSem(
    { variables, covariance, n: 200, divisor: 'n' },
    {
      estimator: 'ML',
      factors: { F: variables },
      terms: [
        { lhs: 'F', op: '=~', rhs: 'b', label: 'eq' },
        { lhs: 'F', op: '=~', rhs: 'c', label: 'eq' },
        { lhs: 'F', op: '=~', rhs: 'd', fixed: 1 },
      ],
    },
  )
  expect(d).toMatchObject({ identified: true, proper: true, heywood: [] })
  for (const [i, row] of covariance.entries())
    for (const [j, v] of row.entries()) {
      const expected = i === j ? 2 + (i % 2) : 1
      check(d.implied[i][j], expected)
      check(d.residuals[i][j], v - expected)
    }
  check(d.standardizedResiduals[1][3], 0.04923991232239596)
  const tests = d.modifications?.map((t) => t.lhs + t.op + t.rhs)
  expect(tests).not.toContain('F=~b')
  expect(tests).not.toContain('F=~c')
  for (const [term, mi, epc, std, p] of [
    ['b~~d', 0.7083333333333334, 0.14166666666666666, 0.07083333333333333, 0.39999766066623765],
    ['F=~d', 0.6159420289855072, -0.12318840579710146, -0.07112285924799738, 0.4325592628527845],
  ] as const) {
    const entry = d.modifications?.find((t) => t.lhs + t.op + t.rhs === term)
    check(entry?.mi, mi)
    check(entry?.epc, epc)
    check(entry?.standardizedEpc, std)
    check(entry?.p, p)
  }
  expect(d.scores).toMatchObject([{ lhs: 'F', op: '=~', rhs: 'c', label: 'eq', df: 1 }])
  check(d.scores?.[0].chi, 2.463768115942029)
  check(d.scores?.[0].p, 0.1164990068204864)
})

it('省略直接路径的检验等于偏回归得分检验，排除反向成环路径', () => {
  const { diagnostics: d } = fitSem(
    {
      variables: ['x', 'y', 'z'],
      divisor: 'n',
      n: 200,
      covariance: [
        [4, 2, 2.5],
        [2, 2, 2],
        [2.5, 2, 4],
      ],
    },
    {
      estimator: 'ML',
      terms: [
        { lhs: 'y', op: '~', rhs: 'x' },
        { lhs: 'z', op: '~', rhs: 'y' },
      ],
    },
  )
  const paths = d.modifications?.filter((t) => t.op === '~')
  expect(paths).toMatchObject([{ lhs: 'z', rhs: 'x' }])
  check(paths?.[0].mi, 12.5)
  check(paths?.[0].epc, 0.25)
  check(paths?.[0].standardizedEpc, 0.25)
})

it('固定均值的 EPC 使用原始单位', () => {
  const { diagnostics: d } = fitSem(
    {
      variables: ['x', 'y'],
      divisor: 'n',
      n: 200,
      means: [0.5, 1],
      covariance: [
        [4, 0],
        [0, 1],
      ],
    },
    {
      estimator: 'ML',
      terms: [
        { lhs: 'x', op: '~1', fixed: 0 },
        { lhs: 'x', op: '~~', rhs: 'x', fixed: 4 },
        { lhs: 'y', op: '~1' },
      ],
    },
  )
  const mean = d.modifications?.find((t) => t.op === '~1')
  check(mean?.mi, 12.5)
  check(mean?.epc, 0.5)
  check(mean?.standardizedEpc, 0.25)
})

it('报告 Heywood 解的变量并停用释放检验', () => {
  const variables = ['a', 'b', 'c']
  const { diagnostics: d } = fitSem(
    {
      variables,
      divisor: 'n',
      n: 200,
      covariance: [
        [1, 0.7, 0.7],
        [0.7, 1, 0.4],
        [0.7, 0.4, 1],
      ],
    },
    { estimator: 'ML', factors: { F: variables } },
  )
  expect(d).toMatchObject({ identified: true, proper: false, heywood: ['a'] })
  expect(d.modifications).toBeUndefined()
  expect(d.scores).toBeUndefined()
})
