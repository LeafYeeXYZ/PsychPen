import { create } from 'zustand'

import type { Connection } from '../agent/completion'
import { isLocalOllama, localOllama } from '../agent/providers'
import { tx } from '../lib/locale'

interface Settings extends Connection {
  enabled: boolean
  remember: boolean
}
type AssistantState = {
  session: number
  settings: Settings
  ai: Connection | null
  save: (settings: Settings) => void
}

function readSettings(): Settings {
  const defaults = { ...localOllama, apiKey: '', enabled: false, remember: false }
  try {
    const apiKey = localStorage.getItem('openaiApiKey') ?? ''
    const model = localStorage.getItem('openaiModelName')
    const endpoint = localStorage.getItem('openaiEndpoint')
    if (endpoint === null && model === null && !apiKey) return defaults
    return {
      apiKey,
      remember: Boolean(apiKey),
      model: model ?? '',
      endpoint: endpoint ?? '',
      enabled: localStorage.getItem('openaiEnable') === 'true',
    }
  } catch {
    return defaults
  }
}

function connect({ model, apiKey, endpoint, enabled }: Settings): Connection | null {
  if (!enabled || !model || !URL.canParse(endpoint)) return null
  if (!apiKey && !isLocalOllama(endpoint)) return null
  const url = new URL(endpoint)
  if (url.search || url.hash || url.username || url.password) return null
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
  return { model, apiKey, endpoint }
}

const initial = readSettings()
export const useAssistant = create<AssistantState>()((set) => ({
  session: 0,
  settings: initial,
  ai: connect(initial),
  save(values) {
    const settings = {
      ...values,
      model: values.model.trim(),
      apiKey: values.apiKey.trim(),
      endpoint: values.endpoint.trim().replace(/\/+$/, ''),
    }
    const ai = connect(settings)
    if (settings.enabled && !ai)
      throw new Error(
        tx(
          '请填写模型名称和有效的接口地址。远程接口须使用 HTTPS，除本机 Ollama 外均需填写密钥',
          'Enter a model and endpoint. Use HTTPS for remote endpoints and supply an API key except for local Ollama',
        ),
      )
    try {
      // An interrupted save must never pair the old key with a new endpoint.
      localStorage.removeItem('openaiApiKey')
      localStorage.setItem('openaiEnable', String(settings.enabled))
      localStorage.setItem('openaiModelName', settings.model)
      localStorage.setItem('openaiEndpoint', settings.endpoint)
      if (settings.remember && settings.apiKey)
        localStorage.setItem('openaiApiKey', settings.apiKey)
    } catch (cause) {
      if (settings.remember)
        throw new Error(
          tx(
            '浏览器无法保存密钥，请取消勾选记住密钥',
            'Key storage is unavailable. Clear “Remember key”',
          ),
          { cause },
        )
    }
    set((previous) => {
      const same =
        previous.ai?.endpoint === ai?.endpoint &&
        previous.ai?.model === ai?.model &&
        previous.ai?.apiKey === ai?.apiKey
      return { settings, ai, session: same ? previous.session : previous.session + 1 }
    })
  },
}))
