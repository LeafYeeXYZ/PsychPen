import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { complete } from '../src/agent/completion'

function chat() {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  const controller = new AbortController()
  const onUsage = vi.fn()
  const submit = () =>
    complete(
      { endpoint: 'https://example.invalid/v1', apiKey: 'mock', model: 'test' },
      '提示',
      [{ role: 'user', content: '解释结果' }],
      controller.signal,
      vi.fn(),
      onUsage,
    )
  return { request, controller, onUsage, submit }
}

function stream(...chunks: unknown[]) {
  const events = chunks.map((chunk) => 'data: ' + JSON.stringify(chunk) + '\n\n')
  return new Response(events.join('') + 'data: [DONE]\n\n')
}

const unsupported = { code: 'unsupported_parameter', param: 'previous_response_id' }
const done = {
  type: 'response.completed',
  response: {
    status: 'completed',
    output: [
      {
        type: 'message',
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text: '完成' }],
      },
    ],
  },
}

afterEach(() => vi.unstubAllGlobals())

describe('Responses 错误处理', () => {
  it.each([
    [400, { code: 'context_length_exceeded' }, '上下文长度'],
    [422, { param: 'tools[0].parameters' }, '工具调用'],
    [400, { param: 'reasoning.effort' }, 'HTTP 400'],
    [400, { message: 'Unsupported parameter: reasoning.effort.other' }, 'HTTP 400'],
    [401, unsupported, 'HTTP 401'],
    [429, unsupported, 'HTTP 429'],
    [503, unsupported, 'HTTP 503'],
  ])('不重发其他失败请求或回显错误原文（HTTP %i）', async (status, fields, hint) => {
    const { request, submit } = chat()
    const error = { message: '机密记录包含 reasoning.effort', ...fields }
    request.mockResolvedValueOnce(Response.json({ error }, { status }))
    const result = submit()
    await expect(result).rejects.toThrow(hint)
    await expect(result).rejects.not.toThrow('机密记录')
    expect(request).toHaveBeenCalledOnce()
  })
  it('错误响应超出字节限制后取消读取，忽略部分内容', async () => {
    const { request, submit } = chat()
    const cancel = vi.fn()
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ error: unsupported })))
        controller.enqueue(new Uint8Array(8192))
      },
      cancel,
    })
    request.mockResolvedValueOnce(new Response(body, { status: 400 }))
    await expect(submit()).rejects.toThrow('HTTP 400')
    expect(cancel).toHaveBeenCalledOnce()
    expect(request).toHaveBeenCalledOnce()
  })
  it('读取错误响应期间仍可随时停止', async () => {
    const { request, controller, submit } = chat()
    const cancel = vi.fn()
    const body = new ReadableStream({ cancel })
    request.mockResolvedValueOnce(new Response(body, { status: 400 }))
    const result = submit()
    await vi.waitFor(() => expect(body.locked).toBe(true))
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
    expect(body.locked).toBe(false)
    expect(request).toHaveBeenCalledOnce()
  })
})

describe('Responses 流式状态', () => {
  it.each([
    [undefined, {}],
    [{ total_tokens: 25 }, { totalTokens: 25 }],
    [{ input_tokens: 40 }, { promptTokens: 40 }],
    [
      { input_tokens: 40, total_tokens: 55, input_tokens_details: { cached_tokens: 0 } },
      { promptTokens: 40, totalTokens: 55, cachedTokens: 0 },
    ],
    [
      { input_tokens: 800, output_tokens: 10, input_tokens_details: { cached_tokens: 300 } },
      { promptTokens: 800, totalTokens: 810, cachedTokens: 300 },
    ],
    [
      { input_tokens: 20, input_tokens_details: { cached_tokens: 25 }, total_tokens: 10 },
      { promptTokens: 20 },
    ],
    [
      { input_tokens: 20, total_tokens: 10, output_tokens: 4 },
      { promptTokens: 20, totalTokens: 24 },
    ],
    [
      { input_tokens: 10, input_tokens_details: { cached_tokens: 0.1 }, output_tokens: -1 },
      { promptTokens: 10 },
    ],
    [{ input_tokens: '12', total_tokens: Number.MAX_SAFE_INTEGER + 1 }, {}],
  ])('每次成功请求只上报一次已验证的用量 %j', async (usage, expected) => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(stream({ ...done, response: { ...done.response, usage } }))
    await submit()
    expect(onUsage.mock.calls).toEqual([[expected]])
  })
  it('回复中途出错时不回显错误内容、不重发、不计入未完成的用量', async () => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(
      stream(
        { type: 'response.output_text.delta', delta: '片段' },
        { type: 'error', ...unsupported, message: '机密记录' },
      ),
    )
    await expect(submit()).rejects.toThrow(/^AI 服务未能完成回复，未执行工具$/)
    expect(request).toHaveBeenCalledOnce()
    expect(onUsage).not.toHaveBeenCalled()
  })
  it('已收到工具调用后再收到拒答也不能执行', async () => {
    const { request, submit } = chat()
    request.mockResolvedValueOnce(
      stream(
        {
          type: 'response.output_item.done',
          item: { type: 'function_call', call_id: 'a', name: 'nav_to_data_view', arguments: '{}' },
        },
        { type: 'response.refusal.delta', delta: '拒答内容' },
      ),
    )
    await expect(submit()).rejects.toThrow('拒绝')
    expect(request).toHaveBeenCalledOnce()
  })
})
