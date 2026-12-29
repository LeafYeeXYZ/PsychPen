import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { complete } from '../src/agent/completion'
import { providers, findProvider, modelProtocol } from '../src/agent/providers'

const local = { endpoint: 'http://localhost:11434/v1', model: 'qwen4:latest', apiKey: '' }
const remote = { endpoint: 'https://example.org/v1', model: 'custom-model', apiKey: 'test-key' }

async function loadAssistant(saved: Record<string, string> = {}) {
  const storage = new Map(Object.entries(saved))
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  })
  // The module reads settings only on first import.
  vi.resetModules()
  return (await import('../src/hooks/useAssistant')).useAssistant
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AI助手配置', () => {
  it('四个模型预设匹配各家接口，自定义地址保持通用协议', () => {
    expect(providers.map((p) => [p.name, p.example])).toEqual([
      ['Ollama（本机）', 'qwen4:latest'],
      ['DeepSeek', 'deepseek-flash'],
      ['阿里云百炼', 'qwen4-max'],
      ['OpenAI', 'gpt-6.3-astra'],
    ])
    expect(findProvider('https://api.deepseek.com/v1/')).toBe(providers[1])
    expect(modelProtocol('https://example.org/v1', providers[3].example)).toEqual({})
    expect(modelProtocol(providers[1].url, 'custom')).toEqual({})
    expect(modelProtocol(providers[1].url, providers[1].example)).toEqual({
      chat: { thinking: { type: 'disabled' } },
    })
    expect(modelProtocol(providers[2].url, providers[2].example)).toEqual({
      chat: { enable_thinking: false },
    })
  })
  it('首次打开预填本机 Ollama，明确启用后才允许请求', async () => {
    const store = await loadAssistant()
    const { settings, save, ai } = store.getState()
    expect(settings).toEqual({ ...local, enabled: false, remember: false })
    expect(ai).toBeNull()
    save({ ...settings, enabled: true })
    expect(store.getState().ai).toEqual(local)
  })

  it('保留已保存的模型、接口和密钥', async () => {
    const store = await loadAssistant({
      openaiEnable: 'true',
      openaiModelName: remote.model,
      openaiEndpoint: remote.endpoint,
      openaiApiKey: remote.apiKey,
    })
    expect(store.getState().ai).toEqual(remote)
    expect(store.getState().settings.remember).toBe(true)
  })

  it.each([
    ['openaiApiKey', remote.apiKey],
    ['openaiEndpoint', local.endpoint],
    ['openaiModelName', remote.model],
  ])('仅保存 %s 时不使用默认值补全旧连接', async (key, value) => {
    const store = await loadAssistant({ [key]: value, openaiEnable: 'true' })
    expect(store.getState().ai).toBeNull()
  })

  it.each([remote.endpoint, 'http://localhost:8080/v1'])(
    '其他接口 %s 仍需密钥',
    async (endpoint) => {
      const { save, settings } = (await loadAssistant()).getState()
      expect(() => save({ ...settings, endpoint, enabled: true })).toThrow('密钥')
    },
  )

  it.each([
    { ...local, authorization: null },
    { ...remote, authorization: 'Bearer test-key' },
  ])('请求 $endpoint 时按配置发送认证头', async ({ authorization, ...connection }) => {
    const reply =
      'data: {"choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(reply))
    vi.stubGlobal('fetch', request)
    await complete(connection, '', [], new AbortController().signal, vi.fn(), vi.fn())
    const [url, init] = request.mock.calls[0]
    expect(url).toBe(connection.endpoint + '/chat/completions')
    expect(new Headers(init?.headers).get('Authorization')).toBe(authorization)
  })
})
