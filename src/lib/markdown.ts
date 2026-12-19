import DOMPurify from 'dompurify'
import { Marked } from 'marked'
import katex from 'marked-katex-extension'

import '../styles/markdown.css'

const markdown = new Marked(
  katex({ output: 'mathml', throwOnError: false, trust: false, maxSize: 20, maxExpand: 500 }),
)
export function renderMarkdown(source: string) {
  const html = markdown.parse(source, { async: false })
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: [
      'script',
      'template',
      'iframe',
      'style',
      'form',
      'input',
      'object',
      'embed',
      'img',
      'video',
      'audio',
      'source',
      'svg',
      'link',
      'meta',
      'base',
    ],
    ADD_FORBID_CONTENTS: ['annotation', 'annotation-xml'],
    FORBID_ATTR: [
      'src',
      'srcset',
      'srcdoc',
      'background',
      'style',
      'ping',
      'autofocus',
      'formaction',
      'action',
      'name',
      'id',
    ],
  })
    .replaceAll('<table>', '<div class="table-container"><table>')
    .replaceAll('</table>', '</table></div>')
}
