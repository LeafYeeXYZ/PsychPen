import { ArrowDown, ChartNoAxesCombined, Copy, Undo2, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { Message } from '../../agent/completion'
import { useStates } from '../../hooks/useStates'
import { renderMarkdown } from '../../lib/markdown'
import { Result } from '../widgets/Result'
import { ToolCall } from './ToolCall'

interface Props {
  messages: Message[]
  showLoading: boolean
  loading: boolean
  onUndo: () => void
}

export function Messages({ messages, showLoading, loading, onUndo }: Props) {
  const api = useStates((s) => s.messageApi)
  const ref = useRef<HTMLDivElement>(null)
  const [atEnd, setAtEnd] = useState(true)
  const last = messages.at(-1)
  useEffect(() => {
    const view = ref.current
    if (!view || !(atEnd || last?.role === 'user')) return
    view.scrollTo({ top: view.scrollHeight, behavior: 'instant' })
  }, [last, atEnd])

  function copy(text: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => api?.success('已复制到剪贴板'))
      .catch(() => api?.error('复制失败，请检查剪贴板权限'))
  }
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={ref}
        role="log"
        aria-label="对话记录"
        className="agent-log"
        onScroll={(event) => {
          const view = event.currentTarget
          setAtEnd(view.scrollHeight - view.scrollTop - view.clientHeight < 36)
        }}
      >
        {messages.map((message) => {
          const user = message.role === 'user'
          const result = message.role === 'tool'
          const raw = typeof message.content === 'string' ? message.content : ''
          if (result && !raw.startsWith('##### 统计结果')) return null
          const thinking = !user && raw.startsWith('__think__')
          const text = thinking ? raw.slice('__think__'.length) : raw
          const calls = message.role === 'assistant' ? message.tool_calls : undefined
          return (
            <article key={message.id} className="agent-entry" data-user={user}>
              <div className="agent-author">
                {user ? <UserRound size={14} /> : <ChartNoAxesCombined size={14} />}
                {user ? '你' : result ? '统计结果' : thinking ? '正在思考…' : 'PsychPen'}
              </div>
              {result ? (
                <div className="agent-report">
                  <Result result={text} fitHeight />
                </div>
              ) : user ? (
                <p className="agent-question bd">{text}</p>
              ) : (
                text && (
                  <div
                    className="markdown"
                    dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }}
                  />
                )
              )}
              {calls?.map((call) => (
                <div key={call.id} className="agent-tool bd" inert={loading}>
                  <ToolCall toolCall={call} />
                </div>
              ))}
              {!user && text && !thinking && (
                <div className="flex flex-wrap gap-2">
                  <button
                    className="agent-small"
                    onClick={() => copy(text)}
                    disabled={loading && last === message}
                  >
                    <Copy size={13} />
                    {result ? '复制结果 Markdown' : '复制'}
                  </button>
                  {!loading && last === message && (
                    <button
                      className="agent-small"
                      onClick={onUndo}
                      title="移除这一轮对话并重新编辑问题"
                    >
                      <Undo2 size={13} />
                      重新编辑
                    </button>
                  )}
                </div>
              )}
            </article>
          )
        })}
        {showLoading && (
          <p role="status" className="agent-hint">
            正在等待回复…
          </p>
        )}
      </div>
      {!atEnd && (
        <button
          className="bd bg agent-small absolute right-3 bottom-1 shadow-sm"
          aria-label="滚动到最新消息"
          onClick={() => setAtEnd(true)}
        >
          <ArrowDown size={15} />
        </button>
      )}
    </div>
  )
}
