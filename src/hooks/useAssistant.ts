import { create } from 'zustand'

import {
  modelEfforts,
  openai,
  sameConnection,
  type Connection,
  type Effort,
} from '../agent/providers'
import { tx } from '../lib/locale'

interface Settings extends Connection {
  effort: Effort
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
  const defaults: Settings = {
    endpoint: openai.url,
    model: openai.example,
    effort: 'default',
    apiKey: '',
    enabled: false,
    remember: false,
  }
  try {
    const apiKey = localStorage.getItem('openaiApiKey') ?? ''
    const model = localStorage.getItem('openaiModelName')
    const endpoint = localStorage.getItem('openaiEndpoint')
    if (endpoint === null && model === null && !apiKey) return defaults
    const saved = localStorage.getItem('openaiReasoningEffort')
    return {
      effort:
        modelEfforts(endpoint ?? '', model ?? '').find((value) => value === saved) ?? 'default',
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

function connect({ model, apiKey, endpoint, effort, enabled }: Settings): Connection | null {
  if (!enabled || !apiKey || !model || !URL.canParse(endpoint)) return null
  const url = new URL(endpoint)
  if (url.search || url.hash || url.username || url.password) return null
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
  return { model, apiKey, endpoint, effort }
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
          '请填写模型 ID、密钥和有效的接口地址。远程接口须使用 HTTPS',
          'Enter a model ID, API key and valid base URL. Use HTTPS for remote endpoints.',
        ),
      )
    try {
      // An interrupted save must never pair the old key with a new endpoint.
      localStorage.removeItem('openaiApiKey')
      localStorage.setItem('openaiEnable', String(settings.enabled))
      localStorage.setItem('openaiModelName', settings.model)
      localStorage.setItem('openaiEndpoint', settings.endpoint)
      localStorage.setItem('openaiReasoningEffort', settings.effort)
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
      const same = sameConnection(previous.ai, ai)
      return { settings, ai, session: same ? previous.session : previous.session + 1 }
    })
  },
}))
