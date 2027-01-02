import { expect, it } from 'vite-plus/test'

import { signalDetection, type SignalDetectionResult } from '../src/index'

const observed = { hits: 14, misses: 5, falseAlarms: 7, correctRejections: 17 }
const perfect = { hits: 12, misses: 0, falseAlarms: 0, correctRejections: 20 }

// Independent inverse-erf solutions and base R checks in precision/signalDetection.py.
function check(result: SignalDetectionResult, d: number, c: number, beta: number) {
  expect(result.dPrime).toBeCloseTo(d, 12)
  expect(result.c).toBeCloseTo(c, 12)
  expect(Number(result.beta) / beta).toBeCloseTo(1, 12)
}

it('keeps observed rates and checks the response bias orientation', () => {
  const v = signalDetection(observed)
  expect(v).toMatchObject({
    hitRate: 14 / 19,
    missRate: 5 / 19,
    falseAlarmRate: 7 / 24,
    correctRejectionRate: 17 / 24,
  })
  expect(signalDetection(observed, 'none')).toEqual(v)
  check(v, 1.182162283477799, -0.042558859040801506, 0.9509331836141096)
  check(
    signalDetection({ ...observed, falseAlarms: 2, correctRejections: 8 }, 'loglinear'),
    1.3456187208057806,
    0.07504923436041187,
    1.106262984572196,
  )
})

it('uses the correct denominator for each endpoint and leaves interior rates unchanged', () => {
  check(signalDetection(perfect), 3.6916283806622996, 0.11414979420890455, 1.5240916906884125)
  check(
    signalDetection(perfect, 'loglinear'),
    3.7495774351659854,
    0.10596367906428641,
    1.4878305019853981,
  )
  check(
    signalDetection({ ...observed, hits: 0, misses: 12 }),
    -1.183142113424147,
    1.1400933394101715,
    0.25952754304921744,
  )
  expect(signalDetection(perfect, 'none')).toEqual({
    hitRate: 1,
    missRate: 0,
    falseAlarmRate: 0,
    correctRejectionRate: 1,
    dPrime: undefined,
    c: undefined,
    beta: undefined,
  })
  expect(signalDetection(perfect, 'loglinear')).toMatchObject({
    hitRate: 1,
    missRate: 0,
    falseAlarmRate: 0,
    correctRejectionRate: 1,
  })
  check(
    signalDetection({ hits: 2 ** 52, misses: 0, falseAlarms: 1, correctRejections: 3 }),
    8.884025901797468,
    -3.7675232007026525,
    2.909562406915433e-15,
  )
})

it('gives the neutral criterion for symmetric rates, including chance responding', () => {
  for (const hits of [0, 5, 10]) {
    const v = signalDetection({
      hits,
      misses: 10 - hits,
      falseAlarms: 10 - hits,
      correctRejections: hits,
    })
    expect(v.c).toBe(0)
    expect(v.beta).toBe(1)
    expect(Math.sign(Number(v.dPrime))).toBe(Math.sign(hits - 5))
  }
})

it('rejects invalid frequencies, empty stimulus classes and unknown corrections', () => {
  for (const hits of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])
    expect(() => signalDetection({ ...observed, hits })).toThrow(RangeError)
  expect(() => signalDetection({ ...perfect, hits: 0 })).toThrow(RangeError)
  expect(() => signalDetection({ ...perfect, correctRejections: 0 })).toThrow(RangeError)
  // @ts-expect-error Check JavaScript callers.
  expect(() => signalDetection(observed, 'other')).toThrow(RangeError)
})
