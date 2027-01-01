import { defaultUrlTransform, type HtmlOptions } from '@pierre/words/html'

export const highlightedLanguage =
  /^(?:[cm]?js|javascript|[cm]?ts|typescript|md|markdown|r|rscript|py|python)$/

// Allow generated math SVGs while preventing message images from making network requests.
export const chatMarkdownOptions: HtmlOptions = {
  cjk: true,
  math: true,
  controls: false,
  lineNumbers: false,
  allowedHtml: { br: [], sub: [], sup: [], kbd: [], mark: [] },
  urlTransform: (url, attribute) => (attribute === 'href' ? defaultUrlTransform(url) : undefined),
}

export function formatMessage(root: HTMLElement) {
  for (const list of root.querySelectorAll('ol')) {
    // The final list marker may need more digits than the first, plus a period and a space.
    const last = list.start + list.children.length - 1
    list.style.paddingInlineStart = String(last).length + 2.5 + 'ch'
  }
  for (const link of root.querySelectorAll('a[href]:not([href^="#"])')) {
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  }
  // The streaming renderer still relies on the original equation nodes and their parents.
  if (root.hasAttribute('data-streaming')) return
  for (const svg of root.querySelectorAll<SVGSVGElement>('svg[data-markdown^="math"]')) {
    const wrapper = document.createElement(svg.dataset.markdown === 'math' ? 'span' : 'div')
    wrapper.className = 'agent-equation'
    svg.replaceWith(wrapper)
    wrapper.append(svg)
  }
}
