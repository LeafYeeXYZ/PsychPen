import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Expands the current result without resetting the form or recomputing the analysis.
 * 展开当前结果，保留表单状态，无需重新计算。
 */
export function useResultView(busy: boolean, hasResult: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const previous = useRef(false)
  const [expanded, expand] = useState(false)
  if (expanded && (!hasResult || busy)) expand(false)

  useLayoutEffect(() => {
    const node = ref.current
    const main = node?.closest('main')
    const restoring = previous.current && !expanded
    previous.current = expanded
    if (restoring && main) {
      main.scrollTop = 0
      return
    }
    if (!node || !main || (!busy && !hasResult) || main.scrollHeight <= main.clientHeight) return
    const bounds = node.getBoundingClientRect()
    const viewport = main.getBoundingClientRect()
    const delta = Math.min(bounds.bottom - viewport.bottom, bounds.top - viewport.top - 76)
    if (delta > 0) main.scrollTop += delta
  }, [busy, hasResult, expanded])

  useEffect(() => {
    const node = ref.current
    if (!expanded || !node) return
    function exit(e: KeyboardEvent) {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !e.isComposing &&
        !document.querySelector('dialog[open], .method-catalog')
      ) {
        expand(false)
        node?.querySelector<HTMLButtonElement>('.expand-result')?.focus({ preventScroll: true })
      }
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [expanded])
  return { ref, expanded, toggle: () => expand(!expanded) }
}
