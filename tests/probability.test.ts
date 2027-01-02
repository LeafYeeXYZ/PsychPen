import { afterEach, describe, expect, it } from 'vite-plus/test'

import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../src/hooks/useNav'
import { useUtility } from '../src/hooks/useUtility'
import { setLanguage } from '../src/lib/locale'
import { Funcs } from '../src/tools/enum'
import { executeUtility } from '../src/tools/executeUtility'

const explore = (input: unknown) => executeUtility(Funcs.DISTRIBUTION_PROBABILITY, input)
afterEach(() => {
  setLanguage('zh')
  useNav.setState(useNav.getInitialState(), true)
})

describe('probability explorer', () => {
  it.each(['zh', 'en'] as const)(
    'shares cutoffs, attained probability and mode with the assistant (%s)',
    (language) => {
      setLanguage(language)
      executeUtility(Funcs.CONVERT_STATISTIC, { distribution: 't', from: 'p', value: 0.05, df1: 7 })
      const params = {
        distribution: { kind: 'binomial', trials: 4, prob: 0.5 },
        query: { region: 'right', probability: 0.25 },
      }
      expect(explore(params)).toBe('P(X ≥ 3) = 0.3125')
      expect(useUtility.getState().explorer).toEqual(params)
      expect(useUtility.getState().target).toBeUndefined()
      expect(useNav.getState().activeToolsViewSubPage).toBe(
        TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE,
      )
      expect(explore({ ...params, query: { region: 'outside', lower: 1, upper: 3 } })).toBe(
        'P(X < 1 ∪ X > 3) = 0.125',
      )
      expect(
        explore({
          distribution: { kind: 'normal', mean: 0, sd: 1 },
          query: { region: 'inside', probability: 1 },
        }),
      ).toBe('P(−∞ ≤ X ≤ +∞) = 1')
      useNav.setState({ activeMainPage: '数据' })
      expect(useUtility.getState().explorer).toBeUndefined()
    },
  )
  it('rejects invalid assistant queries without replacing the current view', () => {
    const distribution = { kind: 'poisson', lambda: 4 }
    const previous = { distribution, query: { region: 'left', value: 2 } }
    explore(previous)
    for (const query of [
      { region: 'right', value: 2.5 },
      { region: 'inside', lower: 2, upper: 1 },
      { region: 'outside', probability: 2 },
      { region: 'left', value: 2, probability: 0.5 },
    ]) {
      expect(() => explore({ distribution, query })).toThrow()
      expect(useUtility.getState().explorer).toEqual(previous)
    }
  })
})
