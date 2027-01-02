import type { ProbabilityDistribution, ProbabilityQuery } from 'psychpen/distributions'
import { create } from 'zustand'

import type { ConversionInput } from '../lib/calculates/conversion'
import type { Demo } from '../lib/calculates/distributionDemo'
import type { HypothesisState } from '../lib/calculates/hypothesis'
import type { SimulationState } from '../lib/calculates/simulation'
import { useNav } from './useNav'

interface UtilityState {
  inputs: Partial<Record<string, ConversionInput>>
  target?: { field: string }
  revision?: number
  demo?: Demo
  explorer?: { distribution: ProbabilityDistribution; query: ProbabilityQuery }
  simulation?: SimulationState
  hypothesis?: HypothesisState
}

export const useUtility = create<UtilityState>(() => ({ inputs: {} }))

// Repeated assistant calls on the same tool share the current demo.
const unsubscribeNav = useNav.subscribe((next, prev) => {
  if (
    prev.activeMainPage === '工具' &&
    (next.activeMainPage !== '工具' || next.activeToolsViewSubPage !== prev.activeToolsViewSubPage)
  )
    useUtility.setState({ inputs: {} }, true)
})

if (import.meta.hot) import.meta.hot.dispose(unsubscribeNav)

export function setConversion(field: string, input: ConversionInput, reveal = false) {
  useUtility.setState((state) => ({
    inputs: { ...state.inputs, [field]: input },
    target: reveal ? { field } : undefined,
  }))
}

// A new request replaces any incomplete local inputs, even on the same page.
export function showDemo(next: Pick<UtilityState, 'simulation' | 'hypothesis' | 'demo'>) {
  useUtility.setState((state) => ({ ...next, revision: (state.revision ?? 0) + 1 }))
}
