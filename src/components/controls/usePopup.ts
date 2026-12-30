import { useEffectEvent, useLayoutEffect, useRef } from 'react'

export function useDismiss(open: boolean, close: () => void) {
  const anchor = useRef<HTMLDivElement>(null)
  const dismiss = useEffectEvent(close)
  useLayoutEffect(() => {
    if (!open) return
    const host = anchor.current
    const events = new AbortController()
    const signal = events.signal
    function outside(event: Event) {
      if (host && !event.composedPath().includes(host)) dismiss()
    }
    document.addEventListener('pointerdown', outside, { capture: true, signal })
    document.addEventListener('focusin', outside, { signal })
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault()
          dismiss()
        }
      },
      { signal },
    )
    return () => events.abort()
  }, [open])
  return anchor
}

/**
 * Anchors a popup above scrolling panels within the dialog’s focus scope.
 * 将弹层定位在滚动面板上方，保持在对话框的焦点范围内。
 */
export function usePopup(open: boolean, close: () => void, fitWidth = false) {
  const anchor = useDismiss(open, close)
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = anchor.current
    const box = panel.current
    if (!host || !box || !open) return
    box.showPopover?.()
    const events = new AbortController()
    const signal = events.signal
    const viewport = window.visualViewport
    function position() {
      if (!host || !box) return
      const rect = host.getBoundingClientRect()
      const start = (viewport?.offsetTop ?? 0) + 8
      const left = (viewport?.offsetLeft ?? 0) + 8
      const end = start + (viewport?.height ?? innerHeight) - 16
      const right = left + (viewport?.width ?? innerWidth) - 16
      const above = rect.top - start - 4
      const below = end - rect.bottom - 4
      const up = below < 220 && above > below
      box.style.maxHeight = Math.max(0, Math.min(312, up ? above : below)) + 'px'
      box.style.maxWidth = Math.max(0, right - left) + 'px'
      if (fitWidth) box.style.width = Math.max(rect.width, Math.min(208, right - left)) + 'px'
      box.style.left = Math.max(left, Math.min(rect.left, right - box.offsetWidth)) + 'px'
      box.style.top = (up ? rect.top - 4 - box.offsetHeight : rect.bottom + 4) + 'px'
    }
    position()
    const resize = new ResizeObserver(position)
    resize.observe(host)
    resize.observe(box)
    window.addEventListener('resize', position, { signal })
    window.addEventListener('scroll', position, { capture: true, passive: true, signal })
    viewport?.addEventListener('resize', position, { signal })
    viewport?.addEventListener('scroll', position, { signal })
    return () => {
      events.abort()
      resize.disconnect()
      if (box.isConnected) box.hidePopover?.()
    }
  }, [anchor, open, fitWidth])
  return { anchor, panel }
}
