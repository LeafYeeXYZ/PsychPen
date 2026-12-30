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
import { useText } from '../../hooks/useLanguage'
import { usePlotRequest } from '../../hooks/usePlotRequest'
import { useStates } from '../../hooks/useStates'
import { menuName } from '../../lib/menu'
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
  const tr = useText()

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
            title: tr('解读当前报告', 'Explain this report'),
            message: tr(
              '请解释当前报告的样本量、主要结果和影响解读的异常',
              'Explain the sample, main findings and any issues affecting this result.',
            ),
            icon: BookOpen,
          },
        ]
      : []),
    ...(currentPlot && !privateMode
      ? [
          {
            title: tr('调整当前图表', 'Adjust the plot'),
            message: tr(
              '请查看当前「{0}」的绘图参数，并告诉我可以怎样调整',
              'Read the settings for “{0}” and suggest adjustments.',
              menuName(currentPlot),
            ),
            icon: ChartNoAxesCombined,
          },
        ]
      : []),
    {
      title: tr('功能介绍', 'What can I do?'),
      message: tr('你能为我做什么', 'How can you help me?'),
      icon: BotMessageSquare,
    },
    ...(numeric && !privateMode
      ? [
          {
            title: tr('筛选数据', 'Filter rows'),
            message: tr(
              '请帮我筛选出「{0}」在三个标准差以内的数据',
              'Keep rows where “{0}” is within three standard deviations of the mean.',
              numeric,
            ),
            icon: Filter,
          },
          {
            title: tr('绘制箱线图', 'Draw a box plot'),
            message: tr(
              '请先对「{0}」做描述统计，再绘制箱线图',
              'Summarize “{0}” and draw its box plot.',
              numeric,
            ),
            icon: ChartNoAxesCombined,
          },
          {
            title: tr('单样本 t 检验', 'One-sample t-test'),
            message: tr(
              '请对「{0}」进行单样本 t 检验',
              'Run a one-sample t test on “{0}”.',
              numeric,
            ),
            icon: ChartNoAxesCombined,
          },
        ]
      : []),
    {
      title: tr('讲解概念', 'Explain a concept'),
      message: tr('请问什么是最小二乘法', 'What is least squares?'),
      icon: BookOpen,
    },
    {
      title: tr('分布演示', 'Distribution demo'),
      message: tr('我想体验 t 分布动态演示', 'Show me the t distribution simulation.'),
      icon: Waypoints,
    },
    ...(privateMode
      ? []
      : hasData
        ? [
            {
              title: tr('导出数据', 'Export data'),
              message: tr('帮我将当前数据导出为 Excel 工作簿', 'Export the current data to Excel.'),
              icon: Download,
            },
          ]
        : [
            {
              title: tr('打开公开数据集', 'Open public dataset'),
              message: tr(
                '请打开大五人格量表（bfi）并介绍其中的变量',
                'Open the Big Five personality dataset (bfi) and describe its variables.',
              ),
              icon: BotMessageSquare,
            },
            {
              title: tr('换算 P 值', 'Calculate a p value'),
              message: tr(
                '双尾 t 检验，t = 2.3，自由度 30，P 值是多少',
                'What is the two-tailed p value for t = 2.3 with 30 degrees of freedom?',
              ),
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
            {tr('返回对话', 'Back to chat')}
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
        <p className="sheet-warning">
          {tr(
            '限量分享中 · 仅按已选摘要与对话回答，工具已关闭',
            'Limited sharing · Selected summaries and chat only · Tools off',
          )}
        </p>
      )}
      {messages.length === 0 ? (
        <div className="agent-intro">
          <BotMessageSquare size={38} strokeWidth={1.4} />
          <h2>
            {hasData
              ? tr('想了解这份数据的什么', 'What would you like to learn from these data?')
              : tr('想了解哪种统计方法', 'Which method would you like to explore?')}
          </h2>
          <p>
            {privateMode
              ? tr(
                  '可根据所选摘要解释统计方法',
                  'Ask about a method using the summaries you selected.',
                )
              : hasData
                ? tr(
                    '我可以帮你整理变量、绘图、运行分析和解读统计结果。修改数据或导出文件前，会请你确认',
                    'Prepare variables, draw plots, analyze data or interpret results. Data changes and exports require confirmation.',
                  )
                : tr(
                    '可以直接换算 P 值、演示分布或提问。要分析数据，请先导入文件或打开公开数据集',
                    'Calculate p values, explore distributions or ask a question. Import a file or open a public dataset to analyze data.',
                  )}
          </p>
          <ul
            className="mt-3 flex flex-wrap justify-center gap-2"
            aria-label={tr('建议问题', 'Suggested questions')}
          >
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
          aria-label={tr('聊天消息', 'Chat messages')}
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
          placeholder={tr('按 Shift + Enter 发送消息', 'Shift + Enter to send')}
        />
        <div className="agent-toolbar">
          {stats && (
            <div className="agent-usage">
              <span>
                {tr('上下文', 'Context')} {stats.input}
              </span>
              {stats.cache && <span>{stats.cache}</span>}
            </div>
          )}
          {messages.length > 0 && (
            <button
              disabled={loading}
              className="agent-small agent-clear"
              aria-label={tr('清空对话', 'Clear conversation')}
              title={tr('清空对话', 'Clear conversation')}
              onClick={onClear}
            >
              <Trash2 size={14} />
              <span>{tr('清空对话', 'Clear conversation')}</span>
            </button>
          )}
          <button
            className="bd agent-small"
            disabled={loading}
            onClick={() => setPreview(true)}
            aria-haspopup="dialog"
          >
            <ShieldCheck size={14} />
            {tr('发送预览', 'Preview request')}
          </button>
          <button className="bd agent-small" disabled={loading} onClick={() => setEditing(true)}>
            <Settings2 size={14} />
            {tr('设置', 'Settings')}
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
                {tr('停止', 'Stop')}
              </>
            ) : (
              <>
                <Send size={13} />
                {tr('发送', 'Send')}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
