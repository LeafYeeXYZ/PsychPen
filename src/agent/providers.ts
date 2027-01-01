import type { ReasoningEffort } from 'openai/resources/shared'

import { tx } from '../lib/locale'

export type Effort = NonNullable<ReasoningEffort> | 'default'
const allEfforts: Effort[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']

export interface Connection {
  endpoint: string
  apiKey: string
  model: string
  effort?: Effort
}

export function sameConnection(a: Connection | null, b: Connection | null) {
  return a?.endpoint === b?.endpoint && a?.model === b?.model && a?.apiKey === b?.apiKey
}

interface Provider {
  name: string
  url: string
  key: string
  example: string
  efforts: Effort[]
  stateless?: boolean
}

export const openai: Provider = {
  name: 'OpenAI',
  url: 'https://api.openai.com/v1',
  key: 'https://platform.openai.com/api-keys',
  example: 'gpt-6.3-astra',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
}
const deepseek: Provider = {
  name: 'DeepSeek',
  url: 'https://api.deepseek.com',
  key: 'https://platform.deepseek.com/api_keys',
  example: 'deepseek-flash',
  efforts: ['none', 'low', 'high', 'max'],
  stateless: true,
}
const bailian: Provider = {
  get name() {
    return tx('阿里云百炼', 'Alibaba Cloud Model Studio')
  },
  url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  key: 'https://bailian.console.aliyun.com/?apiKey=1#/api-key',
  example: 'qwen4-max',
  efforts: ['low', 'high', 'xhigh'],
}
export const providers = [openai, deepseek, bailian]

export function findProvider(endpoint: string) {
  const url = endpoint.trim().replace(/\/+$/, '')
  if (url === deepseek.url + '/v1') return deepseek
  return providers.find((p) => p.url === url)
}

export function modelEfforts(endpoint: string, model: string): Effort[] {
  const provider = findProvider(endpoint)
  return ['default', ...(provider?.example === model.trim() ? provider.efforts : allEfforts)]
}
