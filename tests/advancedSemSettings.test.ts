import { expect, it } from 'vite-plus/test'

import { advancedSemInput, semSettings } from '../src/lib/calculates/advancedSem'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { validateForm } from '../src/lib/records/parameters'
import type { Variable } from '../src/types'

const cols: Variable[] = ['x', 'y', 'z'].map((name) => ({ name, type: '等距或等比数据' }))
const model = { estimator: 'ML', factors: { F: ['x', 'y', 'z'] } }
const models = JSON.stringify([model])

it('模型编辑器和助手只传递实际使用的观测列，重复列和阈值编号不计入列名', () => {
  const options = {
    models: JSON.stringify([
      { ...model, estimator: 'WLSMV' },
      { ...model, estimator: 'WLSMV', terms: [{ lhs: 'x', op: '|', rhs: 't1', fixed: 0 }] },
    ]),
  }
  expect(validateForm(labels.ADVANCED_SEM, options, cols)).toEqual({
    values: options,
    columns: ['x', 'y', 'z'],
  })
  const rows = [{ x: 1, y: 3, z: 2, extra: 'private' }]
  expect(advancedSemInput(rows, options).data).toEqual([{ x: 1, y: 3, z: 2 }])
  expect(() => validateForm(labels.ADVANCED_SEM, options, cols.slice(1))).toThrow('x')
})

it('协方差输入无需在数据表中查找同名列，清空后恢复使用原始行', () => {
  const data = {
    n: 90,
    variables: ['x', 'y', 'z'],
    covariance: [
      [1, 0.4, 0.3],
      [0.4, 1, 0.5],
      [0.3, 0.5, 1],
    ],
  }
  const options = { models, moments: JSON.stringify(data) }
  expect(validateForm(labels.ADVANCED_SEM, options, []).columns).toEqual([])
  expect(advancedSemInput([{ private: 5 }], options).data).toEqual(data)
  expect(semSettings({ models, moments: '  ' }).numeric).toEqual(data.variables)
})

it.each(['[', '{}', '[]', '[null]', '[{}]', '[{"unknown":true}]'])('拒绝无效模型 %s', (text) => {
  expect(() => validateForm(labels.ADVANCED_SEM, { models: text }, cols)).toThrow()
})
it.each(['[', 'null', '{"n":2}', '{"n":-1}'])('拒绝无效样本矩 %s', (moments) => {
  expect(() => validateForm(labels.ADVANCED_SEM, { models, moments }, cols)).toThrow()
})
