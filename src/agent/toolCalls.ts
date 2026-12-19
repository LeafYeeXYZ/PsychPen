import type OpenAI from 'openai'

type Call = OpenAI.Chat.ChatCompletionMessageFunctionToolCall

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/** 按 index 累积，避免大 index 生成占位数组或把并行调用串到同一个调用上 */
export function appendToolCalls(parts: Map<number, Call>, deltas: unknown[]): Call[] {
  for (const value of deltas) {
    if (!isRecord(value)) throw new Error('工具调用分片格式不正确')
    if (!isNonNegativeInt(value.index)) {
      throw new Error('工具调用 index 必须是非负整数')
    }
    const index = value.index
    if (!parts.has(index) && parts.size >= 32) throw new Error('单次请求操作过多，请拆分任务')
    if (value.type !== undefined && value.type !== null && value.type !== 'function')
      throw new Error('不支持的工具调用类型')
    const call = parts.get(index) ?? {
      id: '',
      type: 'function',
      function: { name: '', arguments: '' },
    }
    if (value.id !== undefined && value.id !== null) {
      if (typeof value.id !== 'string') throw new Error('工具调用 ID 格式不正确')
      if (value.id) {
        if (call.id && call.id !== value.id) throw new Error('同一工具调用的 ID 不一致')
        call.id = value.id
      }
    }
    if (value.function !== undefined && value.function !== null) {
      if (!isRecord(value.function)) throw new Error('工具调用函数格式不正确')
      const fn = value.function
      for (const key of ['name', 'arguments'] as const) {
        const text = fn[key]
        if (text === undefined || text === null) continue
        if (typeof text !== 'string') throw new Error('工具调用函数分片必须是字符串')
        if (key === 'arguments') {
          call.function.arguments += text
        } else if (text) {
          if (call.function.name && call.function.name !== text)
            throw new Error('同一工具调用的函数名称不一致')
          call.function.name = text
        }
      }
    }
    parts.set(index, call)
  }
  return [...parts.entries()].toSorted(([a], [b]) => a - b).map(([, call]) => call)
}

export function isCompleteFunctionToolCall(value: unknown): value is Call {
  return (
    isRecord(value) &&
    value.type === 'function' &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    isRecord(value.function) &&
    typeof value.function.name === 'string' &&
    value.function.name.length > 0 &&
    typeof value.function.arguments === 'string'
  )
}
