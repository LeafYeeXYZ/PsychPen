/**
 * Coalesce resize notifications into one callback per frame. Return a cleanup function.
 * 每帧最多执行一次尺寸变更回调，返回清理函数。
 */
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
