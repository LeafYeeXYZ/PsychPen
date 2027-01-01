import { expect, it } from 'vite-plus/test'

import { efaSchema, efaSettings } from '../src/lib/calculates/efaSettings'

const variables = ['a', 'b', 'c', 'd', 'e', 'f']
const target = '* 0\n* 0\n* 0\n0 *\n0 *\n0 *'
const settings = (fields: object) => efaSettings(efaSchema.parse({ variables, ...fields }))

it('preserves an explicit EFA seed and leaves additional analyses off', () => {
  const input = settings({ seed: 2026 })
  expect(input).toMatchObject({
    ordinal: false,
    requested: 0,
    compare: [],
    extraction: 'minres',
    rotation: 'geominQ',
    iterations: 100,
    seed: 2026,
  })
  for (const name of [
    'target',
    'reference',
    'parallel',
    'ordinalItems',
    'bootstrap',
    'scores',
    'retention',
  ])
    expect(input).not.toHaveProperty(name, expect.anything())
})

it('converts mixed items and pasted loading tables in selection order', () => {
  const input = settings({
    ordinal: 'mixed',
    ordinalItems: ['d', 'a'],
    factors: 2,
    rotation: 'target',
    target,
    reference: '.8, +0.1\r\n-7e-1\t0\r\n.8，.2\n0 .7\n.1 .9\n.2 1',
  })
  expect(input.ordinal).toBe(false)
  expect(input.ordinalItems).toEqual([3, 0])
  expect(input.target).toEqual([
    [null, 0],
    [null, 0],
    [null, 0],
    [0, null],
    [0, null],
    [0, null],
  ])
  expect(input.reference).toEqual([
    [0.8, 0.1],
    [-0.7, 0],
    [0.8, 0.2],
    [0, 0.7],
    [0.1, 0.9],
    [0.2, 1],
  ])
})

it.each([
  { ordinal: 'mixed' },
  { ordinal: 'mixed', ordinalItems: ['a', 'a'] },
  { ordinal: 'mixed', ordinalItems: ['x'] },
  { ordinal: 'mixed', ordinalItems: variables },
  { ordinal: true, ordinalItems: ['a'] },
  { parallel: 'permutation' },
  { rotation: 'target', factors: 2 },
  { rotation: 'target', target },
  { target },
  { rotation: 'target', factors: 2, target: '* 0\n0 *' },
  { rotation: 'target', factors: 2, target: target.replace('* 0', '*, ,0') },
  { reference: target },
  { reference: '1\n1\n0\n1\n1\nInfinity' },
  { reference: '1\n1\n0\n1\n1\n1 1' },
  { vssMax: 2 },
  { confidence: 0.95 },
  { bootstrap: 9 },
  { bootstrap: 10, confidence: 1 },
  { crossLoading: 0 },
])('rejects inconsistent EFA options %j', (fields) => {
  expect(() => settings(fields)).toThrow()
})
