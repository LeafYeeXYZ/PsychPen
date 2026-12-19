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
      [{ role: 'user', content: '解释 stream_options' }],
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

const unsupported = { code: 'unsupported_parameter', param: 'stream_options' }
const unsupportedResponse = () => Response.json({ error: unsupported }, { status: 400 })
const done = { choices: [{ index: 0, delta: { content: '完成' }, finish_reason: 'stop' }] }
const call = {
  index: 0,
  id: 'a',
  type: 'function',
  function: { name: 'nav_to_data_view', arguments: '{}' },
}

afterEach(() => vi.unstubAllGlobals())

describe('Chat Completions 错误处理', () => {
  it('压缩沿用同一连接的流式用量兼容设置，第一次遇到拒绝也不会重发压缩请求', async () => {
    const ai = { endpoint: 'https://example.invalid/v1', apiKey: 'mock', model: 'test' }
    const signal = new AbortController().signal
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(unsupportedResponse())
      .mockResolvedValueOnce(stream(done))
      .mockResolvedValueOnce(stream(done))
      .mockResolvedValueOnce(unsupportedResponse())
    vi.stubGlobal('fetch', request)
    const compress = (connection: typeof ai) =>
      complete(connection, '提示', [], signal, undefined, vi.fn(), 'compaction')
    await complete(ai, '提示', [], signal, vi.fn(), vi.fn())
    await compress(ai)
    await expect(compress({ ...ai })).rejects.toThrow('流式用量')
    const flags = request.mock.calls.map(([, init]) => {
      if (typeof init?.body !== 'string') throw new Error('缺少正文')
      const payload: Record<string, unknown> = JSON.parse(init.body)
      return [payload.tool_choice, !!payload.stream_options]
    })
    expect(flags).toEqual([
      [undefined, true],
      [undefined, false],
      ['none', false],
      ['none', true],
    ])
  })

  it.each([
    [400, unsupported],
    [422, { code: 'unknown_parameter', param: 'stream_options.include_usage' }],
    [400, 'json: unknown field "stream_options"'],
    [400, { message: "'stream_options' is not supported by this model." }],
  ])('明确拒绝流式用量选项时仅删去该字段再请求（HTTP %i）', async (status, error) => {
    const { request, submit } = chat()
    request
      .mockResolvedValueOnce(Response.json({ error }, { status }))
      .mockResolvedValueOnce(stream(done))
    await expect(submit()).resolves.toEqual({ content: '完成', calls: [] })
    expect(request).toHaveBeenCalledTimes(2)
    const [first, next] = request.mock.calls.map(([, init]) => {
      if (typeof init?.body !== 'string') throw new Error('请求缺少正文')
      const body: Record<string, unknown> = JSON.parse(init.body)
      return body
    })
    expect(first.stream_options).toEqual({ include_usage: true })
    expect(next).not.toHaveProperty('stream_options')
    expect({ ...next, stream_options: first.stream_options }).toEqual(first)
  })
  it('再次被拒绝时停止重试', async () => {
    const { request, submit } = chat()
    request.mockImplementation(() =>
      Promise.resolve(Response.json({ error: unsupported }, { status: 400 })),
    )
    await expect(submit()).rejects.toThrow('流式用量')
    expect(request).toHaveBeenCalledTimes(2)
  })
  it.each([
    [400, { code: 'context_length_exceeded' }, '上下文长度'],
    [422, { param: 'tools[0].function.parameters' }, '工具调用'],
    [400, { param: 'stream_options' }, 'HTTP 400'],
    [400, { message: 'Unsupported parameter: stream_options.other' }, 'HTTP 400'],
    [401, unsupported, 'HTTP 401'],
    [429, unsupported, 'HTTP 429'],
    [503, unsupported, 'HTTP 503'],
  ])('不重发其他失败请求或回显错误原文（HTTP %i）', async (status, fields, hint) => {
    const { request, submit } = chat()
    const error = { message: '机密记录包含 stream_options', ...fields }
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

describe('Chat Completions 流式状态', () => {
  it('累计用量和结束用量仅计一次，忽略后续无效用量', async () => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(
      stream(
        { choices: [{ index: 0, delta: { refusal: null } }], usage: { total_tokens: 10 } },
        { ...done, usage: { total_tokens: 12 } },
        { choices: [], usage: { prompt_tokens: 8, completion_tokens: 4 } },
        { choices: [], usage: { total_tokens: 2.5 } },
      ),
    )
    await submit()
    expect(onUsage.mock.calls).toEqual([[{ totalTokens: 12, promptTokens: 8 }]])
  })
  it('分片包含输入和缓存，最终仅上报总量时保留两项明细', async () => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(
      stream(
        { ...done, usage: { prompt_tokens: 800, prompt_tokens_details: { cached_tokens: 500 } } },
        { choices: [], usage: { total_tokens: 900 } },
        { choices: [], usage: { total_tokens: 400, cached_tokens: 999 } },
      ),
    )
    await submit()
    expect(onUsage.mock.calls).toEqual([
      [{ totalTokens: 900, promptTokens: 800, cachedTokens: 500 }],
    ])
  })
  it.each([
    [undefined, {}],
    [{ total_tokens: 25 }, { totalTokens: 25 }],
    [{ prompt_tokens: 40 }, { promptTokens: 40 }],
    [
      { prompt_tokens: 40, total_tokens: 55, prompt_tokens_details: { cached_tokens: 0 } },
      { promptTokens: 40, totalTokens: 55, cachedTokens: 0 },
    ],
    [
      { prompt_cache_hit_tokens: 25, prompt_cache_miss_tokens: 15, completion_tokens: 10 },
      { promptTokens: 40, totalTokens: 50, cachedTokens: 25 },
    ],
    [
      { input_tokens: 800, output_tokens: 10, input_tokens_details: { cached_tokens: 300 } },
      { promptTokens: 800, totalTokens: 810, cachedTokens: 300 },
    ],
    [{ prompt_tokens: 20, cached_tokens: 25, total_tokens: 10 }, { promptTokens: 20 }],
    [
      { prompt_tokens: 20, total_tokens: 10, completion_tokens: 4 },
      { promptTokens: 20, totalTokens: 24 },
    ],
    [{ prompt_tokens: 10, cached_tokens: 0.1, completion_tokens: -1 }, { promptTokens: 10 }],
    [{ prompt_tokens: '12', total_tokens: Number.MAX_SAFE_INTEGER + 1 }, {}],
  ])('每次成功请求只上报一次已验证的用量 %j', async (usage, expected) => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(stream({ ...done, usage }))
    await submit()
    expect(onUsage.mock.calls).toEqual([[expected]])
  })
  it('回复中途出错时不回显错误内容、不重发、不计入未完成的用量', async () => {
    const { request, submit, onUsage } = chat()
    request.mockResolvedValueOnce(
      stream(
        { choices: [{ index: 0, delta: { content: '片段' } }], usage: { total_tokens: 10 } },
        { error: { ...unsupported, message: '机密记录' } },
      ),
    )
    await expect(submit()).rejects.toThrow(/^聊天服务返回错误，已停止本次回复$/)
    expect(request).toHaveBeenCalledOnce()
    expect(onUsage).not.toHaveBeenCalled()
  })
  it('已收到工具调用后再收到拒答也不能执行', async () => {
    const { request, submit } = chat()
    request.mockResolvedValueOnce(
      stream(
        { choices: [{ index: 0, delta: { tool_calls: [call] } }] },
        { choices: [{ index: 0, delta: { refusal: '拒答内容' }, finish_reason: 'tool_calls' }] },
      ),
    )
    await expect(submit()).rejects.toThrow('拒绝')
    expect(request).toHaveBeenCalledOnce()
  })
  it('单独的拒答显示明确信息', async () => {
    const { request, submit } = chat()
    request.mockResolvedValueOnce(
      stream({ choices: [{ index: 0, delta: { refusal: '拒答内容' }, finish_reason: 'stop' }] }),
    )
    await expect(submit()).rejects.toThrow('拒绝')
  })
})
