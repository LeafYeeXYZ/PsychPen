import { ArrowDown, ChartNoAxesCombined, Copy, Undo2, UserRound } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

import type { Message } from '../../agent/completion'
import { showAnalysis } from '../../hooks/useAnalysis'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useNav } from '../../hooks/useNav'
import { requestPlot } from '../../hooks/usePlotRequest'
import { uiText } from '../../lib/uiText'
import type { ToolDisplay } from '../../tools/executeTool'
import { notify } from '../controls/notify'
import { Activity } from '../widgets/Activity'
import { Result } from '../widgets/Result'
import { ChatMarkdown } from './ChatMarkdown'
import { Sources } from './Sources'
import { ToolCall, ActionPreview, type Pending } from './ToolCall'

interface Props {
  pending?: Pending
  close: () => void
  messages: Message[]
  status: string
  loading: boolean
  onUndo: () => void
}

export function Messages({ messages, status, loading, onUndo, pending, close }: Props) {
  const tr = useText()
  const compactionHints = {
    model: tr('较早对话已由当前模型摘要', 'Earlier chat summarized by this model'),
    fallback: tr('已改用本地摘录', 'Using local excerpts for earlier messages'),
    default: tr('较早对话已摘要', 'Earlier messages summarized'),
  }

  const [drawing, setDrawing] = useState<{ display: ToolDisplay; controller: AbortController }>()
  const revision = useData((s) => s.revision)
  const currentPage = useNav((s) => s.currentPageInfo())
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

  // Late layout of report frames and equations can push the confirmation button off screen.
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
        notify.error(error instanceof Error ? error.message : tr('重绘失败', 'Redraw failed'))
    } finally {
      setDrawing(undefined)
    }
  }
  function copy(text: string) {
    if (!navigator.clipboard) {
      notify.error(tr('剪贴板不可用，请手动复制', 'Clipboard unavailable. Copy manually.'))
      return
    }
    navigator.clipboard
      .writeText(text)
      .then(() => notify.success(tr('已复制到剪贴板', 'Copied')))
      .catch(() =>
        notify.error(tr('复制失败，请检查剪贴板权限', 'Allow clipboard access and try again.')),
      )
  }
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={ref}
        role="log"
        aria-label={tr('对话记录', 'Conversation')}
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
                    tr('你', 'You')
                  ) : result ? (
                    display?.label
                  ) : thinking ? (
                    loading && last === message && !status ? (
                      <Activity label={tr('正在思考', 'Thinking')} variant="inline" />
                    ) : (
                      tr('思考过程', 'Reasoning')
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
                          (display?.kind === 'workspace' ? text.split(/。|\. /)[0] : text),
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
                {stale && (
                  <p className="agent-hint">
                    {tr(
                      '数据已变更，以上为变更前的结果',
                      'This result predates the latest data change.',
                    )}
                  </p>
                )}
                {message.excerpt !== undefined && (
                  <p className="agent-hint">
                    {report
                      ? tr(
                          '这里显示完整报告，发送给模型时已截短',
                          'The model received an excerpt of the report shown here.',
                        )
                      : tr(
                          '本次结果过长，发给模型时已省略正文',
                          'The model received no details because the result was too long.',
                        )}
                  </p>
                )}
                {display?.detached && (
                  <p className="agent-hint">
                    {tr(
                      '计算期间工作区已变更，报告仅保存在对话中。后续操作已停止',
                      'The workspace changed during analysis. This result was saved only in the chat. Later steps stopped.',
                    )}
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
                        {tr('在统计页查看', 'View in Statistics')}
                      </button>
                    )}
                    {display?.plot !== undefined && !stale && (
                      <button
                        className="agent-small bd"
                        disabled={loading || Boolean(drawing && drawing.display !== display)}
                        onClick={() => void revisit(display)}
                      >
                        {drawing?.display === display ? (
                          <Activity variant="inline" label={tr('取消重绘', 'Cancel redraw')} />
                        ) : (
                          tr('重新查看图表', 'Show plot again')
                        )}
                      </button>
                    )}
                    {visible && (
                      <button className="agent-small bd" onClick={close}>
                        {tr('查看当前工作区', 'View workspace')}
                      </button>
                    )}
                    {(!result || report || utility) && (
                      <button
                        className="agent-small"
                        onClick={() => copy(text)}
                        disabled={loading && last === message}
                      >
                        <Copy size={13} />
                        {report ? tr('复制结果 Markdown', 'Copy Markdown') : tr('复制', 'Copy')}
                      </button>
                    )}
                    {!loading && last === message && (
                      <button
                        className="agent-small"
                        onClick={onUndo}
                        title={tr(
                          '移除这一轮对话并重新编辑问题，已执行的数据操作会保留',
                          'Edit the previous question. Actions already taken are kept.',
                        )}
                      >
                        <Undo2 size={13} />
                        {tr('重新编辑', 'Edit question')}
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
          aria-label={tr('滚动到最新消息', 'Scroll to latest message')}
          onClick={scrollToEnd}
        >
          <ArrowDown size={15} />
        </button>
      )}
    </div>
  )
}
