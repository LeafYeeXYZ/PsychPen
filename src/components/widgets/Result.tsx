import { useEffect, useMemo, useRef } from 'react'

import { useStates } from '../../hooks/useStates'
import { renderMarkdown } from '../../lib/markdown'

import themeCss from '../../styles/statResult.css?raw'

export function Result({
  result,
  fitHeight,
  focus,
  title = '统计结果',
}: {
  result: string
  fitHeight?: boolean
  focus?: { table?: number; row?: number }
  title?: string
}) {
  // srcdoc 不继承站点样式，手动主题也可能与系统偏好不同。
  const scheme = useStates((s) => (s.isDarkMode ? 'dark' : 'light'))
  const body = useMemo(() => renderMarkdown(result), [result])
  const observer = useRef<ResizeObserver | null>(null)
  useEffect(() => () => observer.current?.disconnect(), [])
  const html = `<!doctype html><html lang="zh-CN" class="${scheme}${fitHeight ? ' chat' : ''}">
 <head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'">
 <style>${themeCss}</style></head>
 <body>${body}</body></html>`
  return (
    <iframe
      title={title}
      className="size-full"
      style={{ colorScheme: scheme }}
      sandbox="allow-same-origin"
      srcDoc={html}
      onLoad={(event) => {
        const frame = event.currentTarget
        observer.current?.disconnect()
        const doc = frame.contentDocument
        if (doc) {
          const containers = doc.querySelectorAll<HTMLElement>('.table-container')
          if (containers.length) {
            observer.current = new ResizeObserver(() => {
              containers.forEach((node, i) => {
                if (!node.clientWidth) return
                if (node.scrollWidth > node.clientWidth) {
                  node.tabIndex = 0
                  node.setAttribute('role', 'region')
                  node.setAttribute('aria-label', `表 ${i + 1}，可横向滚动`)
                } else {
                  node.removeAttribute('tabindex')
                  node.removeAttribute('role')
                  node.removeAttribute('aria-label')
                }
              })
            })
            observer.current.observe(frame)
          }
        }
        if (focus?.table && focus.row) {
          const row =
            frame.contentDocument?.querySelectorAll('table')[focus.table - 1]?.tBodies[0]?.rows[
              focus.row - 1
            ]
          if (row) {
            row.classList.add('cited-row')
            row.scrollIntoView({ block: 'center', inline: 'nearest' })
          }
        }
        if (fitHeight && frame.parentElement && frame.contentDocument)
          frame.parentElement.style.height = frame.contentDocument.body.scrollHeight + 32 + 'px'
      }}
    />
  )
}
