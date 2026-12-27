import { create } from 'zustand'

import type { ConversionInput } from '../lib/calculates/conversion'
import type { Demo } from '../lib/calculates/distributionDemo'
import { useNav } from './useNav'

interface UtilityState {
  inputs: Partial<Record<string, ConversionInput>>
  target?: { field: string }
  demo?: Demo
}

export const useUtility = create<UtilityState>(() => ({ inputs: {} }))

// 与原先的组件状态一样，离开工具即丢弃此次演示。助手同页重复操作时保留已有结果。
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
