import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { complete } from '../src/agent/completion'
import { providers, findProvider, modelEfforts } from '../src/agent/providers'
import { completedResponse } from './fixtures/responses'

const first = {
  endpoint: 'https://api.openai.com/v1',
  model: 'gpt-6.3-astra',
  apiKey: '',
  effort: 'default',
}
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
  it('预设提供各模型可选的推理档位，自定义模型可选所有档位', () => {
    expect(providers.map((p) => [p.name, p.example])).toEqual([
      ['OpenAI', 'gpt-6.3-astra'],
      ['DeepSeek', 'deepseek-flash'],
      ['阿里云百炼', 'qwen4-max'],
    ])
    expect(findProvider('https://api.deepseek.com/v1/')).toBe(providers[1])
    expect(providers.map((p) => modelEfforts(p.url, p.example))).toEqual([
      ['default', 'low', 'medium', 'high', 'xhigh', 'max'],
      ['default', 'none', 'low', 'high', 'max'],
      ['default', 'low', 'high', 'xhigh'],
    ])
    expect(modelEfforts(remote.endpoint, remote.model)).toContain('minimal')
  })
  it('首次打开预填 OpenAI，明确启用并填写密钥后才允许请求', async () => {
    const store = await loadAssistant()
    const { settings, save, ai } = store.getState()
    expect(settings).toEqual({ ...first, enabled: false, remember: false })
    expect(ai).toBeNull()
    expect(() => save({ ...settings, enabled: true })).toThrow('密钥')
    save({ ...settings, enabled: true, apiKey: remote.apiKey })
    expect(store.getState().ai).toEqual({ ...first, apiKey: remote.apiKey })
  })
  it('仅调整强度不重置会话，重载后恢复档位，未知值使用默认', async () => {
    const store = await loadAssistant()
    const { settings, save } = store.getState()
    const values = { ...settings, enabled: true, remember: true, apiKey: remote.apiKey }
    save(values)
    const session = store.getState().session
    save({ ...values, effort: 'high' })
    expect(store.getState().session).toBe(session)
    vi.resetModules()
    expect((await import('../src/hooks/useAssistant')).useAssistant.getState().ai?.effort).toBe(
      'high',
    )
    localStorage.setItem('openaiReasoningEffort', 'wrong')
    vi.resetModules()
    expect((await import('../src/hooks/useAssistant')).useAssistant.getState().ai?.effort).toBe(
      'default',
    )
  })

  it('保留已保存的模型、接口和密钥', async () => {
    const store = await loadAssistant({
      openaiEnable: 'true',
      openaiModelName: remote.model,
      openaiEndpoint: remote.endpoint,
      openaiApiKey: remote.apiKey,
    })
    expect(store.getState().ai).toEqual({ ...remote, effort: 'default' })
    expect(store.getState().settings.remember).toBe(true)
  })

  it.each([
    ['openaiApiKey', remote.apiKey],
    ['openaiEndpoint', first.endpoint],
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

  it('请求仅发往 Responses 接口，带认证头及所选推理强度', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(completedResponse('ok'))
      .mockResolvedValueOnce(completedResponse('ok'))
    vi.stubGlobal('fetch', request)
    for (const effort of ['default', 'high'] as const)
      await complete({ ...remote, effort }, '', [], new AbortController().signal, vi.fn(), vi.fn())
    const [url, init] = request.mock.calls[0]
    expect(url).toBe(remote.endpoint + '/responses')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-key')
    const payloads = request.mock.calls.map(([, options]) => {
      if (typeof options?.body !== 'string') throw new Error('缺少请求体')
      return JSON.parse(options.body)
    })
    expect(payloads[0]).not.toHaveProperty('reasoning')
    expect(payloads[1]).toMatchObject({
      reasoning: { effort: 'high' },
    })
  })
})
