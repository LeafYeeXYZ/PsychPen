import { afterEach, expect, it } from 'vite-plus/test'

import { TOOLS_VIEW_SUB_PAGES_LABELS as pages, useNav } from '../src/hooks/useNav'
import { useUtility } from '../src/hooks/useUtility'
import { simulationState, populations } from '../src/lib/calculates/simulation'
import { setLanguage } from '../src/lib/locale'
import { Funcs } from '../src/tools/enum'
import { executeUtility } from '../src/tools/executeUtility'

const showSimulation = (params: unknown) => executeUtility(Funcs.SAMPLING_SIMULATION, params)

afterEach(() => {
  setLanguage('zh')
  useNav.setState(useNav.getInitialState(), true)
})

it('stops at the target, respects pauses and replays the same samples', () => {
  const demo = 'clt'
  const start = simulationState({ demo, speed: 8, repetitions: 11, running: true })
  const tick = simulationState({ demo, samples: start.speed }, start)
  expect(tick.running).toBe(true)
  const pause = simulationState({ demo, running: false, speed: 5 }, tick)
  expect(pause.result).toEqual(tick.result)
  const finish = simulationState({ demo, running: true, samples: pause.speed }, pause)
  expect(finish.result.count).toBe(11)
  expect(finish.running).toBe(false)
  const again = simulationState({ demo, reset: true, samples: 11 }, finish)
  expect(again.result).toEqual(finish.result)
  const more = simulationState({ demo, repetitions: 12, samples: 1 }, again)
  expect(more.result.count).toBe(12)
  expect(simulationState({ demo, repetitions: 10 }, more).result.count).toBe(0)
  expect(simulationState({ demo, n: 4 }, more).result.count).toBe(0)
})

it('shares assistant results with the current demo and clears them on navigation', () => {
  const demo = 'confidence'
  const population = { ...populations.proportion, p: 0.2 }
  const text = showSimulation({ demo, population, n: 17, confidence: 0.9, samples: 500 })
  expect(text).toContain('Wilson')
  expect(useNav.getState().activeToolsViewSubPage).toBe(pages.CONFIDENCE)
  setLanguage('en')
  const more = showSimulation({ demo, population: { ...population }, samples: 3 })
  expect(more).not.toMatch(/\p{Script=Han}/u)
  expect(more).toContain('471')
  expect(useUtility.getState().simulation?.result.count).toBe(503)
  showSimulation({ demo, confidence: 0.95 })
  expect(useUtility.getState().simulation?.result.count).toBe(0)
  showSimulation({ demo: 'clt', samples: 4 })
  expect(useNav.getState().activeToolsViewSubPage).toBe(pages.CENTRAL_LIMIT)
  expect(useUtility.getState().simulation?.result.count).toBe(4)
  useNav.getState().setMainPage('数据')
  expect(useUtility.getState().simulation).toBeUndefined()
})

it('rejects mismatched settings without disturbing the active simulation', () => {
  showSimulation({ demo: 'clt', samples: 20 })
  const previous = useUtility.getState().simulation
  expect(() => showSimulation({ demo: 'clt', confidence: 0.95 })).toThrow()
  expect(() => showSimulation({ demo: 'clt', population: populations.proportion })).toThrow()
  expect(() => showSimulation({ demo: 'confidence', population: populations.uniform })).toThrow()
  expect(() => showSimulation({ demo: 'confidence', n: 1 })).toThrow()
  for (const changes of [
    { n: 1001 },
    { speed: 101 },
    { repetitions: 0 },
    { seed: -1 },
    { samples: 1001 },
    { population: { kind: 'binomial', trials: 101, p: 0.4 } },
  ]) {
    expect(() => showSimulation({ demo: 'clt', ...changes })).toThrow()
  }
  expect(useUtility.getState().simulation).toBe(previous)
})
