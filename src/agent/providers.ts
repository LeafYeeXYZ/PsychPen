import { tx } from '../lib/locale'
export const localOllama = { endpoint: 'http://localhost:11434/v1', model: 'qwen4:latest' }
const deepseek = {
  name: 'DeepSeek',
  url: 'https://api.deepseek.com',
  key: 'https://platform.deepseek.com/api_keys',
  example: 'deepseek-flash',
}
const bailian = {
  get name() {
    return tx('阿里云百炼', 'Alibaba Cloud Model Studio')
  },
  url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  key: 'https://bailian.console.aliyun.com/?apiKey=1#/api-key',
  example: 'qwen4-max',
}
const openai = {
  name: 'OpenAI',
  url: 'https://api.openai.com/v1',
  key: 'https://platform.openai.com/api-keys',
  example: 'gpt-6.3-astra',
}
export const providers = [
  {
    get name() {
      return tx('Ollama（本机）', 'Ollama (local)')
    },
    url: localOllama.endpoint,
    example: localOllama.model,
    key: undefined,
  },
  deepseek,
  bailian,
  openai,
]
const base = (value: string) => value.trim().replace(/\/+$/, '')
export function isLocalOllama(endpoint: string) {
  const url = base(endpoint)
  return url === localOllama.endpoint || url === 'http://127.0.0.1:11434/v1'
}
export function findProvider(endpoint: string) {
  const url = isLocalOllama(endpoint) ? localOllama.endpoint : base(endpoint)
  if (url === deepseek.url + '/v1') return deepseek
  return providers.find((p) => p.url === url)
}
export function modelProtocol(endpoint: string, model: string) {
  const provider = findProvider(endpoint)
  if (provider === openai && /^gpt-6(?:\.|-|$)/.test(model)) return { responses: true }
  // Chat history omits private reasoning that these models would require on later tool turns.
  if (provider === deepseek && model === deepseek.example)
    return { chat: { thinking: { type: 'disabled' } } }
  if (provider === bailian && model === bailian.example) return { chat: { enable_thinking: false } }
  return {}
}
