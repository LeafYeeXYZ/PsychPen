import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { contextLimit } from '../src/agent/budget'
import type { Message } from '../src/agent/completion'
import { systemPrompt } from '../src/agent/prompt'
import type { CompletionUsage } from '../src/agent/responses'
import { runTurn } from '../src/agent/turn'
import { recordUsage, type ConversationUsage } from '../src/components/assistant/usage'
import { useData } from '../src/hooks/useData'
import { useNav } from '../src/hooks/useNav'
import { Funcs } from '../src/tools/enum'
import { funcsTools } from '../src/tools/tools'
import { call, completedResponse, type SentRequest } from './fixtures/responses'

vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false, setDisabled: vi.fn() }) },
}))

const marker = '[PsychPen 上下文压缩]'
const ai = { endpoint: 'https://api.openai.com/v1', model: '本轮模型', apiKey: 'local-test-key' }
const filter = call(Funcs.APPLY_FILTER, { filter_expression: ':::x::: > 1' })

// Provider token counts trigger the budget check without a large message fixture.
function reply(
  content: string,
  promptTokens = 12000,
  cachedTokens?: number,
  tool?: ReturnType<typeof call>,
) {
  return completedResponse(content, tool ? [tool] : [], promptTokens, cachedTokens)
}

function conversation(...responses: (Response | (() => Response))[]) {
  const request = vi.fn<typeof fetch>()
  for (const response of responses) {
    if (typeof response === 'function')
      request.mockImplementationOnce(() => Promise.resolve(response()))
    else request.mockResolvedValueOnce(response)
  }
  vi.stubGlobal('fetch', request)
  const controller = new AbortController()
  const confirm = vi.fn().mockResolvedValue(true)
  const shown: unknown[] = []
  let history: Message[] = []
  const usage: ConversationUsage[] = []
  function onUsage(value: CompletionUsage) {
    usage.push(recordUsage(usage.at(-1), value))
  }
  const send = (input: string) =>
    runTurn({
      ai,
      input,
      messages: history,
      signal: controller.signal,
      confirm,
      onUsage,
      onWaiting: vi.fn(),
      onMessages(next) {
        history = next
        shown.push(next.at(-1)?.content)
      },
    })
  function bodies() {
    return request.mock.calls.map(([url, init]) => {
      expect(url).toBe(ai.endpoint + '/responses')
      if (typeof init?.body !== 'string') throw new Error('缺少正文')
      const body: SentRequest = JSON.parse(init.body)
      expect(body.model).toBe(ai.model)
      expect(JSON.stringify(body.tools)).toBe(JSON.stringify(funcsTools))
      expect(body.instructions).toBe(systemPrompt)
      expect(init.body).not.toContain('仅保留在本地的值')
      expect(init.body).not.toContain(ai.apiKey)
      if (body.tool_choice === 'none') {
        expect(body.input.at(-1)?.role).toBe('user')
        expect(body.input.at(-1)?.content).toContain(marker)
      } else {
        expect(init.body).not.toContain(marker)
      }
      return body
    })
  }
  return { send, bodies, controller, confirm, shown, history: () => history, usage }
}

beforeEach(async () => {
  useNav.setState(useNav.getInitialState())
  useData.setState({ temporary: true })
  await useData.getState().setData([{ x: 1, 备注: '仅保留在本地的值' }, { x: 2 }, { x: 3 }])
})
afterEach(() => vi.unstubAllGlobals())

describe('通过当前模型压缩已发送的对话', () => {
  it('只归档旧轮次，压缩指令不进入后续对话，用量计入总数但不覆盖正式输入和缓存', async () => {
    const summary = '摘要甲，保留用户的 "分组" 要求'
    const chat = conversation(
      reply('首轮结论', contextLimit, 380000),
      reply(summary, 400123, 399000),
      reply('正式答复', 13456, 2048),
      reply('继续答复'),
    )
    await chat.send('首问标记')
    await chat.send('本轮未发给摘要模型的问题')
    expect(chat.usage).toHaveLength(3)
    expect(chat.usage[1].last).toEqual(chat.usage[0].last)
    expect(chat.usage[2]).toMatchObject({
      reportedTotal: contextLimit + 400123 + 13456 + 30,
      reportedCompaction: 400123 + 10,
      last: { promptTokens: 13456, cachedTokens: 2048 },
    })
    expect(chat.history().at(-1)?.promptTokens).toBe(13456)
    await chat.send('追加提问')
    const requests = chat.bodies()
    expect(requests).toHaveLength(4)
    const [original, compact, normal, followup] = requests
    expect(compact.tool_choice).toBe('none')
    expect(compact.input.slice(0, original.input.length)).toEqual(original.input)
    expect(compact.input.at(-2)?.content).toBe('首轮结论')
    expect(JSON.stringify(compact.input)).not.toContain('本轮未发给摘要模型的问题')
    expect(normal.input[0].content).toMatch(/^过往摘要（/)
    expect(normal.input[0].content).toContain(JSON.stringify(summary))
    expect(normal.input[0].content).toContain('本轮未发给摘要模型的问题')
    expect(normal.input[0].content).not.toContain('首问标记')
    expect(followup.input.slice(0, normal.input.length)).toEqual(normal.input)
    expect(chat.shown).not.toContain(summary)
    expect(chat.history().map((m) => m.content)).toEqual([
      '首问标记',
      '首轮结论',
      '本轮未发给摘要模型的问题',
      '正式答复',
      '追加提问',
      '继续答复',
    ])
  })

  it('压缩后从摘要重建上下文，下一轮仅续接正式答复的 ID', async () => {
    const chat = conversation(
      completedResponse('旧答复', [], contextLimit, 0, 'resp_old'),
      completedResponse('模型纪要', [], 12000, 0, 'resp_summary'),
      completedResponse('新答复', [], 12000, 0, 'resp_new'),
      reply('后续答复'),
    )
    await chat.send('最早提问')
    await chat.send('新问题')
    await chat.send('继续')
    const [, compact, normal, followup] = chat.bodies()
    expect(compact.tool_choice).toBe('none')
    expect(compact).not.toHaveProperty('previous_response_id')
    expect(normal).not.toHaveProperty('previous_response_id')
    expect(normal.input).toHaveLength(1)
    expect(normal.input[0].content).toContain('模型纪要')
    expect(normal.input[0].content).not.toContain('旧答复')
    expect(followup).toMatchObject({ previous_response_id: 'resp_new' })
    expect(followup.input).toEqual([{ role: 'user', content: '继续' }])
  })

  it('再次压缩只使用上次发出的摘要及更新内容，不恢复已被归档的原文', async () => {
    const chat = conversation(
      reply('已归档原答复', contextLimit),
      reply('前次模型纪要'),
      reply('第二轮结果', contextLimit),
      reply('合并后的模型纪要'),
      reply('第三轮结果'),
    )
    await chat.send('最早问题原文')
    await chat.send('第二轮任务')
    await chat.send('第三轮任务')
    const requests = chat.bodies()
    expect(requests.map((r) => r.tool_choice)).toEqual([
      undefined,
      'none',
      undefined,
      'none',
      undefined,
    ])
    const [, , second, nextArchive, third] = requests
    expect(nextArchive.input.slice(0, second.input.length)).toEqual(second.input)
    const archive = JSON.stringify(nextArchive.input)
    expect(archive).toContain('前次模型纪要')
    expect(archive).toContain('第二轮结果')
    expect(archive).not.toMatch(/最早问题原文|已归档原答复|第三轮任务/)
    expect(third.input[0].content).toContain('合并后的模型纪要')
    expect(third.input[0].content).not.toContain('前次模型纪要')
  })

  it('同轮跨阈值时只归档前一批操作，保留最新工具及回执，不重复执行已确认的筛选', async () => {
    const stats = call(Funcs.DESCRIPTION, { variables: ['x'], statistic: ['count'] }, 'stats')
    const chat = conversation(
      reply('', 12000, 0, filter),
      reply('', contextLimit, 390000, stats),
      reply('筛选操作已完成'),
      reply('统计完成'),
    )
    await chat.send('先筛选再做描述统计')
    const [, previous, compact, normal] = chat.bodies()
    expect(compact.tool_choice).toBe('none')
    expect(compact.input.slice(0, -1)).toEqual(previous.input)
    expect(normal.input).toEqual([
      { role: 'user', content: expect.stringContaining('筛选操作已完成') },
      stats,
      {
        type: 'function_call_output',
        call_id: stats.call_id,
        output: expect.stringContaining('| x | 2 |'),
      },
    ])
    expect(normal.input[0].content).toContain('先筛选再做描述统计')
    expect(chat.confirm).toHaveBeenCalledOnce()
    expect(useData.getState().dataRows).toHaveLength(2)
    expect(chat.history().filter((m) => m.role === 'tool')).toHaveLength(2)
  })

  it.each(['请求失败', '违规返回工具调用'])(
    '压缩时%s，使用本地摘要且不执行工具',
    async (reason) => {
      const failure =
        reason === '请求失败'
          ? new Response('私有错误信息', { status: 503 })
          : reply('不应采用的摘要', 20000, 5000, filter)
      const chat = conversation(reply('旧结论', contextLimit), failure, reply('完成'))
      await chat.send('保留班级分组')
      await chat.send('继续下一步')
      const [, compact, normal] = chat.bodies()
      expect(compact.tool_choice).toBe('none')
      expect(normal.input[0].content).toMatch(/^过往摘要（/)
      expect(normal.input[0].content).toContain('保留班级分组')
      expect(normal.input[0].content).not.toMatch(/不应采用的摘要|私有错误信息/)
      expect(chat.history().at(-1)?.content).toBe('完成')
      expect(chat.usage.at(-1)?.reportedCompaction).toBe(reason === '请求失败' ? 0 : 20010)
      expect(chat.confirm).not.toHaveBeenCalled()
      expect(useData.getState().filterExpression).toBe('')
    },
  )

  it('正式回答失败后重发同一问题，复用已生成的摘要且只计一次压缩用量', async () => {
    const chat = conversation(
      reply('原答复', contextLimit),
      reply('已经生成的摘要', 300000, 250000),
      new Response(null, { status: 503 }),
      reply('重试成功'),
    )
    await chat.send('原问题')
    await expect(chat.send('请继续')).rejects.toThrow('HTTP 503')
    expect(chat.history().map((m) => m.content)).toEqual(['原问题', '原答复'])
    await chat.send('请继续')
    const requests = chat.bodies()
    expect(requests).toHaveLength(4)
    expect(requests.filter((r) => r.tool_choice === 'none')).toHaveLength(1)
    expect(requests[2].input[0].content).toContain('已经生成的摘要')
    expect(requests[3].input).toEqual(requests[2].input)
    expect(chat.usage.at(-1)?.reportedCompaction).toBe(300010)
    expect(chat.history().at(-1)?.content).toBe('重试成功')
  })

  it('等待压缩时用户手动切换页面，停止发送基于旧工作区的正式请求', async () => {
    const chat = conversation(reply('原答复', contextLimit), () => {
      useNav.getState().setMainPage('变量')
      return reply('已压缩')
    })
    await chat.send('原问题')
    await expect(chat.send('读取当前页面')).rejects.toThrow('工作区已变更')
    expect(chat.bodies().map((r) => r.tool_choice)).toEqual([undefined, 'none'])
    expect(useNav.getState().activeMainPage).toBe('变量')
    expect(chat.history().map((m) => m.content)).toEqual(['原问题', '原答复'])
  })

  it('压缩流中途停止时取消读取，不再追加正式提问或显示半份摘要', async () => {
    const cancel = vi.fn()
    const stream = new ReadableStream({
      start(controller) {
        const chunk = { type: 'response.output_text.delta', delta: '摘要生成中' }
        controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(chunk) + '\n\n'))
      },
      cancel,
    })
    const chat = conversation(reply('旧答复', contextLimit), new Response(stream))
    await chat.send('旧问题')
    const pending = chat.send('取消的问题')
    await vi.waitFor(() => expect(stream.locked).toBe(true))
    chat.controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
    expect(chat.bodies().map((r) => r.tool_choice)).toEqual([undefined, 'none'])
    expect(chat.shown).not.toContain('摘要生成中')
    expect(chat.history().map((m) => m.content)).toEqual(['旧问题', '旧答复'])
  })
})
