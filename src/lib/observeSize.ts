/** 只在下一帧读取最终尺寸，避免在 ResizeObserver 通知中重新布局。 */
export function observeSize(element: Element, resize: () => void) {
  let frame: number | undefined
  const observer = new ResizeObserver(() => {
    if (frame !== undefined) return
    frame = requestAnimationFrame(() => {
      frame = undefined
      if (element.isConnected && element.clientWidth && element.clientHeight) resize()
    })
  })
  observer.observe(element)
  return () => {
    observer.disconnect()
    if (frame !== undefined) cancelAnimationFrame(frame)
  }
}
