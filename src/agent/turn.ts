import { ZodError } from 'zod'

import { useData } from '../hooks/useData'
import { shortId } from '../lib/utils'
import { executeTool, checkRevision, type Confirm, type ToolResult } from '../tools/executeTool'
import { funcsLabel } from '../tools/tools'
import { captureWorkspace } from '../tools/workspace'
import { complete, type Connection, type Message } from './completion'
import type { CompletionUsage } from './completionState'
import { applyModelSummary, prepareHistory, checkToolBatch } from './history'
import {
  fullSharing,
  limited,
  privatePrompt,
  type Sharing,
  systemPrompt,
  workspaceSnapshot,
} from './prompt'
import { summaryInstruction } from './summary'

interface Options {
  sharing?: Sharing
  ai: Connection
  messages: Message[]
  input: string
  signal: AbortSignal
  confirm: Confirm
  onMessages: (messages: Message[]) => void
  onWaiting: (status: string) => void
  onUsage: (usage: CompletionUsage) => void
}

// 正式回答断流时会还原上一次的 messages。仅对同一连接、同一份历史的同一前缀复用成功的摘要。
const retrySummaries = new WeakMap<Message[], { ai: Connection; length: number; text: string }>()

async function compress(
  prepared: ReturnType<typeof prepareHistory>,
  ai: Connection,
  signal: AbortSignal,
  onUsage: Options['onUsage'],
  previous?: Message[],
) {
  const { archive } = prepared
  if (!archive) return prepared
  const saved = previous && retrySummaries.get(previous)
  if (saved?.ai === ai && saved.length === archive.length)
    return applyModelSummary(prepared, saved.text)
  let text: string
  try {
    const result = await complete(
      ai,
      systemPrompt,
      [...archive, { role: 'user', content: summaryInstruction }],
      signal,
      undefined,
      onUsage,
      'compaction',
    )
    text = result.content
  } catch {
    signal.throwIfAborted()
    return prepared
  }
  const result = applyModelSummary(prepared, text)
  if (previous && result !== prepared)
    retrySummaries.set(previous, { ai, length: archive.length, text })
  return result
}

function failure(error: unknown) {
  if (error instanceof ZodError)
    return (
      '参数不符合要求。' +
      error.issues
        .slice(0, 3)
        .map((issue) => issue.path.join('.') + ' ' + issue.message)
        .join('，')
    )
  if (error instanceof SyntaxError) return '参数必须是有效的 JSON 对象'
  return error instanceof Error ? error.message.slice(0, 500) : '工具执行失败'
}

/** 工具批次按返回顺序串行执行。先确认再继续，始终保持请求和工具回执一一配对。 */
export function sharedSnapshot(sharing: Sharing, workspace = captureWorkspace()) {
  const { revision, data, dataRows, dataCols, filterExpression } = useData.getState()
  return workspaceSnapshot({
    revision,
    sharing,
    page: workspace.page,
    currentResult: workspace.currentResult,
    vars: dataCols,
    filterExpression,
    totalCount: data?.length ?? 0,
    usableCount: dataRows.length,
  })
}
export async function runTurn({
  sharing = fullSharing,
  ai,
  messages,
  input,
  signal,
  confirm,
  onMessages,
  onWaiting,
  onUsage,
}: Options) {
  let history: Message[] = [...messages, { role: 'user', id: shortId(), content: input }]
  const errors = new Set<string>()
  let revision = useData.getState().revision
  let reports = 0
  try {
    for (let round = 0; round < 20; round++) {
      signal.throwIfAborted()
      checkRevision(revision)
      const workspace = captureWorkspace()
      const snapshot = sharedSnapshot(sharing, workspace)
      const id = shortId()
      let prepared = prepareHistory(history, snapshot)
      if (prepared.archive) {
        onMessages(history)
        onWaiting('正在用当前模型压缩较早对话…')
        prepared = await compress(prepared, ai, signal, onUsage, round === 0 ? messages : undefined)
        signal.throwIfAborted()
        checkRevision(revision)
        if (workspace.changed()) throw new Error('压缩期间工作区已变更，请重新提问')
      }
      history = prepared.history
      let promptTokens: number | undefined
      onWaiting('正在等待回复…')
      onMessages(history)
      const { content, calls } = await complete(
        ai,
        limited(sharing) ? privatePrompt : systemPrompt,
        prepared.messages,
        signal,
        (text) => {
          onWaiting('')
          onMessages([...history, { role: 'assistant', id, content: text }])
        },
        (usage) => {
          promptTokens = usage.promptTokens
          onUsage(
            promptTokens === undefined
              ? { ...usage, estimatedPromptTokens: prepared.tokens }
              : usage,
          )
        },
        limited(sharing) ? 'private' : 'reply',
      )
      signal.throwIfAborted()
      checkRevision(revision)
      if (limited(sharing) && calls.length) throw new Error('当前分享范围已关闭工具，未执行请求')
      if (!calls.length) {
        onMessages([...history, { role: 'assistant', id, content, promptTokens }])
        return
      }
      if (workspace.changed()) throw new Error('工作区已变更，未执行本次操作，请重新提问')
      const response: Message = { role: 'assistant', id, content, tool_calls: calls, promptTokens }
      checkToolBatch(history, response)
      history = [...history, response]
      let skip = false
      let stop = false
      for (const call of calls) {
        const label = funcsLabel.get(call.function.name) ?? '未知工具'
        let result: ToolResult
        if (skip || signal.aborted) {
          result = {
            content: '未执行，前面的操作已取消或失败。',
            display: { label, kind: 'skipped' },
          }
        } else {
          onWaiting('正在执行「' + label + '」…')
          onMessages(history)
          const before = captureWorkspace()
          try {
            checkRevision(revision)
            result = await executeTool(call, signal, confirm)
            if (result.display.kind === 'action') revision = useData.getState().revision
            if (result.display.kind === 'declined' || result.display.detached) skip = stop = true
          } catch (error) {
            const reason = signal.aborted ? '已停止' : failure(error)
            result = { content: '执行失败。' + reason, display: { label, kind: 'error' } }
            skip = true
            const key = call.function.name + ' ' + reason
            stop = before.changed() || errors.has(key)
            errors.add(key)
          }
        }
        if (result.display.kind === 'report' && !result.display.detached)
          result.display.reportNumber = ++reports
        history = [...history, { role: 'tool', id: shortId(), tool_call_id: call.id, ...result }]
        onMessages(history)
      }
      signal.throwIfAborted()
      checkRevision(revision)
      if (stop) return
    }
    throw new Error('已达到连续工具调用次数上限，请分步操作')
  } catch (error) {
    // 网络中断或停止时保留已完成的操作及报告，不能让已生效的修改从记录里消失。
    onMessages(history.length > messages.length + 1 ? history : messages)
    throw error
  } finally {
    onWaiting('')
  }
}
