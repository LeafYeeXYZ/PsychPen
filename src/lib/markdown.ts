import DOMPurify from 'dompurify'

import { reportHTML } from './reportMarkdown'

// Reports need tables and superscripts. ChatMarkdown applies its own policy to assistant messages.
const tags =
  'h1 h2 h3 h4 h5 h6 p br hr blockquote ul ol li a em strong b i u del s span sup sub pre code table thead tbody tfoot tr th td caption svg g text rect path'.split(
    ' ',
  )

export function renderMarkdown(source: string) {
  const html = reportHTML(source)
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: [
      'class',
      'href',
      'title',
      'align',
      'start',
      'colspan',
      'rowspan',
      'scope',
      'role',
      'width',
      'height',
      'viewBox',
      'x',
      'y',
      'd',
      'transform',
      'font-size',
      'font-family',
      'fill',
      'stroke',
      'stroke-width',
    ],
    ALLOW_DATA_ATTR: false,
  })
    .replaceAll('<table>', '<div class="table-container"><table>')
    .replaceAll('</table>', '</table></div>')
}
