import DOMPurify from 'dompurify'

import { tx } from '../../lib/locale'

let sequence = 0

// Limit Pele output to static shapes and theme styles without external resources.
const tags =
  'svg g title desc text tspan path rect circle ellipse polygon polyline line defs marker clippath lineargradient radialgradient stop pattern mask'.split(
    ' ',
  )
const properties =
  /^(?:--_\w+|color|direction|fill|font(?:-family|-size|-style|-weight)?|height|letter-spacing|max-width|opacity|rx|ry|stroke(?:-dasharray|-dashoffset|-linecap|-linejoin|-opacity|-width)?|text-transform|word-spacing)$/
const value = /^(?:[-\w.%#,\s]|(?:var|rgba?|hsla?)\([-\w.%#,\s]+\))+$/
const paint = /^(?:clip-path|fill|marker(?:-start|-mid|-end)?|mask|stroke)$/

function diagram(document: Document, svg: string, prefix: string) {
  const template = document.createElement('template')
  template.innerHTML = svg
  const root = template.content.firstElementChild
  if (!(root instanceof SVGSVGElement))
    throw new Error(tx('未生成有效的 SVG 图表', 'No valid diagram was generated.'))
  DOMPurify.sanitize(root, {
    IN_PLACE: true,
    ALLOWED_TAGS: tags,
    FORBID_ATTR: ['href', 'xlink:href', 'xml:base', 'src', 'cursor', 'filter', 'color-profile'],
  })
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const attr of Array.from(element.attributes)) {
      if (attr.name === 'style') {
        attr.value = attr.value
          .split(';')
          .filter((entry) => {
            const i = entry.indexOf(':')
            return properties.test(entry.slice(0, i).trim()) && value.test(entry.slice(i + 1))
          })
          .join(';')
      } else if (paint.test(attr.name)) {
        // Sankey gradients may specify a fallback color after the local paint URL.
        const local = /^url\(#([\w.-]+)\)\s*(.*)$/.exec(attr.value)
        if (
          !value.test(attr.value) &&
          !(local?.[1].startsWith(prefix + '-') && (!local[2] || value.test(local[2])))
        )
          element.removeAttributeNode(attr)
      } else if (attr.name === 'class') {
        attr.value = attr.value
          .split(/\s+/)
          .filter((name) => /^pele(?:-|$)/.test(name))
          .join(' ')
      } else if (attr.name === 'id' && !attr.value.startsWith(prefix + '-')) {
        element.removeAttributeNode(attr)
      }
    }
  }
  return root
}

export async function renderMermaid(block: HTMLElement, source: string, signal: AbortSignal) {
  if (signal.aborted) return
  try {
    const { renderAsync } = await import('pele/lazy')
    if (signal.aborted) return
    const idPrefix = `pele-${++sequence}`
    const { svg } = await renderAsync(source, { idPrefix, images: false, links: false })
    if (signal.aborted) return
    const root = diagram(block.ownerDocument, svg, idPrefix)
    block.replaceWith(root)
    return root
  } catch (error) {
    if (signal.aborted) return
    const notice = block.ownerDocument.createElement('p')
    notice.className = 'px-4 font-mono text-xs whitespace-pre-wrap text-red-600 dark:text-red-400'
    notice.textContent = tx(
      'Mermaid 图表渲染失败，已保留源码。\n{0}',
      'Diagram unavailable. Source:\n{0}',
      error instanceof Error ? error.message : String(error),
    )
    block.prepend(notice)
  }
}
