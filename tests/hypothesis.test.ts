import { expect, it } from 'vite-plus/test'

import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../src/hooks/useNav'
import { useUtility } from '../src/hooks/useUtility'
import { changeHypothesis, initialHypothesis } from '../src/lib/calculates/hypothesis'
import { setLanguage } from '../src/lib/locale'
import { Funcs } from '../src/tools/enum'
import { executeUtility } from '../src/tools/executeUtility'

it('repeats the same draws across pauses and speed changes', () => {
  const initial = initialHypothesis()
  const start = changeHypothesis(initial, { samples: 25, seed: 0, running: true })
  const pause = changeHypothesis(start, { running: false, speed: 2 })
  const first = changeHypothesis(pause, { samples: 25 })
  const reset = changeHypothesis(first, { reset: true })
  const replay = changeHypothesis(reset, { samples: 50 })
  expect(replay).toMatchObject({ observed: first.observed, count: 50, rejected: first.rejected })
  expect(reset).toMatchObject({ count: 0, seed: 0, speed: 2, observed: initial.manual })
  for (const change of [
    { alpha: 0.1 },
    { number: 45 },
    { effect: 0.1 },
    { source: 'null' },
    { alternative: 'one' },
    { kind: 'paired' },
    { seed: 1 },
  ] as const)
    expect(changeHypothesis(start, change)).toMatchObject({ count: 0, rejected: 0, running: false })
  expect(changeHypothesis(start, { observed: -3 })).toMatchObject({
    count: 25,
    observed: -3,
    running: false,
  })
})

it('applies assistant parameters, updates the active simulation, and drops it on navigation', () => {
  const text = executeUtility(Funcs.HYPOTHESIS, { alternative: 'one', observed: -1.5, seed: 7 })
  expect(text).toContain('p = 0.928439')
  expect(useNav.getState().activeToolsViewSubPage).toBe(TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS)
  executeUtility(Funcs.HYPOTHESIS, { samples: 10 })
  executeUtility(Funcs.HYPOTHESIS, { samples: 10 })
  expect(useUtility.getState().hypothesis).toMatchObject({
    count: 20,
    seed: 7,
    design: { alternative: 'one' },
  })
  setLanguage('en')
  try {
    const english = executeUtility(Funcs.HYPOTHESIS, { running: true })
    expect(english).not.toMatch(/\p{Script=Han}/u)
    expect(english).toContain('seed 7')
    expect(executeUtility(Funcs.HYPOTHESIS, { speed: 9 })).toContain('Sampling under H₁')
    expect(executeUtility(Funcs.HYPOTHESIS, { running: false })).toContain('Paused')
  } finally {
    setLanguage('zh')
  }
  const before = useUtility.getState().hypothesis
  for (const raw of [
    { number: 1 },
    { samples: 0 },
    { observed: NaN },
    { effect: -1 },
    { source: 'both' },
  ]) {
    expect(() => executeUtility(Funcs.HYPOTHESIS, raw)).toThrow()
    expect(useUtility.getState().hypothesis).toBe(before)
  }
  const replay = executeUtility(Funcs.HYPOTHESIS, { reset: true, samples: 20 })
  expect(replay).toContain('20')
  expect(useUtility.getState().hypothesis?.observed).toBe(before?.observed)
  useNav.setState({ activeToolsViewSubPage: TOOLS_VIEW_SUB_PAGES_LABELS.POWER })
  expect(useUtility.getState().hypothesis).toBeUndefined()
})
