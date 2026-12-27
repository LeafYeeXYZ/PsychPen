import DOMPurify from 'dompurify'
import { Marked } from 'marked'

// 统计报告和历史记录使用 Markdown 表格与上下标，助手消息由 ChatMarkdown 独立渲染。
const markdown = new Marked()
const tags =
  'h1 h2 h3 h4 h5 h6 p br hr blockquote ul ol li a em strong b i u del s span sup sub pre code table thead tbody tfoot tr th td caption'.split(
    ' ',
  )

export function renderMarkdown(source: string) {
  const html = markdown.parse(source, { async: false })
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: tags,
    ALLOWED_ATTR: ['class', 'href', 'title', 'align', 'start', 'colspan', 'rowspan', 'scope'],
    ALLOW_DATA_ATTR: false,
  })
    .replaceAll('<table>', '<div class="table-container"><table>')
    .replaceAll('</table>', '</table></div>')
}
