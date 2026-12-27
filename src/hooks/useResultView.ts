import { useLayoutEffect, useRef } from 'react'

/** 上下排列时把反馈移入视口，并保留一行空间给计算和取消操作。 */
export function useResultView(busy: boolean, hasResult: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    const main = node?.closest('main')
    if (!node || !main || (!busy && !hasResult) || main.scrollHeight <= main.clientHeight) return
    const bounds = node.getBoundingClientRect()
    const viewport = main.getBoundingClientRect()
    const delta = Math.min(bounds.bottom - viewport.bottom, bounds.top - viewport.top - 76)
    if (delta > 0) main.scrollTop += delta
  }, [busy, hasResult])
  return ref
}
