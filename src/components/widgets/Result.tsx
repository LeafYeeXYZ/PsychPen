import { useEffect, useMemo, useRef } from 'react'

import { useText } from '../../hooks/useLanguage'
import { renderMarkdown } from '../../lib/markdown'

export function Result({
  result,
  focus,
  title,
}: {
  result: string
  focus?: { table?: number; row?: number }
  title?: string
}) {
  const tr = useText()
  const ref = useRef<HTMLDivElement>(null)
  const html = useMemo(() => ({ __html: renderMarkdown(result) }), [result])

  useEffect(() => {
    const root = ref.current
    if (!root || !html.__html) return
    root.scrollTop = 0
    const tables = root.querySelectorAll('table')
    if (!tables.length) return
    const row =
      focus?.table && focus.row
        ? tables[focus.table - 1]?.tBodies[0]?.rows[focus.row - 1]
        : undefined
    const observer = new ResizeObserver(() => {
      if (!root.clientWidth) return
      tables.forEach((table, i) => {
        const box = table.parentElement
        if (!box) return
        if (box.scrollWidth > box.clientWidth) {
          box.tabIndex = 0
          box.setAttribute('role', 'region')
          box.setAttribute(
            'aria-label',
            tr('表 {0}，可横向滚动', 'Table {0}, scroll horizontally', i + 1),
          )
        } else {
          box.removeAttribute('tabindex')
          box.removeAttribute('role')
          box.removeAttribute('aria-label')
        }
      })
      // Wait for the citation dialog to open, then leave subsequent scrolling to the reader.
      if (row && !row.classList.contains('cited-row')) {
        row.classList.add('cited-row')
        row.scrollIntoView({ block: 'center', inline: 'nearest' })
      }
    })
    observer.observe(root)
    tables.forEach((table) => observer.observe(table))
    return () => {
      observer.disconnect()
      row?.classList.remove('cited-row')
    }
  }, [html, focus, tr])

  return (
    <div
      ref={ref}
      className="report-text"
      role="region"
      aria-label={title ?? tr('统计结果', 'Results')}
      dangerouslySetInnerHTML={html}
    />
  )
}
