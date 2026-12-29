import { create } from 'zustand'

/** Active tasks past the 150 ms display delay. 运行超过 150 毫秒的任务数。 */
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
