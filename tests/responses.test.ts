import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { complete, type Message } from '../src/agent/completion'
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
describe('官方 OpenAI Responses', () => {
  it('按同一批次回传加密项和工具输出，工作区回填，界面和导出只含公开结果', async () => {
    useData.setState({ temporary: true })
    await useData.getState().setData([{ x: 2 }, { x: 4 }, { x: 6 }])
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        reply(
          { type: 'response.output_item.added', item: call },
          done({ type: 'reasoning', encrypted_content: 'opaque-context', summary: [] }, call),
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
    expect(sent).toMatchObject({ store: false, stream: true, model: ai.model })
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
    [done({ ...call, status: 'in_progress' })],
    [{ type: 'response.output_text.delta', delta: 'a' }, done(message)],
    [done(call), { type: 'response.output_text.delta', delta: 'x' }],
  ])('未完成、重复或矛盾的流不能触发操作 %#', async (...events) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(...events)))
    await expect(
      complete(ai, '', [], new AbortController().signal, vi.fn(), vi.fn()),
    ).rejects.toThrow()
  })
  it('摘要禁用工具并保留用量，非官方地址不切换协议', async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(reply(done(message)))
      .mockResolvedValueOnce(
        new Response(
          'data: {"choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',
        ),
      )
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
    expect(request.mock.calls[1][0]).toBe('https://other.example/v1/chat/completions')
  })
})
