import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { complete, type Message } from '../src/agent/completion'
import type { Connection } from '../src/agent/providers'
import { runTurn } from '../src/agent/turn'
import { useAnalysisState } from '../src/hooks/useAnalysisState'
import { useData } from '../src/hooks/useData'
import { Funcs } from '../src/tools/enum'

vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false, setDisabled: vi.fn() }) },
}))
afterEach(() => vi.unstubAllGlobals())
function body(init?: RequestInit): { input: unknown[]; tools: unknown[] } {
  if (typeof init?.body !== 'string') throw new Error('缺少请求体')
  return JSON.parse(init.body)
}
const ai = { endpoint: 'https://api.openai.com/v1', apiKey: 'test', model: 'gpt-6.3-astra' }
const reply = (...events: unknown[]) =>
  new Response(events.map((e) => 'event: event\ndata: ' + JSON.stringify(e) + '\n\n').join(''))
const call = {
  type: 'function_call',
  status: 'completed',
  call_id: 'call_1',
  name: Funcs.DESCRIPTION,
  arguments: JSON.stringify({ variables: ['x'] }),
}
const done = (...output: unknown[]) => ({
  type: 'response.completed',
  response: {
    id: 'answer',
    output,
    status: 'completed',
    usage: { input_tokens: 60, output_tokens: 9, total_tokens: 69 },
  },
})
const message = {
  type: 'message',
  role: 'assistant',
  status: 'completed',
  phase: 'final_answer',
  content: [{ type: 'output_text', text: '完成' }],
}
describe('Responses', () => {
  it('无状态接口按同一批次回传加密项和工具输出，界面和导出只含公开结果', async () => {
    useData.setState({ temporary: true })
    await useData.getState().setData([{ x: 2 }, { x: 4 }, { x: 6 }])
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        reply(
          { type: 'response.output_item.added', item: call },
          {
            type: 'response.completed',
            response: {
              ...done({ type: 'reasoning', encrypted_content: 'opaque-context', summary: [] }, call)
                .response,
              store: false,
            },
          },
        ),
      )
      .mockResolvedValueOnce(
        reply(
          { type: 'response.output_text.delta', delta: '完' },
          { type: 'response.output_text.delta', delta: '成' },
          done(message),
        ),
      )
    vi.stubGlobal('fetch', request)
    const usage = vi.fn()
    let history: Message[] = []
    await runTurn({
      ai,
      messages: [],
      input: '描述 x',
      signal: new AbortController().signal,
      confirm: vi.fn(),
      onWaiting: vi.fn(),
      onMessages: (ms) => {
        history = ms
      },
      onUsage: usage,
    })
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[0][0]).toBe(ai.endpoint + '/responses')
    const sent = body(request.mock.calls[1][1])
    expect(sent).toMatchObject({ stream: true, model: ai.model })
    expect(sent).not.toHaveProperty('previous_response_id')
    expect(sent.tools[0]).toMatchObject({
      type: 'function',
      name: expect.any(String),
      parameters: expect.any(Object),
    })
    expect(sent.input.slice(-3)).toMatchObject([
      { type: 'reasoning', encrypted_content: 'opaque-context' },
      { type: 'function_call', call_id: call.call_id },
      {
        type: 'function_call_output',
        call_id: call.call_id,
        output: expect.stringContaining('描述统计'),
      },
    ])
    expect(JSON.stringify(history)).not.toContain('opaque-context')
    expect(history.at(-1)?.content).toBe('完成')
    expect(useAnalysisState.getState().report).toContain('描述统计')
    expect(usage).toHaveBeenCalledWith({ totalTokens: 69, promptTokens: 60 })
  })
  it.each([
    [{ type: 'response.output_item.done', item: call }],
    [{ type: 'response.incomplete' }],
    [{ type: 'response.failed' }],
    [done(call, call)],
    [done()],
    [done(call, { ...message, content: [{ type: 'refusal', refusal: '拒绝' }] })],
    [done({ ...call, call_id: '' })],
    [done({ ...call, arguments: 1 })],
    [done({ ...call, name: '' })],
    [done(...Array.from({ length: 33 }, (_, i) => ({ ...call, call_id: String(i) })))],
    [{ type: 'response.created', response: { id: 'wrong' } }, done(call)],
    [done({ ...call, status: 'in_progress' })],
    [{ type: 'response.output_text.delta', delta: 'a' }, done(message)],
    [done(call), { type: 'response.output_text.delta', delta: 'x' }],
  ])('未完成、重复或矛盾的流不能触发操作 %#', async (...events) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(...events)))
    await expect(
      complete(ai, '', [], new AbortController().signal, vi.fn(), vi.fn()),
    ).rejects.toThrow()
  })
  it('摘要禁用工具并保留用量，自定义地址也使用 Responses', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(reply(done(message)))
      .mockResolvedValueOnce(reply(done(message)))
    vi.stubGlobal('fetch', request)
    const usage = vi.fn()
    await complete(ai, '', [], new AbortController().signal, vi.fn(), usage, 'compaction')
    expect(body(request.mock.calls[0][1])).toMatchObject({
      tool_choice: 'none',
    })
    expect(usage).toHaveBeenCalledWith(expect.objectContaining({ purpose: 'compaction' }))
    await complete(
      { ...ai, endpoint: 'https://other.example/v1' },
      '',
      [],
      new AbortController().signal,
      vi.fn(),
      vi.fn(),
    )
    expect(request.mock.calls[1][0]).toBe('https://other.example/v1/responses')
  })
})

function conversation(endpoint: string, ...responses: Response[]) {
  const request = vi.fn<typeof fetch>()
  for (const response of responses) request.mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', request)
  let history: Message[] = []
  const connection: Connection = { ...ai, endpoint, model: 'custom' }
  const submit = (input: string, current = connection) =>
    runTurn({
      ai: current,
      messages: history,
      input,
      signal: new AbortController().signal,
      confirm: vi.fn(),
      onMessages: (messages) => {
        history = messages
      },
      onWaiting: vi.fn(),
      onUsage: vi.fn(),
    })
  return {
    submit,
    connection,
    history: () => history,
    bodies: () => request.mock.calls.map(([, init]) => body(init)),
  }
}

function answer(id: string, ...output: unknown[]) {
  return reply({ type: 'response.completed', response: { ...done(...output).response, id } })
}

describe('Responses 多轮续接', () => {
  it.each([
    ai.endpoint,
    'https://dashscope.aliyuncs.com/compatible-mode/v1',
    'https://custom.example/v1',
  ])('%s 连续调用时只追加新回执，追问仅发送新问题，每轮保留指令和工具', async (endpoint) => {
    const chat = conversation(
      endpoint,
      answer('resp_a', { ...call, name: Funcs.NAV_TO_DATA_VIEW, arguments: '{}' }),
      answer('resp_b', message),
      answer('resp_c', message),
    )
    await chat.submit('打开数据页')
    await chat.submit('下一步', { ...chat.connection, effort: 'high' })
    const [first, second, third] = chat.bodies()
    expect(first).not.toHaveProperty('previous_response_id')
    expect(first).not.toHaveProperty('store', false)
    expect(second).toMatchObject({
      previous_response_id: 'resp_a',
      input: [{ type: 'function_call_output', call_id: call.call_id }],
    })
    expect(third).toMatchObject({
      previous_response_id: 'resp_b',
      input: [{ role: 'user', content: '下一步' }],
      reasoning: { effort: 'high' },
    })
    for (const sent of [second, third]) {
      expect(sent.input).toHaveLength(1)
      expect(sent).toMatchObject({ instructions: expect.any(String), tools: first.tools })
    }
    expect(JSON.stringify(chat.history())).not.toContain('resp_a')
  })
  it('DeepSeek 即使返回 ID 也回传完整输入，保留推理项但不展示', async () => {
    const reasoning = {
      type: 'reasoning',
      content: [{ type: 'reasoning_text', text: '内部思考' }],
      summary: [],
    }
    const chat = conversation(
      'https://api.deepseek.com/v1/',
      answer('resp_a', reasoning, message),
      answer('resp_b', message),
    )
    await chat.submit('问题一')
    await chat.submit('问题二')
    const [first, second] = chat.bodies()
    expect(second).not.toHaveProperty('previous_response_id')
    expect(second.input).toEqual([
      ...first.input,
      reasoning,
      { role: 'assistant', content: '完成', phase: 'final_answer' },
      { role: 'user', content: '问题二' },
    ])
    expect(JSON.stringify(chat.history())).not.toContain('内部思考')
  })
  it.each([
    [400, { param: 'previous_response_id', code: 'unsupported_parameter' }, true],
    [422, { message: 'previous_response_id is not supported' }, true],
    [404, { code: 'previous_response_not_found' }, false],
    [400, { message: "Previous response with id 'resp_a' not found." }, false],
  ] as const)(
    '仅在续接被拒时用完整上下文重试，区分接口无状态和 ID 过期 %#',
    async (status, error, unsupported) => {
      const chat = conversation(
        'https://custom.example/v1',
        answer('resp_a', message),
        Response.json({ error }, { status }),
        answer('resp_b', message),
        answer('resp_c', message),
      )
      await chat.submit('问题一')
      await chat.submit('问题二')
      await chat.submit('问题三')
      const [first, attempt, retry, next] = chat.bodies()
      expect(attempt).toMatchObject({ previous_response_id: 'resp_a' })
      expect(retry).not.toHaveProperty('previous_response_id')
      expect(retry.input).toEqual([
        ...first.input,
        { role: 'assistant', content: '完成', phase: 'final_answer' },
        ...attempt.input,
      ])
      if (unsupported) {
        expect(next).not.toHaveProperty('previous_response_id')
        expect(next.input).toHaveLength(5)
      } else
        expect(next).toMatchObject({
          previous_response_id: 'resp_b',
          input: [{ role: 'user', content: '问题三' }],
        })
    },
  )
  it('续接时其他参数错误不会重试或暴露原始报错，下一次仍从成功的回复继续', async () => {
    const chat = conversation(
      ai.endpoint,
      answer('resp_a', message),
      Response.json(
        { error: { param: 'reasoning.effort', message: '机密内容 previous_response_id' } },
        { status: 400 },
      ),
      answer('resp_b', message),
    )
    await chat.submit('问题一')
    await expect(chat.submit('失败')).rejects.toThrow('HTTP 400')
    await chat.submit('重试')
    expect(chat.bodies()[2]).toMatchObject({
      previous_response_id: 'resp_a',
      input: [{ role: 'user', content: '重试' }],
    })
  })
  it('回传工具结果时续接过期，只重发完整输入，不重复执行工具', async () => {
    const chat = conversation(
      ai.endpoint,
      answer('resp_a', { ...call, name: Funcs.NAV_TO_DATA_VIEW, arguments: '{}' }),
      Response.json({ error: { code: 'previous_response_not_found' } }, { status: 400 }),
      answer('resp_b', message),
    )
    await chat.submit('打开数据页')
    const [first, attempt, retry] = chat.bodies()
    expect(attempt.input).toHaveLength(1)
    expect(retry.input).toEqual([
      ...first.input,
      {
        type: 'function_call',
        call_id: call.call_id,
        name: Funcs.NAV_TO_DATA_VIEW,
        arguments: '{}',
      },
      ...attempt.input,
    ])
    expect(chat.history().filter((m) => m.role === 'tool')).toHaveLength(1)
  })
  it('完整输入重试再次失败时立即停止', async () => {
    const unavailable = Response.json(
      { error: { param: 'previous_response_id', code: 'unsupported_parameter' } },
      { status: 400 },
    )
    const chat = conversation(
      ai.endpoint,
      answer('resp_a', message),
      unavailable,
      unavailable.clone(),
    )
    await chat.submit('问题一')
    await expect(chat.submit('问题二')).rejects.toThrow('HTTP 400')
    expect(chat.bodies()).toHaveLength(3)
  })
  it('跨连接不复用响应 ID 和隐式推理内容', async () => {
    const chat = conversation(
      ai.endpoint,
      answer('resp_a', { type: 'reasoning', encrypted_content: 'private' }, message),
      answer('resp_b', message),
    )
    await chat.submit('问题一')
    await chat.submit('问题二', { ...chat.connection, apiKey: 'changed' })
    const [, second] = chat.bodies()
    expect(second).not.toHaveProperty('previous_response_id')
    expect(second.input).toHaveLength(3)
    expect(JSON.stringify(second.input)).not.toContain('private')
  })
})
