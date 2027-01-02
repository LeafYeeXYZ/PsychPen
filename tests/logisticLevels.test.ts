import { logisticRegression } from 'psychpen/logistic'
import { expect, it } from 'vite-plus/test'

import { predictionLevels, completeRows, encodeGroups } from '../src/lib/calculates/groups'

const y = ['G2', 'G2', 'G10', 'G2', 'G10', 'G2', 'G10', 'G10']
const x = y.map((_, i) => i)

it('二元模型与网页默认使用相同的目标事件，指定顺序可以反转事件', async () => {
  const fit = await logisticRegression(x, y)
  const { labels } = encodeGroups(
    y.map((v) => ({ y: v })),
    'y',
    2,
  )
  expect(labels).toEqual(['G2', 'G10'])
  expect(fit.levels).toEqual(labels)
  expect(fit.coefficients[1].level).toBe('G10')
  expect(fit.coefficients[1].oddsRatio).toBeCloseTo(1.8113716214529956, 12)
  const reversed = await logisticRegression(x, y, { levels: labels.toReversed() })
  expect(reversed.coefficients[1].level).toBe('G2')
  expect(reversed.coefficients[1].oddsRatio).toBeCloseTo(1 / fit.coefficients[1].oddsRatio, 12)
  const numeric = await logisticRegression(
    x,
    y.map((v) => (v === 'G2' ? -2 : -10)),
  )
  expect(numeric.levels).toEqual([-10, -2])
})

it('事件和参照组选项随纳入模型的完整记录变化', () => {
  const rows = [
    { y: 'G2', x: 2, g: 'B' },
    { y: 'G10', x: 4, g: 'C' },
    { y: 'G3', g: 'A' },
    { y: 'G4', x: 1 },
    { x: 3, g: 'A' },
  ]
  const valid = completeRows(rows, ['x'], ['y', 'g'])
  expect(predictionLevels(rows, 'y', ['x'], 'g', 2)).toEqual(encodeGroups(valid, 'y', 2).labels)
  expect(predictionLevels(rows, 'g', ['x'], 'y', 30)).toEqual(['B', 'C'])
  expect(predictionLevels(rows, 'y', [], 'g', 2)).toEqual([])
  expect(predictionLevels(rows, 'y', ['x'], undefined, 2)).toEqual([])
  expect(predictionLevels(rows.slice(0, 1), 'y', ['x'], 'g', 2)).toEqual([])
})
