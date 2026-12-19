import {
  BookOpen,
  BotMessageSquare,
  ChartNoAxesCombined,
  Download,
  Filter,
  Send,
  Settings2,
  Square,
  Trash2,
  Waypoints,
} from 'lucide-react'
import { useRef, useState } from 'react'

import type { Message } from '../../agent/completion'
import { useAssistant } from '../../hooks/useAssistant'
import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { ConfigAI } from './ConfigAI'
import { Messages } from './Messages'

interface Props {
  input: string
  setInput: (text: string) => void
  loading: boolean
  showLoading: boolean
  messages: Message[]
  setMessages: (messages: Message[]) => void
  onSubmit: () => Promise<void>
  onCancel: () => void
  tokens: number
  onClear: () => void
}

export function Chat({
  input,
  setInput,
  loading,
  showLoading,
  messages,
  setMessages,
  onSubmit,
  onCancel,
  tokens,
  onClear,
}: Props) {
  const ai = useAssistant((s) => s.ai)
  const hasData = useData((s) => Boolean(s.data))
  const numeric = useData((s) => s.dataCols.find((c) => c.type === '等距或等比数据')?.name)
  const disabled = useStates((s) => s.disabled)
  const [editing, setEditing] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const suggestions = [
    { title: '功能介绍', message: '你能为我做什么？', icon: BotMessageSquare },
    ...(numeric
      ? [
          {
            title: '筛选数据',
            message: '请帮我筛选出「' + numeric + '」在三个标准差以内的数据。',
            icon: Filter,
          },
          {
            title: '单样本 t 检验',
            message: '请对「' + numeric + '」进行单样本 t 检验。',
            icon: ChartNoAxesCombined,
          },
        ]
      : []),
    { title: '讲解概念', message: '请问什么是最小二乘法？', icon: BookOpen },
    { title: '分布演示', message: '我想体验 t 分布动态演示。', icon: Waypoints },
    { title: '导出数据', message: '帮我将当前数据导出为 Excel 工作簿。', icon: Download },
  ]
  function edit(text: string) {
    setInput(text)
    textarea.current?.focus()
  }
  function undo() {
    const index = messages.findLastIndex((m) => m.role === 'user')
    const content = messages[index]?.content
    if (index < 0 || typeof content !== 'string') return
    setMessages(messages.slice(0, index))
    edit(content)
  }
  if (!ai || editing)
    return (
      <div className="mx-auto max-w-lg">
        {ai && (
          <button className="agent-small bd mb-4" onClick={() => setEditing(false)}>
            返回对话
          </button>
        )}
        <ConfigAI onSaved={() => setEditing(false)} />
      </div>
    )
  const usage = tokens > 0 ? ' · ' + tokens + ' tokens' : ''
  return (
    <div className="agent-chat">
      {messages.length === 0 ? (
        <div className="agent-intro">
          <BotMessageSquare size={38} strokeWidth={1.4} />
          <h2>{hasData ? '想了解这份数据的什么？' : '先打开一份数据'}</h2>
          <p>
            {hasData
              ? '我可以帮你整理变量、运行检验和解读统计结果。修改数据或导出文件前，会请你确认。'
              : '请在数据页导入文件或打开示例数据，再来这里提问。'}
          </p>
          {hasData && (
            <ul className="mt-3 flex flex-wrap justify-center gap-2" aria-label="示例问题">
              {suggestions.map(({ title, message, icon: Icon }) => (
                <li key={title}>
                  <button
                    className="bd bg agent-small"
                    title={message}
                    onClick={() => edit(message)}
                  >
                    <Icon size={14} />
                    {title}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <Messages messages={messages} showLoading={showLoading} loading={loading} onUndo={undo} />
      )}
      <div className={hasData ? 'agent-compose bd bg' : 'agent-compose'}>
        {hasData && (
          <textarea
            aria-label="聊天消息"
            autoComplete="off"
            ref={textarea}
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={disabled || loading}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void onSubmit()
              }
            }}
            placeholder="按 Shift + Enter 发送消息"
          />
        )}
        <div className="agent-toolbar">
          <span className="agent-hint agent-model" title={ai.model + usage + ' · ' + ai.endpoint}>
            <span className="truncate">{ai.model}</span>
            {usage && <span>{usage}</span>}
          </span>
          {messages.length > 0 && (
            <button
              disabled={loading}
              className="agent-small agent-clear"
              aria-label="清空对话"
              title="清空对话"
              onClick={onClear}
            >
              <Trash2 size={14} />
              <span>清空对话</span>
            </button>
          )}
          <button className="bd agent-small" disabled={loading} onClick={() => setEditing(true)}>
            <Settings2 size={14} />
            设置
          </button>
          {hasData && (
            <button
              className="bd agent-small agent-send"
              disabled={!loading && (!input.trim() || disabled)}
              onClick={() => {
                if (loading) onCancel()
                else void onSubmit()
              }}
            >
              {loading ? (
                <>
                  <Square size={13} />
                  停止
                </>
              ) : (
                <>
                  <Send size={13} />
                  发送
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
