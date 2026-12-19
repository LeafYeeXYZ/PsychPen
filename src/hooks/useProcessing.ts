import { create } from 'zustand'

/** 任务可能并行，也可能在 React 提交前就结束。用活动计数控制提示，避免遗留常驻消息。 */
export const useProcessing = create<number>(() => 0)
export function showProcessing(signal?: AbortSignal) {
  let visible = false
  const timer = setTimeout(() => {
    visible = true
    useProcessing.setState((count) => count + 1)
  }, 150)
  function hide() {
    clearTimeout(timer)
    signal?.removeEventListener('abort', hide)
    if (visible) {
      visible = false
      useProcessing.setState((count) => count - 1)
    }
  }
  if (signal?.aborted) hide()
  else signal?.addEventListener('abort', hide, { once: true })
  return hide
}
