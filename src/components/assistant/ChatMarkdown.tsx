import { createDomRenderer } from '@pierre/words/html'
import { useEffect, useId, useLayoutEffect, useRef } from 'react'

import { renderMermaid } from '../widgets/mermaid'
import { chatMarkdownOptions, formatMessage } from './markdown'

import '../../styles/markdown.css'

interface Props {
  content: string
  user: boolean
  streaming: boolean
}

export function ChatMarkdown({ content, user, streaming }: Props) {
  const idPrefix = useId()
  const root = useRef<HTMLDivElement>(null)
  const stream = useRef<ReturnType<typeof createDomRenderer> | null>(null)

  useLayoutEffect(() => {
    if (!root.current) return
    if (!stream.current) {
      stream.current = createDomRenderer(root.current, { ...chatMarkdownOptions, idPrefix })
      stream.current.connect()
    }
    stream.current.update(content, streaming, streaming)
    formatMessage(root.current)
    // 仅含外部图片等被过滤内容的提问仍显示原文，不加载外部资源。
    if (user && !root.current.textContent?.trim() && !root.current.querySelector('svg, hr')) {
      const text = document.createElement('p')
      text.textContent = content
      root.current.replaceChildren(text)
    }
    // 历史消息只保留成品 DOM，不为每条消息长期保留增量解析器。
    if (!streaming) {
      stream.current.disconnect()
      stream.current = null
    }
  }, [content, idPrefix, streaming, user])

  useLayoutEffect(
    () => () => {
      stream.current?.disconnect()
      stream.current = null
    },
    [],
  )

  useEffect(() => {
    const element = root.current
    if (!element || streaming || !/```|~~~/.test(content)) return
    const controller = new AbortController()
    const { signal } = controller
    // 消息定稿后再替换代码块，避免未闭合的图表报错或与流式更新争用同一节点。
    for (const block of element.querySelectorAll<HTMLElement>('[data-markdown="code-block"]')) {
      const code = block.querySelector('pre > code')
      const language = block.dataset.language?.toLowerCase()
      if (!code || !language || language === 'text') continue
      const source = code.textContent ?? ''
      if (language === 'mermaid') {
        void renderMermaid(block, source, signal)
        continue
      }
      void import('./highlight')
        .then(({ highlighter }) => {
          if (signal.aborted) return
          const html = highlighter.highlight({
            code: source,
            language,
            meta: '',
            isIncomplete: false,
          })
          if (html) code.innerHTML = html
        })
        .catch(() => {
          // 无法加载高亮器时保留原始代码。
        })
    }
    return () => controller.abort()
  }, [content, streaming])

  return <div ref={root} className={user ? 'markdown agent-question bd' : 'markdown w-full'} />
}
