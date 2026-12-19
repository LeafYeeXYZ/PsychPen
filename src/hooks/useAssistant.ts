import { create } from 'zustand'

import type { Connection } from '../agent/completion'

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
  try {
    const apiKey = localStorage.getItem('openaiApiKey') ?? ''
    return {
      apiKey,
      remember: Boolean(apiKey),
      model: localStorage.getItem('openaiModelName') ?? '',
      endpoint: localStorage.getItem('openaiEndpoint') ?? '',
      enabled: localStorage.getItem('openaiEnable') === 'true',
    }
  } catch {
    return { apiKey: '', model: '', endpoint: '', enabled: false, remember: false }
  }
}

function connect({ model, apiKey, endpoint, enabled }: Settings): Connection | null {
  if (!enabled || !model || !apiKey || !URL.canParse(endpoint)) return null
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
      throw new Error('请填写完整的模型名、密钥和 HTTPS 接口地址。本机服务也可以使用 HTTP。')
    try {
      // 先移除旧密钥，避免存储被中断时把旧凭据与新地址组合
      localStorage.removeItem('openaiApiKey')
      localStorage.setItem('openaiEnable', String(settings.enabled))
      localStorage.setItem('openaiModelName', settings.model)
      localStorage.setItem('openaiEndpoint', settings.endpoint)
      if (settings.remember && settings.apiKey)
        localStorage.setItem('openaiApiKey', settings.apiKey)
    } catch (cause) {
      if (settings.remember) throw new Error('浏览器无法保存密钥，请取消勾选记住密钥', { cause })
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
