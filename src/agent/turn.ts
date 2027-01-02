import { ZodError } from 'zod'

import { useData } from '../hooks/useData'
import { tx } from '../lib/locale'
import { shortId } from '../lib/utils'
import { executeTool, checkRevision, type Confirm, type ToolResult } from '../tools/executeTool'
import { toolLabel } from '../tools/tools'
import { captureWorkspace } from '../tools/workspace'
import { complete, type Message } from './completion'
import { applyModelSummary, prepareHistory, checkToolBatch } from './history'
import { replyPrompt, systemPrompt, workspaceSnapshot } from './prompt'
import type { Connection } from './providers'
import { responseContext, type CompletionUsage } from './responses'
import { summaryInstruction } from './summary'

interface Options {
  ai: Connection
  messages: Message[]
  input: string
  signal: AbortSignal
  confirm: Confirm
  onMessages: (messages: Message[]) => void
  onWaiting: (status: string) => void
  onUsage: (usage: CompletionUsage) => void
}

// A retry restores the previous messages. Reuse a summary only for the same connection and prefix.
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
    return tx(
      '参数不符合要求。{0}',
      'Invalid parameters. {0}',
      error.issues
        .slice(0, 3)
        .map((issue) => issue.path.join('.') + ' ' + issue.message)
        .join(tx('，', ', ')),
    )
  if (error instanceof SyntaxError)
    return tx('参数必须是有效的 JSON 对象', 'Parameters must be a valid JSON object.')
  return error instanceof Error ? error.message.slice(0, 500) : tx('工具执行失败', 'Tool failed.')
}

/**
 * Process tool calls in order and record one result per call, including skipped calls.
 * 按顺序处理工具调用，每次调用都记录一条回执，包括跳过的调用。
 */
export async function runTurn({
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
      const { data, dataRows, dataCols, filterExpression } = useData.getState()
      const snapshot = workspaceSnapshot({
        revision,
        page: workspace.page,
        currentResult: workspace.currentResult,
        vars: dataCols,
        filterExpression,
        totalCount: data?.length ?? 0,
        usableCount: dataRows.length,
      })
      const id = shortId()
      let prepared = prepareHistory(history, snapshot)
      if (prepared.archive) {
        onMessages(history)
        onWaiting(tx('正在用当前模型压缩较早对话…', 'Summarizing earlier messages…'))
        prepared = await compress(prepared, ai, signal, onUsage, round === 0 ? messages : undefined)
        signal.throwIfAborted()
        checkRevision(revision)
        if (workspace.changed())
          throw new Error(
            tx(
              '压缩期间工作区已变更，请重新提问',
              'The workspace changed during summarization. Ask again.',
            ),
          )
      }
      history = prepared.history
      let promptTokens: number | undefined
      onWaiting(tx('正在等待回复…', 'Waiting for reply…'))
      onMessages(history)
      const { content, calls, context } = await complete(
        ai,
        replyPrompt(),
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
      )
      signal.throwIfAborted()
      checkRevision(revision)
      const response: Message = { role: 'assistant', id, content, calls, promptTokens }
      responseContext.set(response, { ai, ...context })
      if (!calls.length) {
        onMessages([...history, response])
        return
      }
      if (workspace.changed())
        throw new Error(
          tx(
            '工作区已变更，未执行本次操作，请重新提问',
            'The workspace changed. Ask again to run this action.',
          ),
        )
      checkToolBatch(history, response)
      history = [...history, response]
      let skip: 'failed' | 'manual' | undefined
      let stop = false
      for (const call of calls) {
        const label = toolLabel(call.name) ?? tx('未知工具', 'Unknown tool')
        let result: ToolResult
        if (skip || signal.aborted) {
          result = {
            content:
              skip === 'manual'
                ? tx(
                    '未执行，请先在页面核对数据。',
                    'Skipped. Review the data in the workspace first.',
                  )
                : tx(
                    '未执行，前面的操作已取消或失败。',
                    'Skipped after a previous cancellation or error.',
                  ),
            display: { label, kind: 'skipped' },
          }
        } else {
          onWaiting(tx('正在执行「{0}」…', 'Running “{0}”…', label))
          onMessages(history)
          const before = captureWorkspace()
          try {
            checkRevision(revision)
            result = await executeTool(call, signal, confirm)
            if (result.display.kind === 'action') revision = useData.getState().revision
            if (result.display.kind === 'manual') skip = 'manual'
            if (result.display.kind === 'declined' || result.display.detached) skip = 'failed'
            if (skip) stop = true
          } catch (error) {
            const reason = signal.aborted ? tx('已停止', 'Stopped') : failure(error)
            result = {
              content: tx('执行失败。{0}', 'Failed. {0}', reason),
              display: { label, kind: 'error' },
            }
            skip = 'failed'
            const key = call.name + ' ' + reason
            stop = before.changed() || errors.has(key)
            errors.add(key)
          }
        }
        if (result.display.kind === 'report' && !result.display.detached)
          result.display.reportNumber = ++reports
        history = [...history, { role: 'tool', id: shortId(), callId: call.call_id, ...result }]
        onMessages(history)
      }
      signal.throwIfAborted()
      checkRevision(revision)
      if (stop) return
    }
    throw new Error(
      tx('已达到连续工具调用次数上限，请分步操作', 'Tool call limit reached. Split the task.'),
    )
  } catch (error) {
    // Keep completed actions and reports in history even when a later step fails.
    onMessages(history.length > messages.length + 1 ? history : messages)
    throw error
  } finally {
    onWaiting('')
  }
}
