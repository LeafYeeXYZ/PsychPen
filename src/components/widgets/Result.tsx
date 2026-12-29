import { useEffect, useMemo, useRef } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { renderMarkdown } from '../../lib/markdown'

import themeCss from '../../styles/statResult.css?raw'

export function Result({
  result,
  fitHeight,
  focus,
  title,
}: {
  result: string
  fitHeight?: boolean
  focus?: { table?: number; row?: number }
  title?: string
}) {
  const tr = useText()

  // A srcdoc frame cannot inherit a manual theme override from its parent.
  const scheme = useStates((s) => (s.isDarkMode ? 'dark' : 'light'))
  const body = useMemo(() => renderMarkdown(result), [result])
  const observer = useRef<ResizeObserver | null>(null)
  useEffect(() => () => observer.current?.disconnect(), [])
  const html = `<!doctype html><html lang="${/\p{Script=Han}/u.test(result.trimStart().split('\n', 1)[0]) ? 'zh-CN' : 'en'}" class="${scheme}${fitHeight ? ' chat' : ''}">
 <head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'">
 <style>${themeCss}</style></head>
 <body>${body}</body></html>`
  return (
    <iframe
      title={title ?? tr('统计结果', 'Results')}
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
                  node.setAttribute(
                    'aria-label',
                    tr('表 {0}，可横向滚动', 'Table {0}, scroll horizontally', i + 1),
                  )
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
