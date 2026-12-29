import type OpenAI from 'openai'

import { tx } from '../lib/locale'
import { workspaceDataBytes } from '../tools/funcs/variable/info'
import { dataChanges, funcsTools } from '../tools/tools'
import { compactTarget, contextLimit, estimateTokens, requestByteLimit } from './budget'
import type { Message } from './completion'
import { systemPrompt, type WorkspaceSnapshot } from './prompt'
import { copyResponseContext } from './responses'
import { localSummary, modelSummary, summaryText, type HistorySummary } from './summary'

interface Compaction {
  firstUser: number
  resume: number
  summary: HistorySummary
  method?: 'model' | 'fallback'
}

/** Local metadata expires with its message. 本地元数据随所属消息一同移除。 */
export interface ContextMetadata {
  workspace?: WorkspaceSnapshot
  promptTokens?: number
  compaction?: Compaction
  excerpt?: string
}

const baseTokens = estimateTokens(systemPrompt) + estimateTokens(JSON.stringify(funcsTools)) + 32
const encoder = new TextEncoder()
// Reserve space for request metadata. The final byte check uses the serialized body.
const baseBytes = encoder.encode(JSON.stringify([systemPrompt, funcsTools])).length + 4096
const empty: Compaction = { firstUser: 0, resume: 1, summary: [] }
type Sent = OpenAI.ChatCompletionMessageParam

interface PreparedHistory {
  history: Message[]
  messages: Sent[]
  tokens: number
  /** Public messages to summarize for this request only. 仅供本次请求生成摘要的公开消息。 */
  archive?: Sent[]
}

// Some providers reparse earlier arguments even after a tool reported invalid JSON.
function normalizeArguments(text: string) {
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return text
  } catch {
    // Only the outgoing history uses the placeholder. Execution validates the original arguments.
  }
  return '{}'
}

function workspaceUpdate(current: WorkspaceSnapshot, previous?: WorkspaceSnapshot) {
  if (previous?.json === current.json) return
  if (previous?.revision === current.revision && current.page) {
    const { page, currentResult = null, revision } = current
    return {
      note: tx('[PsychPen 页面更新，数据未变]', '[PsychPen page changed. Data unchanged.]'),
      json: JSON.stringify({ page, currentResult, revision }),
    }
  }
  const stale = previous && previous.revision !== current.revision
  const warning = stale
    ? tx(
        '旧版本均为历史结果，数据已变更，当前结论需重算。',
        'The data changed. Recalculate conclusions based on earlier versions. ',
      )
    : ''
  return {
    note: tx(
      '[PsychPen 当前工作区，以最新版本为准。{0}omittedFields 表示字段省略，filterExpressionTruncated 为 true 时筛选条件仅为片段，不可照抄。]',
      '[Current PsychPen workspace. Use the latest revision. {0}omittedFields lists omitted fields. If filterExpressionTruncated is true, the filter is incomplete. Do not reuse it.]',
      warning,
    ),
    json: current.json,
  }
}

// Keep local questions and reports intact when shortening the model context.
function toWire(message: Message, update?: ReturnType<typeof workspaceUpdate>, summary = ''): Sent {
  const { role, display } = message
  const text = message.excerpt ?? (typeof message.content === 'string' ? message.content : '')
  const workspace = update ? update.note + '\n' + update.json : ''
  if (role === 'user') {
    const content = [
      summary,
      workspace,
      update || summary ? tx('[本轮提问]\n{0}', '[Current question]\n{0}', text) : text,
    ]
      .filter(Boolean)
      .join('\n\n')
    return { role, content }
  }
  if (role === 'tool') {
    let content = text
    if (display?.kind === 'report') {
      if (display.reportNumber && message.excerpt === undefined)
        content = tx(
          '[本轮报告 R{0}]\n{1}',
          '[Report R{0} for this turn]\n{1}',
          display.reportNumber,
          content,
        )
      if (display.revision !== undefined)
        content = tx('[数据版本 {0}]\n{1}', '[Data revision {0}]\n{1}', display.revision, content)
      if (display.detached)
        content = tx(
          '[计算期间工作区已变更，报告只保存在对话中]\n{0}',
          '[Workspace changed during analysis. Report saved to chat only.]\n{0}',
          content,
        )
    }
    if (update && display?.format === 'json') {
      // The result and workspace update must form a single JSON object.
      const result: Record<string, unknown> = JSON.parse(content)
      const state: Record<string, unknown> = JSON.parse(update.json)
      content = JSON.stringify({ ...result, workspace: { note: update.note, ...state } })
    } else if (update) content += '\n\n' + workspace
    return { role, tool_call_id: message.tool_call_id, content }
  }
  if (role !== 'assistant') throw new Error(tx('不支持的对话消息', 'Unsupported chat message.'))
  const calls = message.tool_calls?.map((call) =>
    call.type === 'function'
      ? {
          type: call.type,
          id: call.id,
          function: {
            name: call.function.name,
            arguments: normalizeArguments(call.function.arguments),
          },
        }
      : call,
  )
  copyResponseContext(message.tool_calls, calls)
  return { role, content: text, ...(calls && { tool_calls: calls }) }
}

function size(message: Sent) {
  return estimateTokens(JSON.stringify(message)) + 4
}

function render(history: Message[], cut: Compaction, measuredAfter: number) {
  const messages: Sent[] = []
  const costs: number[] = []
  let tokens = baseTokens
  let bytes = baseBytes
  let workspace: WorkspaceSnapshot | undefined
  for (let i = cut.firstUser; i < history.length; i = i === cut.firstUser ? cut.resume : i + 1) {
    const entry = history[i]
    // Resume with the workspace as it stood before the first retained batch.
    const snapshot =
      i === cut.firstUser && cut.resume > i + 1
        ? (history[cut.resume - 1].workspace ?? entry.workspace)
        : entry.workspace
    const update = snapshot && workspaceUpdate(snapshot, workspace)
    if (snapshot) workspace = snapshot
    const sent = toWire(entry, update, i === cut.firstUser ? summaryText(cut.summary) : '')
    messages.push(sent)
    // The provider counts the entire preceding prompt, including cached tokens.
    if (i > measuredAfter && entry.role === 'assistant' && entry.promptTokens)
      tokens = entry.promptTokens
    const serialized = JSON.stringify(sent)
    bytes += encoder.encode(serialized).length + 1
    costs[i] = estimateTokens(serialized) + 4
    tokens += costs[i]
  }
  return { messages, costs, tokens, bytes }
}

function full(request: ReturnType<typeof render>) {
  return request.tokens >= contextLimit || request.bytes >= requestByteLimit
}

function compact(history: Message[], costs: number[], prior: Compaction): Compaction {
  // A new starting point needs a full workspace snapshot even if it originally sent a delta.
  const workspaceCosts = new Map<string, number>()
  function workspaceCost(snapshot?: WorkspaceSnapshot) {
    if (!snapshot) return 0
    const cached = workspaceCosts.get(snapshot.json)
    if (cached !== undefined) return cached
    const tokens = estimateTokens(JSON.stringify(snapshot.json))
    workspaceCosts.set(snapshot.json, tokens)
    return tokens
  }
  const latest = history.findLastIndex((m) => m.role === 'user')
  const start = latest === prior.firstUser ? prior.resume : latest + 1
  const question = size(toWire(history[latest]))
  let firstUser = latest
  let resume = start
  let remaining = compactTarget - baseTokens - 6_000
  for (let i = history.length - 1; i > prior.firstUser; i--) {
    const message = history[i]
    if (
      message.role === 'user' &&
      size(toWire(message)) + workspaceCost(message.workspace) <= remaining
    ) {
      firstUser = i
      resume = i + 1
    }
    remaining -= costs[i] ?? 0
    // Keep whole batches, including at least the latest one even if it needs trimming.
    if (i > start && message.role === 'assistant' && message.tool_calls?.length) {
      const snapshot = history[i - 1].workspace ?? history[latest].workspace
      if (resume === start || question + workspaceCost(snapshot) <= remaining) resume = i
    }
    if (remaining < 0 && (i <= start || resume !== start)) break
  }
  if (firstUser === prior.firstUser && resume === prior.resume) return prior
  // Exclude the retained question and any messages already summarized.
  const archived =
    firstUser === prior.firstUser
      ? history.slice(prior.resume, resume)
      : [
          history[prior.firstUser],
          ...history.slice(prior.resume, firstUser),
          ...history.slice(firstUser + 1, resume),
        ]
  return { firstUser, resume, summary: localSummary(archived, prior.summary) }
}

function reportExcerpt(text: string, allowance: number) {
  // Cut between lines to keep table cells and numeric values intact.
  let end = 0
  let rows = 0
  while (end < text.length) {
    const newline = text.indexOf('\n', end)
    const next = newline < 0 ? text.length : newline + 1
    allowance -= estimateTokens(JSON.stringify(text.slice(end, next)))
    if (allowance < 0) break
    if (text[end] === '|') rows++
    end = next
  }
  return tx(
    '{0}\n[报告已截断。仅保留开头的完整行，含 {1} 行表格（含表头）。完整报告见本地对话，不可推断省略部分。]',
    '{0}\n[Report excerpt with {1} complete table rows including headers. The full report is in the local chat. Do not infer omitted content.]',
    text.slice(0, end),
    rows,
  )
}

// Shorten oversized results without dropping any call or its matching reply.
function fitBatch(history: Message[], total: number) {
  const big: { index: number; tokens: number }[] = []
  for (let i = history.length - 1; i >= 0 && history[i].role === 'tool'; i--) {
    const { display, content, excerpt } = history[i]
    // Workspace updates share the message but cannot be trimmed with the result.
    if (!display || !['report', 'workspace', 'utility'].includes(display.kind)) continue
    const tokens = estimateTokens(JSON.stringify(excerpt ?? content ?? ''))
    if (tokens > 512) big.push({ index: i, tokens })
  }
  if (!big.length) return
  const fixed = total - big.reduce((sum, result) => sum + result.tokens, 0)
  // Leave room for report excerpts even when the question fills the target budget.
  const minimum = Math.min(2_048 * big.length, (contextLimit - fixed) / 2)
  let room = Math.max(compactTarget - fixed, minimum)
  big.sort((a, b) => a.tokens - b.tokens)
  for (const [position, { index: i, tokens }] of big.entries()) {
    const allowance = Math.max(0, Math.floor(room / (big.length - position)))
    room -= Math.min(allowance, tokens)
    if (tokens <= allowance) continue
    const m = history[i]
    let excerpt = tx(
      '[工具回执过长，正文已省略。可缩小范围后重新查询，不可推断未展示的内容。]',
      '[Tool response too long. Request a smaller subset. Do not infer omitted content.]',
    )
    if (m.display?.kind === 'report' && typeof m.content === 'string')
      excerpt = reportExcerpt(m.excerpt ?? m.content, allowance - 128)
    else if (m.display?.format === 'json')
      excerpt = JSON.stringify({ omitted: true, note: excerpt })
    history[i] = { ...m, excerpt }
  }
}

/**
 * Compact the outgoing context and record the checkpoint on the latest message.
 * 压缩发给模型的上下文，并在最新消息上记录压缩检查点。
 */
export function prepareHistory(original: Message[], snapshot: WorkspaceSnapshot): PreparedHistory {
  const history = original.slice()
  const last = history.length - 1
  if (last < 0 || history[0].role !== 'user')
    throw new Error(tx('对话缺少提问', 'Missing question.'))
  const previous = history.findLast((m) => m.workspace)?.workspace
  history[last] = {
    ...history[last],
    workspace: previous?.json === snapshot.json ? previous : snapshot,
  }
  const checkpoint = history.findLastIndex((m) => !!m.compaction)
  const prior = history[checkpoint]?.compaction ?? empty
  let request = render(history, prior, checkpoint)
  let archive: Sent[] | undefined
  if (full(request)) {
    const cut = compact(history, request.costs, prior)
    if (cut !== prior) {
      if (request.tokens >= contextLimit) {
        // The previous summary and question occupy one slot before the resumed messages.
        // Include the question when archiving tool batches from the same turn.
        const end = cut.resume > cut.firstUser + 1 ? cut.resume : cut.firstUser
        archive = request.messages.slice(0, 1 + end - prior.resume)
        cut.method = 'fallback'
      }
      history[last] = { ...history[last], compaction: cut }
      request = render(history, cut, last)
    }
    if (full(request)) {
      fitBatch(history, request.tokens)
      request = render(history, cut, history[last].compaction ? last : checkpoint)
    }
    if (full(request) && history[last].compaction) {
      // Preserve the full question even if the summary must be dropped.
      cut.summary = 'omitted'
      request = render(history, cut, last)
    }
    if (full(request))
      throw new Error(
        tx(
          '本轮内容超过 40 万 tokens 的输入预算，请缩短问题或拆分任务',
          'The input exceeds the 400,000-token budget. Shorten the question or split the task.',
        ),
      )
  }
  return { history, messages: request.messages, tokens: request.tokens, archive }
}

/**
 * Keep the local excerpt if the model summary is invalid or exceeds the request budget.
 * 模型摘要无效或导致请求超出预算时，保留本地摘录。
 */
export function applyModelSummary(prepared: PreparedHistory, text: string): PreparedHistory {
  const last = prepared.history.length - 1
  const cut = prepared.history[last].compaction
  const summary = modelSummary(text)
  if (!prepared.archive || !cut || !summary) return prepared
  const history = prepared.history.slice()
  const compaction: Compaction = { ...cut, summary, method: 'model' }
  history[last] = { ...history[last], compaction }
  const request = render(history, compaction, last)
  if (full(request)) return prepared
  return { history, messages: request.messages, tokens: request.tokens }
}

/**
 * Reject the batch if calls, short replies and workspace updates exceed the token budget.
 * 若预算不足以容纳工具调用、简短回执和工作区更新，则在执行前拒绝整批调用。
 */
export function checkToolBatch(history: Message[], response: Message) {
  const user = history.findLast((m) => m.role === 'user')
  const snapshot = history.at(-1)?.workspace
  if (!user || response.role !== 'assistant' || !response.tool_calls)
    throw new Error(tx('对话缺少提问或工具调用', 'Missing question or tool call.'))
  // The measured prefix cost still applies when no earlier turns or batches can be removed.
  const firstUser = history.findLast((m) => m.compaction)?.compaction?.firstUser ?? 0
  const initial =
    history.length === firstUser + 1 && response.promptTokens
      ? response.promptTokens
      : baseTokens + size(toWire(user, snapshot && workspaceUpdate(snapshot)))
  const replies = response.tool_calls.reduce(
    (sum, call) => sum + size({ role: 'tool', tool_call_id: call.id, content: '' }) + 1024,
    0,
  )
  // Data changes require a new variable page and filter, including JSON escaping.
  const changesData = response.tool_calls.some(
    (call) => call.type === 'function' && dataChanges.has(call.function.name),
  )
  const reserve = changesData ? workspaceDataBytes * 1.5 + 4096 : 512
  if (initial + size(toWire(response)) + replies + reserve >= contextLimit)
    throw new Error(
      tx('本批工具参数和问题过长，请拆分任务', 'Too much input for one batch. Split the task.'),
    )
}
