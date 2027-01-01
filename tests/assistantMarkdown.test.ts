import { createHtmlRenderer } from '@pierre/words/html'
import { describe, expect, it } from 'vite-plus/test'

import { highlight } from '../src/components/assistant/highlight'
import { chatMarkdownOptions, highlightedLanguage } from '../src/components/assistant/markdown'

function render(content: string, idPrefix = 'message-') {
  const renderer = createHtmlRenderer({ ...chatMarkdownOptions, idPrefix })
  try {
    return renderer.render(content, false).html
  } finally {
    renderer.dispose()
  }
}

describe('助手消息的 Markdown', () => {
  it('保留跨位数的起始序号、嵌套列表和紧邻汉字的强调', () => {
    const html = render(
      '99. **均值**和方差\n100. **信度（量表）**检验\n     1. 子量表\n     2. 总量表',
    )
    expect(html).toContain('start="99"')
    expect(html.match(/<ol\b/g)).toHaveLength(2)
    expect(html.match(/<li\b/g)).toHaveLength(4)
    expect(html).toMatch(/<strong[^>]*>信度（量表）<\/strong>检验/)
  })

  it('行内和独立公式保留原始表达式供辅助技术读取', () => {
    const html = render('效应量 $d$ 的计算公式\n\n$$\nd = \\frac{\\bar{x} - \\mu}{s}\n$$')
    expect(html).toContain('data-markdown="math"')
    expect(html).toContain('aria-label="d"')
    expect(html).toContain('data-markdown="math-display"')
    expect(html).toContain('aria-label="d = \\frac{\\bar{x} - \\mu}{s}')
    expect(html.match(/role="img"/g)).toHaveLength(2)
  })

  it('流式代码和定稿的 Mermaid 都保留原始图表内容，普通代码不会被识别成图', () => {
    const renderer = createHtmlRenderer(chatMarkdownOptions)
    try {
      const prefix = '~~~mermaid\nflowchart TD\nA[前测] --> B'
      expect(renderer.render(prefix, true, true).html).toContain('data-language="mermaid"')
      const html = renderer.render(prefix + '[后测]\n~~~\n\n~~~r\nmean(x)\n~~~', false).html
      expect(html.match(/data-language="mermaid"/g)).toHaveLength(1)
      expect(html).toContain('A[前测] --&gt; B[后测]')
      expect(html).toContain('data-language="r"')
      expect(html).toContain('mean(x)')
    } finally {
      renderer.dispose()
    }
  })

  it('只高亮 JavaScript、TypeScript、Markdown、R、Python 及其别名', () => {
    for (const [language, alias, source] of [
      ['javascript', 'js', 'const x = 1'],
      ['typescript', 'ts', 'const x: number = 1'],
      ['markdown', 'md', '# Heading'],
      ['r', 'rscript', 'mean(x)'],
      ['python', 'py', 'print(x)'],
    ]) {
      expect(language).toMatch(highlightedLanguage)
      expect(alias).toMatch(highlightedLanguage)
      const html = highlight(source, language)
      expect(html).toContain('<span style=')
      expect(html).not.toMatch(/<(?:pre|code)\b/)
      expect(highlight(source, alias)).toBe(html)
    }
    for (const language of ['sql', 'stata', 'text', 'mermaid', 'mojo', 'actionscript', 'unknown'])
      expect(language).not.toMatch(highlightedLanguage)
  })

  it('代码里的 HTML 保持转义', () => {
    const html = highlight('const x = "</code><script>run()</script>"', 'js')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toMatch(/<\/?(?:code|script)\b/)
  })

  it('同名脚注只链接到各自的消息', () => {
    const content = '说明[^a]\n\n[^a]: 指标含义'
    for (const id of ['first-', 'second-']) {
      const html = render(content, id)
      const ref = html.match(/href="#([^"]+)"/)?.[1]
      expect(ref?.startsWith(id)).toBe(true)
      expect(html).toContain('id="' + ref + '"')
    }
  })

  it('保留统计比较符号和安全链接，拒绝外部图片、主动内容和原始 SVG', () => {
    const html = render(
      [
        '*p* < .05，x<sub style="color:red" onclick="run()">1</sub>',
        '[参考](https://example.org/) [非法](javascript:run)',
        '![图片](https://example.org/photo.png)',
        '<img src="/asset.png"><svg onload="run()"></svg>',
        '<iframe src="https://example.org/"></iframe>',
        '<script>run()</script>',
      ].join('\n\n'),
    )
    expect(html).toContain('&lt; .05')
    expect(html).toContain('<sub>1</sub>')
    expect(html).toContain('href="https://example.org/"')
    expect(html).not.toMatch(/<(?:svg|img|iframe|script)\b|javascript:|\b(?:src|style|onclick)=/)
  })
})
