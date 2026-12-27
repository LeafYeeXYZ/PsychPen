import {
  BookOpen,
  ShieldCheck,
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
import { limited, type Sharing } from '../../agent/prompt'
import { useAnalysisState } from '../../hooks/useAnalysis'
import { useAssistant } from '../../hooks/useAssistant'
import { useData } from '../../hooks/useData'
import { usePlotRequest } from '../../hooks/usePlotRequest'
import { useStates } from '../../hooks/useStates'
import { ConfigAI } from './ConfigAI'
import { ContextPreview } from './ContextPreview'
import { Messages } from './Messages'
import type { Pending } from './ToolCall'
import { describeUsage, type ConversationUsage } from './usage'

interface Props {
  sharing: Sharing
  onShare: (s: Sharing) => void
  pending?: Pending
  close: () => void
  input: string
  setInput: (text: string) => void
  loading: boolean
  status: string
  messages: Message[]
  setMessages: (messages: Message[]) => void
  onSubmit: () => Promise<void>
  onCancel: () => void
  usage?: ConversationUsage
  onClear: () => void
}

export function Chat({
  sharing,
  onShare,
  pending,
  close,
  input,
  setInput,
  loading,
  status,
  messages,
  setMessages,
  onSubmit,
  onCancel,
  usage,
  onClear,
}: Props) {
  const configured = useAssistant((s) => s.ai !== null)
  const hasData = useData((s) => Boolean(s.data))
  const hasReport = useAnalysisState((s) => Boolean(s.report))
  const currentPlot = usePlotRequest((s) => s.current?.page)
  const numeric = useData((s) => s.dataCols.find((c) => c.type === '等距或等比数据')?.name)
  const drawing = usePlotRequest((s) => Boolean(s.pending))
  const disabled = useStates((s) => s.disabled) || drawing
  const [preview, setPreview] = useState(false)
  const [editing, setEditing] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const privateMode = limited(sharing)
  const suggestions = [
    ...(hasReport && !privateMode
      ? [
          {
            title: '解读当前报告',
            message: '请读取并解释当前统计报告，说明样本量、主要结果和解读时应注意的限制。',
            icon: BookOpen,
          },
        ]
      : []),
    ...(currentPlot && !privateMode
      ? [
          {
            title: '调整当前图表',
            message: '请查看当前「' + currentPlot + '」的绘图参数，并告诉我可以怎样调整。',
            icon: ChartNoAxesCombined,
          },
        ]
      : []),
    { title: '功能介绍', message: '你能为我做什么？', icon: BotMessageSquare },
    ...(numeric && !privateMode
      ? [
          {
            title: '筛选数据',
            message: '请帮我筛选出「' + numeric + '」在三个标准差以内的数据。',
            icon: Filter,
          },
          {
            title: '绘制箱线图',
            message: '请先对「' + numeric + '」做描述统计，再绘制箱线图。',
            icon: ChartNoAxesCombined,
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
    ...(privateMode
      ? []
      : hasData
        ? [{ title: '导出数据', message: '帮我将当前数据导出为 Excel 工作簿。', icon: Download }]
        : [
            {
              title: '打开示例',
              message: '请打开示例数据，并介绍其中的变量。',
              icon: BotMessageSquare,
            },
            {
              title: '换算 P 值',
              message: '双尾 t 检验，t = 2.3，自由度 30，P 值是多少？',
              icon: ChartNoAxesCombined,
            },
          ]),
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
  if (!configured || editing)
    return (
      <div className="agent-config mx-auto">
        {configured && (
          <button className="agent-small bd mb-4" onClick={() => setEditing(false)}>
            返回对话
          </button>
        )}
        <ConfigAI onSaved={() => setEditing(false)} />
      </div>
    )
  const stats = messages.length > 0 && usage && describeUsage(usage)
  return (
    <div className="agent-chat">
      {preview && (
        <ContextPreview
          input={input}
          messages={messages}
          sharing={sharing}
          apply={onShare}
          close={() => setPreview(false)}
        />
      )}
      {privateMode && (
        <p className="sheet-warning">限量分享中 · 仅按已选摘要与对话回答，工具已关闭</p>
      )}
      {messages.length === 0 ? (
        <div className="agent-intro">
          <BotMessageSquare size={38} strokeWidth={1.4} />
          <h2>{hasData ? '想了解这份数据的什么？' : '想了解哪种统计方法？'}</h2>
          <p>
            {privateMode
              ? '我可以根据你选择的摘要解释方法。请在发送前核对问题中是否含有敏感信息。'
              : hasData
                ? '我可以帮你整理变量、绘图、运行分析和解读统计结果。修改数据或导出文件前，会请你确认。'
                : '可以直接换算 P 值、演示分布或提问。要分析自己的数据，请先到数据页导入文件或打开示例。'}
          </p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2" aria-label="示例问题">
            {suggestions.map(({ title, message, icon: Icon }) => (
              <li key={title}>
                <button className="bd bg agent-small" title={message} onClick={() => edit(message)}>
                  <Icon size={14} />
                  {title}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Messages
          pending={pending}
          close={close}
          messages={messages}
          status={status}
          loading={loading}
          onUndo={undo}
        />
      )}
      <div className="agent-compose bd bg">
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
        <div className="agent-toolbar">
          {stats && (
            <div className="agent-usage">
              <span>上下文 {stats.input}</span>
              {stats.cache && <span>{stats.cache}</span>}
            </div>
          )}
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
          <button
            className="bd agent-small"
            disabled={loading}
            onClick={() => setPreview(true)}
            aria-haspopup="dialog"
          >
            <ShieldCheck size={14} />
            发送预览
          </button>
          <button className="bd agent-small" disabled={loading} onClick={() => setEditing(true)}>
            <Settings2 size={14} />
            设置
          </button>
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
        </div>
      </div>
    </div>
  )
}
