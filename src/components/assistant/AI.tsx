import { useEffect, useRef, useState } from 'react'

import type { Message } from '../../agent/completion'
import { fullSharing, type Sharing } from '../../agent/prompt'
import { runTurn } from '../../agent/turn'
import { useAssistant } from '../../hooks/useAssistant'
import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import type { Confirm } from '../../tools/executeTool'
import { notify } from '../controls/notify'
import { Chat } from './Chat'
import type { Pending } from './ToolCall'
import { recordUsage, type ConversationUsage } from './usage'

export function AI({ close }: { close: () => void }) {
  const session = useAssistant((s) => s.session)
  return <Conversation key={session} close={close} />
}

function Conversation({ close }: { close: () => void }) {
  const tr = useText()

  const ai = useAssistant((s) => s.ai)
  const [sharing, share] = useState<Sharing>(fullSharing)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [waiting, setWaiting] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [pending, setPending] = useState<Pending>()
  const [usage, setUsage] = useState<ConversationUsage>()
  const active = useRef<AbortController | null>(null)
  useEffect(() => {
    const abort = () => active.current?.abort()
    window.addEventListener('pagehide', abort)
    return () => {
      window.removeEventListener('pagehide', abort)
      abort()
    }
  }, [])
  function clear() {
    setInput('')
    setMessages([])
    setUsage(undefined)
  }
  const confirm: Confirm = (preview, signal) => {
    const { promise, resolve, reject } = Promise.withResolvers<boolean>()
    const abort = () => reject(signal.reason)
    const unsubscribe = useData.subscribe((next, previous) => {
      if (next.revision !== previous.revision)
        reject(new Error(tr('数据已变更，确认请求已失效', 'Data changed. This request expired.')))
    })
    signal.addEventListener('abort', abort, { once: true })
    setPending({ preview, resolve })
    return promise.finally(() => {
      signal.removeEventListener('abort', abort)
      unsubscribe()
      setPending(undefined)
    })
  }

  async function onSubmit() {
    if (!ai || !input.trim() || active.current || useStates.getState().disabled) return
    const controller = new AbortController()
    active.current = controller
    setLoading(true)
    setInput('')
    let keptHistory = false
    try {
      await runTurn({
        sharing,
        ai,
        input,
        messages,
        signal: controller.signal,
        confirm,
        onMessages: (next) => {
          keptHistory = next === messages
          setMessages(next)
        },
        onWaiting: setWaiting,
        onUsage: (last) => setUsage((previous) => recordUsage(previous, last)),
      })
    } catch (error) {
      if (controller.signal.aborted) notify.info(tr('已取消请求', 'Request canceled'))
      else notify.error(error instanceof Error ? error.message : tr('请求失败', 'Request failed'))
      if (keptHistory) setInput(input)
    } finally {
      active.current = null
      setLoading(false)
    }
  }
  return (
    <Chat
      sharing={sharing}
      onShare={(next) => {
        share(next)
        setMessages([])
        setUsage(undefined)
      }}
      input={input}
      setInput={setInput}
      messages={messages}
      setMessages={setMessages}
      status={pending ? '' : waiting}
      pending={pending}
      close={close}
      loading={loading}
      usage={usage}
      onSubmit={onSubmit}
      onCancel={() => active.current?.abort()}
      onClear={clear}
    />
  )
}
