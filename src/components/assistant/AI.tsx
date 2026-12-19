import { useEffect, useRef, useState } from 'react'
import { ZodError } from 'zod'

import { complete, type Message } from '../../agent/completion'
import { getPrompt } from '../../agent/prompt'
import { useAssistant } from '../../hooks/useAssistant'
import { useData } from '../../hooks/useData'
import { useNav } from '../../hooks/useNav'
import { useStates } from '../../hooks/useStates'
import { shortId } from '../../lib/utils'
import { Chat } from './Chat'

const MAX_ROUNDS = 20
export function AI() {
  const session = useAssistant((s) => s.session)
  return <Conversation key={session} />
}

function Conversation() {
  const ai = useAssistant((s) => s.ai)
  const api = useStates((s) => s.messageApi)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [tokens, setTokens] = useState(0)
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    if (ai) return () => active.current?.abort()
  }, [ai])
  function clear() {
    setInput('')
    setMessages([])
    setTokens(0)
  }

  async function onSubmit() {
    if (!ai || !input.trim() || active.current || useStates.getState().disabled) return
    const { data, dataCols, dataRows, filterExpression } = useData.getState()
    if (!data) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const user: Message = { role: 'user', id: shortId(), content: input }
    let history = [...messages, user]
    let usage = 0
    setLoading(true)
    setWaiting(true)
    setMessages(history)
    setInput('')
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        signal.throwIfAborted()
        const system = getPrompt({
          vars: dataCols,
          page: useNav.getState().currentPageInfo(),
          filterExpression,
          totalCount: data.length,
          usableCount: dataRows.length,
        })
        const id = shortId()
        const { content, calls } = await complete(
          ai,
          system,
          history,
          signal,
          (text) => {
            setWaiting(false)
            setMessages([...history, { role: 'assistant', id, content: text }])
          },
          (count) => {
            usage += count
          },
        )
        signal.throwIfAborted()
        if (!calls.length) {
          setMessages([...history, { role: 'assistant', id, content }])
          setTokens(tokens + usage)
          return
        }
        const { executeTool } = await import('./executeTool')
        const replies: Message[] = []
        for (const call of calls) {
          const result = await executeTool(call, dataCols, dataRows, signal)
          replies.push({ role: 'tool', id: shortId(), tool_call_id: call.id, content: result })
        }
        signal.throwIfAborted()
        history = [...history, { role: 'assistant', id, content, tool_calls: calls }, ...replies]
        setWaiting(true)
        setMessages(history)
      }
      throw new Error('已达到连续工具调用次数上限，请分步操作')
    } catch (error) {
      if (signal.aborted) api?.info('已取消请求')
      else if (error instanceof ZodError || error instanceof SyntaxError)
        api?.error('AI 返回的工具参数格式不正确')
      else api?.error(error instanceof Error ? error.message : '请求失败')
      setMessages(messages)
      setInput(input)
    } finally {
      active.current = null
      setWaiting(false)
      setLoading(false)
    }
  }
  return (
    <Chat
      input={input}
      setInput={setInput}
      messages={messages}
      setMessages={setMessages}
      showLoading={waiting}
      loading={loading}
      tokens={tokens}
      onSubmit={onSubmit}
      onCancel={() => active.current?.abort()}
      onClear={clear}
    />
  )
}
