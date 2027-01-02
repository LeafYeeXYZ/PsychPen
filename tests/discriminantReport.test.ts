import { discriminantAnalysis } from 'psychpen/discriminant'
import { expect, it } from 'vite-plus/test'

import {
  buildDiscriminant,
  type DiscriminantOptions,
} from '../src/lib/calculates/discriminantReport'
import { discriminantReport } from '../src/lib/calculates/runMultivariate'
import { setLanguage } from '../src/lib/locale'
import { sheetText } from '../src/lib/publication/book'
import type { DataRow } from '../src/types'

const predictor = [3, 6, 2, 6, 7, 2, 10, 4, 11, 5, 9, 8, 9, 12, 8]
const rows = predictor.map((x, i) => ({ x, g: i < 6 ? 9 : 2 }))
const options: DiscriminantOptions = {
  variables: ['x'],
  group: 'g',
  method: 'lda',
  prior: 'empirical',
  folds: 3,
  seed: 0,
}

it.each(['lda', 'qda'] as const)(
  'saves only out-of-fold %s predictions, aligned with incomplete rows',
  (method) => {
    const input: DataRow[] = [{ x: 5 }, ...rows.slice(0, 2), { g: 9 }, ...rows.slice(2)]
    const before = structuredClone(input)
    const { derived, tables, report } = buildDiscriminant(input, { ...options, method })
    const { validation, training } = discriminantAnalysis(
      [predictor],
      rows.map((r) => String(r.g)),
      { ...options, method },
    )
    expect(validation.predicted).not.toEqual(training.predicted)
    expect(derived.map((col) => col.name)).toEqual(['DA_predicted', 'DA_P_9', 'DA_P_2'])
    for (const [j, col] of derived.entries()) {
      expect(col.values).toHaveLength(input.length)
      expect(col.values[0]).toBe(undefined)
      expect(col.values[3]).toBe(undefined)
      expect(col.values.filter((v) => v !== undefined)).toEqual(
        j === 0 ? validation.predicted.map(Number) : validation.probabilities.map((p) => p[j - 1]),
      )
    }
    const [performance, tested, trained, priors] = tables
    expect(sheetText(performance, true)).toContain(String(validation.accuracy * 100))
    expect(tested.rows.map((r) => r.slice(1))).toEqual(validation.confusion)
    expect(trained.rows.map((r) => r.slice(1))).toEqual(training.confusion)
    expect(priors.rows[0][2]).toMatchObject({ value: 6 / 15 })
    expect(report).toContain('因缺失排除 2 条')
    expect(report).not.toContain(String(validation.probabilities[0][0]))
    expect(input).toEqual(before)
  },
)

it('preserves text levels and escapes Markdown without changing saved labels', () => {
  const settings = {
    ...options,
    prior: 'equal' as const,
    folds: undefined,
    group: 'g|x',
    variables: ['x*'],
  }
  const input = rows.map(({ g, x }) => ({ 'g|x': g === 9 ? '09' : 'B|C', 'x*': x }))
  const zh = buildDiscriminant(input, settings)
  expect(zh.report).toContain('分层 5 折交叉验证')
  expect(zh.tables.at(-1)?.rows[0][2]).toMatchObject({ value: 0.5 })
  expect(zh.derived[0].values).toContain('09')
  expect(zh.derived[2].name).toBe('DA_P_B|C')
  try {
    setLanguage('en')
    const en = buildDiscriminant(input, settings)
    expect(en.report).toContain('B\\|C')
    expect(en.report).toContain('g\\|x')
    expect(en.report).toContain('x\\*')
    expect(en.report).toContain('Stratified 5-fold cross-validation')
    expect(en.derived).toEqual(zh.derived)
  } finally {
    setLanguage('zh')
  }
})

it('excludes the target from predictors and rejects infeasible folds', () => {
  expect(() => buildDiscriminant(rows, { ...options, variables: ['x', 'g'] })).toThrow()
  expect(() => buildDiscriminant(rows, { ...options, folds: 7 })).toThrow()
})

it('blocks imputation before splitting, including transformed predictors', () => {
  const signal = new AbortController().signal
  for (const name of ['x', 'g']) {
    expect(() =>
      discriminantReport(rows, options, signal, [{ name, missingMethod: '均值插值' }]),
    ).toThrow('插值')
  }
  expect(() =>
    discriminantReport(rows, { ...options, variables: ['x_中心化'] }, signal, [
      { name: 'x', missingMethod: '中位数插值', subVars: { center: true } },
    ]),
  ).toThrow('插值')
})

it('excludes recoded copies of the target from the predictors', () => {
  const signal = new AbortController().signal
  expect(() =>
    discriminantReport(rows, { ...options, variables: ['dummy'] }, signal, [
      { name: 'dummy', dummySource: 'g' },
    ]),
  ).toThrow('同一列')
  expect(() =>
    discriminantReport(rows, { ...options, group: 'x_标准化' }, signal, [
      { name: 'x', subVars: { standard: true } },
    ]),
  ).toThrow('同一列')
})
