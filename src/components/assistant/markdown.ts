import { defaultUrlTransform, type HtmlOptions } from '@pierre/words/html'

// 聊天只允许无属性的排版标签。公式 SVG 由 Words 生成，消息中的图片不发起网络请求。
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
    // Maple Mono 的点和空格各占 1ch，另给编号留足位数，包括从 99 跨到 100 的情况。
    const last = list.start + list.children.length - 1
    list.style.paddingInlineStart = String(last).length + 2.5 + 'ch'
  }
  for (const link of root.querySelectorAll('a[href]:not([href^="#"])')) {
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  }
  // 流式渲染器仍需要原有节点结构。定稿后才给宽公式单独的横向滚动区域。
  if (root.hasAttribute('data-streaming')) return
  for (const svg of root.querySelectorAll<SVGSVGElement>('svg[data-markdown^="math"]')) {
    const wrapper = document.createElement(svg.dataset.markdown === 'math' ? 'span' : 'div')
    wrapper.className = 'agent-equation'
    svg.replaceWith(wrapper)
    wrapper.append(svg)
  }
}
