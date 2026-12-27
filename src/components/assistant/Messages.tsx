import { ArrowDown, ChartNoAxesCombined, Copy, Undo2, UserRound } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

import type { Message } from '../../agent/completion'
import { showAnalysis } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useNav } from '../../hooks/useNav'
import { requestPlot } from '../../hooks/usePlotRequest'
import { useStates } from '../../hooks/useStates'
import { uiText } from '../../lib/uiText'
import type { ToolDisplay } from '../../tools/executeTool'
import { Activity } from '../widgets/Activity'
import { Result } from '../widgets/Result'
import { ChatMarkdown } from './ChatMarkdown'
import { Sources } from './Sources'
import { ToolCall, ActionPreview, type Pending } from './ToolCall'

const compactionHints = {
  model: '已用当前模型压缩较早对话，完整记录仍可在这里查看',
  fallback: '模型压缩未成功，已改用本地摘录。完整记录仍可在这里查看',
  default: '已压缩较早对话，完整记录仍可在这里查看',
}

interface Props {
  pending?: Pending
  close: () => void
  messages: Message[]
  status: string
  loading: boolean
  onUndo: () => void
}

export function Messages({ messages, status, loading, onUndo, pending, close }: Props) {
  const [drawing, setDrawing] = useState<{ display: ToolDisplay; controller: AbortController }>()
  const revision = useData((s) => s.revision)
  const currentPage = useNav((s) => s.currentPageInfo())
  const api = useStates((s) => s.messageApi)
  const ref = useRef<HTMLDivElement>(null)
  const entries = useRef<HTMLDivElement>(null)
  const [atEnd, setAtEnd] = useState(true)
  const last = messages.at(-1)
  const scrollToEnd = useCallback(() => {
    const view = ref.current
    if (view) view.scrollTop = view.scrollHeight
  }, [])
  useLayoutEffect(() => {
    if (pending || last?.role === 'user') scrollToEnd()
  }, [last, pending, scrollToEnd])

  // 报告 iframe 及公式可能稍后才排版完成。跟随最新消息时保持确认按钮可见。
  const followEnd = useEffectEvent(() => {
    if (atEnd) scrollToEnd()
  })
  useEffect(() => {
    if (!entries.current || !ref.current) return
    const observer = new ResizeObserver(followEnd)
    observer.observe(entries.current)
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => () => drawing?.controller.abort(), [drawing])
  async function revisit(display: ToolDisplay) {
    if (drawing?.display === display) {
      drawing.controller.abort()
      return
    }
    if (!display.plot || useData.getState().revision !== display.revision) return
    const controller = new AbortController()
    setDrawing({ display, controller })
    try {
      await requestPlot(display.plot.page, display.plot.values, controller.signal)
      close()
    } catch (error) {
      if (!controller.signal.aborted)
        api?.error(error instanceof Error ? error.message : '重绘失败')
    } finally {
      setDrawing(undefined)
    }
  }
  function copy(text: string) {
    if (!navigator.clipboard) {
      api?.error('剪贴板不可用，请手动复制')
      return
    }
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
        <div ref={entries} className="agent-entries">
          {messages.map((message, index) => {
            const user = message.role === 'user'
            const result = message.role === 'tool'
            const raw = typeof message.content === 'string' ? message.content : ''
            const display = message.display
            if (message.role === 'assistant' && !raw && message.tool_calls?.length) return null
            const report = display?.kind === 'report'
            const analysis = display?.analysis
            const stale = (report || display?.plot !== undefined) && display.revision !== revision
            const visible = display?.page === currentPage
            const utility = display?.kind === 'utility'
            const thinking = !user && raw.startsWith('__think__')
            const text = thinking ? raw.slice('__think__'.length) : raw
            return (
              <article key={message.id} className="agent-entry" data-user={user}>
                {message.compaction && (
                  <p className="agent-hint">
                    {compactionHints[message.compaction.method ?? 'default']}
                  </p>
                )}
                <div className="agent-author">
                  {user ? <UserRound size={14} /> : <ChartNoAxesCombined size={14} />}
                  {user ? (
                    '你'
                  ) : result ? (
                    display?.label
                  ) : thinking ? (
                    loading && last === message && !status ? (
                      <Activity label="正在思考" variant="inline" />
                    ) : (
                      '思考过程'
                    )
                  ) : (
                    'PsychPen'
                  )}
                  {report && display.reportNumber && <span> · R{display.reportNumber}</span>}
                </div>
                {report ? (
                  <div className="agent-report">
                    <Result result={text} fitHeight />
                  </div>
                ) : result && !utility ? (
                  <div className="agent-tool bd grid gap-2">
                    {display?.preview && <ActionPreview preview={display.preview} />}
                    <p role={display?.kind === 'error' ? 'alert' : undefined}>
                      {uiText(
                        display?.summary ??
                          (display?.kind === 'workspace' ? text.split('。')[0] : text),
                      )}
                    </p>
                  </div>
                ) : text ? (
                  <ChatMarkdown
                    content={text}
                    user={user}
                    streaming={loading && last === message && message.role === 'assistant'}
                  />
                ) : null}
                {message.role === 'assistant' && !thinking && !(loading && last === message) && (
                  <Sources messages={messages} index={index} revision={revision} />
                )}
                {stale && <p className="agent-hint">数据已变更，以上为变更前的结果</p>}
                {message.excerpt !== undefined && (
                  <p className="agent-hint">
                    {report
                      ? '这里显示完整报告，发送给模型时已截短'
                      : '本次结果过长，发给模型时已省略正文'}
                  </p>
                )}
                {display?.detached && (
                  <p className="agent-hint">
                    计算期间工作区已变更，报告仅保存在对话中。后续操作已停止
                  </p>
                )}
                {!user && text && !thinking && (
                  <div className="flex flex-wrap gap-2">
                    {analysis && !stale && (
                      <button
                        className="agent-small bd"
                        disabled={loading || Boolean(drawing)}
                        onClick={() => {
                          if (useData.getState().revision !== display.revision) return
                          const record = useData
                            .getState()
                            .records.find((e) => e.id === analysis.recordId)
                          showAnalysis({ ...analysis, tables: record?.tables })
                          close()
                        }}
                      >
                        在统计页查看
                      </button>
                    )}
                    {display?.plot !== undefined && !stale && (
                      <button
                        className="agent-small bd"
                        disabled={loading || Boolean(drawing && drawing.display !== display)}
                        onClick={() => void revisit(display)}
                      >
                        {drawing?.display === display ? (
                          <Activity variant="inline" label="取消重绘" />
                        ) : (
                          '重新查看图表'
                        )}
                      </button>
                    )}
                    {visible && (
                      <button className="agent-small bd" onClick={close}>
                        查看当前工作区
                      </button>
                    )}
                    {(!result || report || utility) && (
                      <button
                        className="agent-small"
                        onClick={() => copy(text)}
                        disabled={loading && last === message}
                      >
                        <Copy size={13} />
                        {report ? '复制结果 Markdown' : '复制'}
                      </button>
                    )}
                    {!loading && last === message && (
                      <button
                        className="agent-small"
                        onClick={onUndo}
                        title="移除这一轮对话并重新编辑问题，已执行的数据操作会保留"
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
          {pending && <ToolCall pending={pending} />}
          {status && !pending && <Activity label={status.replace(/…$/, '')} variant="message" />}
        </div>
      </div>
      {!atEnd && (
        <button
          className="bd bg agent-small absolute right-(--agent-inset) bottom-2 shadow-sm"
          aria-label="滚动到最新消息"
          onClick={scrollToEnd}
        >
          <ArrowDown size={15} />
        </button>
      )}
    </div>
  )
}
