import { describe, expect, it, vi } from 'vite-plus/test'

import { compactTarget, contextLimit, contextWindow, estimateTokens } from '../src/agent/budget'
import type { Message } from '../src/agent/completion'
import { applyModelSummary, prepareHistory, checkToolBatch } from '../src/agent/history'
import { systemPrompt, workspaceSnapshot } from '../src/agent/prompt'
import { appendToolCalls } from '../src/agent/toolCalls'
import { showProcessing, useProcessing } from '../src/hooks/useProcessing'
import { variablePage } from '../src/tools/funcs/variable/info'

function turn(id: string, content: string, args = '{}'): Message[] {
  return [
    { id: id + '-question', role: 'user', content: '问题' + id },
    {
      id: id + '-call',
      role: 'assistant',
      content: '',
      tool_calls: [
        { type: 'function', id, function: { name: 'get_user_stat_result', arguments: args } },
      ],
    },
    {
      id: id + '-answer',
      role: 'tool',
      tool_call_id: id,
      content,
      display: { label: '统计', kind: 'report', revision: 2 },
    },
  ]
}

const snapshot = workspaceSnapshot({
  vars: [{ name: '仅当前工作区的变量', mean: 1.25 }],
  page: '数据视图',
  revision: 2,
  filterExpression: '',
  totalCount: 12,
  usableCount: 12,
})
function user(content: string): Message {
  return { role: 'user', id: 'u', content }
}
function answer(promptTokens?: number): Message {
  return { role: 'assistant', id: 'a', content: '答复', promptTokens }
}

describe('助手发送的上下文', () => {
  it('按 1M 规划，超过 200k 目标但未到 400k 触发线时保留完整报告', () => {
    expect(contextWindow).toBe(1_000_000)
    expect(contextLimit).toBe(400_000)
    expect(compactTarget).toBe(200_000)
    const long = '分析结果'.repeat(20000)
    const history = ['a', 'b', 'c'].flatMap((id) => turn(id, long))
    const { messages: sent, tokens } = prepareHistory(history, snapshot)
    expect(tokens).toBeGreaterThan(compactTarget)
    expect(tokens).toBeLessThan(contextLimit)
    expect(sent).toHaveLength(history.length)
    const results = sent.filter((m) => m.role === 'tool')
    expect(results.map((m) => m.tool_call_id)).toEqual(['a', 'b', 'c'])
    for (const result of results) {
      expect(result.content).toContain(long)
      expect(result.content).not.toContain('报告已截断')
      expect(result).not.toHaveProperty('display')
    }
    expect(history.at(-1)?.content).toBe(long)
    expect(history.at(-1)).not.toHaveProperty('workspace')
  })

  it('按实测前缀和新增内容之和触发，既不累加重复输入也不扣减命中的 tokens', () => {
    const first = prepareHistory([user('第一问')], snapshot)
    const appended = (n: number) =>
      prepareHistory([...first.history, answer(n), user('再问')], snapshot)
    const growth = appended(10_000).tokens - 10_000
    expect(growth).toBeGreaterThan(0)
    const below = appended(contextLimit - growth - 1)
    expect(below.archive).toBeUndefined()
    expect(below.tokens).toBe(contextLimit - 1)
    expect(below.messages).toHaveLength(3)
    expect(below.history.at(-1)?.compaction).toBeUndefined()
    const reached = appended(contextLimit - growth)
    expect(reached.archive?.map((item) => item.role)).toEqual(['user', 'assistant'])
    expect(reached.messages).toHaveLength(1)
    expect(reached.messages[0].content).toContain('过往摘要')
    expect(reached.messages[0].content).toContain('第一问')
    expect(reached.messages[0].content).toContain('再问')
    expect(reached.messages[0].content).toContain('仅当前工作区的变量')
    expect(reached.history).toHaveLength(3)
    expect(reached.history.at(-1)?.compaction).toBeDefined()
    expect(reached.tokens).toBeLessThan(compactTarget)
    const next = prepareHistory([...reached.history, answer(), user('下一问')], snapshot)
    expect(next.messages.slice(0, reached.messages.length)).toEqual(reached.messages)
    expect(next.history.at(-1)?.compaction).toBeUndefined()
    expect(JSON.stringify(next.messages)).not.toContain('promptTokens')
    expect(next.messages.at(-1)?.content).toBe('下一问')
  })

  it('二次压缩的请求与失败回退仅使用上轮摘要和新增归档消息，排除保留的最近轮次', () => {
    const large = '测'.repeat(75000)
    const history = Array.from({ length: 6 }, (_, i) => turn(String(i), large)).flat()
    const first = applyModelSummary(prepareHistory(history, snapshot), '已完成前期分析')
    expect(first.history.at(-1)?.compaction?.method).toBe('model')
    const next = prepareHistory([...first.history, answer(contextLimit), user('后续')], snapshot)
    expect(next.archive).toEqual(first.messages.slice(0, 3))
    expect(next.messages[0].content).toContain('已完成前期分析')
    expect(next.messages[0].content).toContain('问题4')
    expect(JSON.stringify(next.messages)).not.toContain('问题0')
    expect(next.history.at(-1)?.compaction?.method).toBe('fallback')
    const final = applyModelSummary(next, '新摘要')
    expect(final.messages[0].content).toContain('新摘要')
    expect(final.messages[0].content).not.toContain('已完成前期分析')
    expect(final.messages.slice(1)).toEqual(next.messages.slice(1))
    expect(final.archive).toBeUndefined()
    expect(applyModelSummary(final, '重复摘要')).toBe(final)
  })

  it('超过旧字符阈值的多轮对话按整轮汇总，保留完整的近期调用，后续请求沿用摘要', () => {
    const history = Array.from({ length: 6 }, (_, i) => turn(String(i), '好'.repeat(75000))).flat()
    const first = prepareHistory(history, snapshot)
    expect(first.tokens).toBeLessThan(compactTarget)
    expect(first.tokens).toBeGreaterThan(150000)
    expect(first.messages[0].content).toContain('过往摘要')
    expect(first.messages[0].content).toContain('问题0')
    expect(first.messages.map((m) => m.role)).toEqual(
      Array.from({ length: 2 }, () => ['user', 'assistant', 'tool']).flat(),
    )
    expect(first.messages.filter((m) => m.role === 'tool').map((m) => m.tool_call_id)).toEqual([
      '4',
      '5',
    ])
    expect(first.history[0].content).toBe('问题0')
    expect(first.history.length).toEqual(history.length)
    const second = prepareHistory([...first.history, answer(), user('继续')], snapshot)
    expect(second.messages.slice(0, first.messages.length)).toEqual(first.messages)
    const third = prepareHistory(
      [...second.history, answer(contextLimit), user('还有呢')],
      snapshot,
    )
    expect(third.messages[0].content).toContain('问题0')
    expect(JSON.stringify(third.messages).match(/问题0/g)).toHaveLength(1)
    expect(JSON.stringify(third.messages).match(/过往摘要/g)).toHaveLength(1)
    expect(third.history.at(-1)?.compaction?.firstUser).toBeGreaterThan(
      first.history.at(-1)?.compaction?.firstUser ?? 0,
    )
  })

  it('同轮多个工具批次超过阈值，保留最新一批及其调用前的工作区，提问只发一次', () => {
    const start = turn('唯一目标', '前期报告'.repeat(65000))
    start[0].workspace = snapshot
    const changed = {
      ...snapshot,
      revision: 3,
      page: '第一次操作之后',
      json: '{"revision":3,"page":"第一次操作之后"}',
    }
    start[2].workspace = changed
    const second = turn('下批', '最新报告'.repeat(40000)).slice(1)
    const next = prepareHistory([...start, ...second], {
      ...snapshot,
      page: '后续操作之后',
      revision: 4,
      json: '{"revision":4,"page":"后续操作之后"}',
    })
    expect(next.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'tool'])
    expect(next.messages[0].content).toContain('第一次操作之后')
    expect(next.messages[0].content).toContain('过往摘要')
    expect(JSON.stringify(next.messages).match(/唯一目标/g)).toHaveLength(1)
    expect(next.messages.at(-1)?.content).toContain(second[1].content)
    expect(next.messages.at(-1)?.content).toContain('后续操作之后')
    expect(next.messages.at(-1)?.content).toContain('历史结果，数据已变更')
    expect(next.history[2].content).toBe(start[2].content)
  })

  it('同轮服务商实测超出本地估算，也会压缩旧批次', () => {
    const start = turn('首批', 'x'.repeat(600000))
    const second = turn('末批', '答案').slice(1)
    second[0].promptTokens = 399_990
    const result = prepareHistory([...start, ...second], snapshot)
    expect(result.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'tool'])
    expect(result.history.at(-1)?.compaction).toBeDefined()
    // The fixed system prompt and tool schemas grow with the method catalog.
    const baseline = prepareHistory(turn('末批', '答案'), snapshot)
    expect(result.tokens).toBeLessThan(baseline.tokens + 1000)
    expect(result.tokens).toBeLessThanOrEqual(compactTarget)
  })

  it('单轮大量工具批次也按 200k 目标保留最近的多个完整批次', () => {
    const history = Array.from({ length: 8 }, (_, i) =>
      turn(String(i), '值'.repeat(53_000)).slice(i ? 1 : 0),
    ).flat()
    const prepared = prepareHistory(history, snapshot)
    const result = applyModelSummary(prepared, '摘要'.repeat(750))
    const ids = (messages: typeof result.messages) =>
      messages.filter((message) => message.role === 'tool').map((message) => message.tool_call_id)
    expect(ids(prepared.archive ?? [])).toEqual(['0', '1', '2', '3', '4'])
    expect(ids(result.messages)).toEqual(['5', '6', '7'])
    expect(result.tokens).toBeLessThanOrEqual(compactTarget)
    expect(result.messages[0].content).toContain('问题0')
  })

  it('按新起点附带的完整工作区及摘要预留容量', () => {
    const wide = workspaceSnapshot({
      vars: [{ name: '宽表', missingValues: ['缺'.repeat(12500)] }],
      page: '数据',
      revision: 2,
      filterExpression: '',
      totalCount: 12,
      usableCount: 12,
    })
    const history = Array.from({ length: 410 }, () => [
      { ...user('文'.repeat(1000)), workspace: wide },
      answer(),
    ]).flat()
    const prepared = prepareHistory([...history, user('继续')], wide)
    const after = applyModelSummary(prepared, '摘'.repeat(1500))
    expect(after.history.at(-1)?.compaction?.method).toBe('model')
    expect(after.messages[0].content).toContain('宽表')
    expect(after.tokens).toBeGreaterThan(180_000)
    expect(after.tokens).toBeLessThanOrEqual(compactTarget)
    expect(prepared.tokens).toBeLessThanOrEqual(compactTarget)
  })

  it('长问题和超大报告也按 200k 分配，不为报告占用一半剩余窗口', () => {
    const history = turn('超大结果', '| 数据 | 1 |\n'.repeat(60000))
    history[0].content = '测'.repeat(100_000)
    const result = prepareHistory(history, snapshot)
    expect(result.tokens).toBeLessThanOrEqual(compactTarget)
    expect(result.messages[0].content).toContain(history[0].content)
    expect(result.messages.at(-1)?.content).toContain('| 数据 | 1 |')
    expect(result.messages.at(-1)?.content).toContain('报告已截断')
  })

  it('单份超大报告只截短模型副本，保留完整表格行，不拆中文和表情', () => {
    const line = '| 得分😀 | <i>0.001</i> |\n'
    const long = line.repeat(45000) + '不可见结尾'
    const source = turn('x', long)
    const current = prepareHistory(source, snapshot)
    expect(current.archive).toBeUndefined()
    const value = current.messages.at(-1)?.content
    if (typeof value !== 'string') throw new Error()
    expect(value).toContain(line)
    expect(value).toContain('报告已截断')
    expect(value).not.toContain('不可见结尾')
    expect(value.isWellFormed()).toBe(true)
    expect(value.slice(0, value.indexOf('[报告已截断')).trimEnd().endsWith(line.trimEnd())).toBe(
      true,
    )
    expect(current.history.at(-1)?.content).toBe(long)
    expect(current.tokens).toBeLessThanOrEqual(compactTarget)
    const after = prepareHistory([...current.history, answer(), user('继续')], snapshot)
    expect(after.messages.slice(0, 3)).toEqual(current.messages)
  })

  it('刚完成模型压缩后又收到超大报告，只缩短新的报告，不能回写模型摘要或重复压缩', () => {
    const prepared = prepareHistory(
      [user('已归档内容'), answer(contextLimit), user('分析')],
      snapshot,
    )
    const current = applyModelSummary(prepared, '首轮模型摘要')
    const latest = turn('x', '| 数据 | 1 |\n'.repeat(65000)).slice(1)
    const result = prepareHistory([...current.history, ...latest], snapshot)
    expect(result.archive).toBeUndefined()
    expect(result.messages.at(-1)?.content).toContain('报告已截断')
    expect(result.messages[0]).toEqual(current.messages[0])
    expect(JSON.stringify(result.messages)).not.toContain('已归档内容')
  })

  it('长问题仍有空间时保留当前报告摘录和成功回执，不因附带工作区而删掉操作状态', () => {
    const first = turn('a', '| 项目 | 1 |\n'.repeat(60000))
    first[0].content = '测'.repeat(250000)
    const assistant = first[1]
    if (assistant.role !== 'assistant' || !assistant.tool_calls) throw new Error()
    assistant.tool_calls.push({
      type: 'function',
      id: 'b',
      function: { name: 'apply_filter', arguments: '{}' },
    })
    const action = '已确认并执行。当前可用 1 行，共 40 列。'
    const expanded = {
      ...snapshot,
      revision: 2,
      json: JSON.stringify({
        variables: Array.from({ length: 40 }, (_, i) => ({
          name: '列名加长' + i,
          mean: 10.472,
          valid: 60,
          missing: 0,
        })),
      }),
    }
    const result = prepareHistory(
      [
        ...first,
        {
          role: 'tool',
          id: 't',
          tool_call_id: 'b',
          content: action,
          display: { kind: 'action', label: '筛选' },
        },
      ],
      expanded,
    )
    expect(result.messages.at(-1)?.content).toContain(action)
    expect(result.messages.at(-2)?.content).toContain('| 项目 | 1 |')
    expect(result.tokens).toBeLessThan(contextLimit)
  })

  it('提问自身能放下时，优先缩减已归档的摘要', () => {
    const overhead = prepareHistory([user('甲')], snapshot).tokens - 1
    // Keep the same summary budget as the tool catalog grows.
    const current = user('甲'.repeat(contextLimit - overhead - 1000))
    const alone = prepareHistory([current], snapshot)
    expect(alone.tokens).toBeLessThan(contextLimit)
    const old = Array.from({ length: 50 }, () => [
      user('问'.repeat(300)),
      { ...answer(), content: '答'.repeat(300) },
    ]).flat()
    const merged = prepareHistory([...old, current], snapshot)
    expect(merged.messages[0].content).toContain(current.content)
    expect(merged.tokens).toBeLessThan(contextLimit)
    expect(applyModelSummary(merged, 'a '.repeat(7800))).toBe(merged)
    expect(applyModelSummary(merged, '简短的摘要').history.at(-1)?.compaction?.method).toBe('model')
  })

  it('超出阈值且不能裁剪的用户文本会直接报错，不静默截断', () => {
    expect(() => prepareHistory([user('词'.repeat(400000))], snapshot)).toThrow('40 万')
    expect(() =>
      prepareHistory(
        [user('首问'), { ...turn('x', '')[1], promptTokens: 410000 }, turn('x', '报告')[2]],
        snapshot,
      ),
    ).toThrow('40 万')
    expect(estimateTokens('问题😀')).toBeGreaterThan(2)
  })

  it('在执行之前拒绝无法完整回传的工具参数和过多的并行调用', () => {
    const messages = turn('batch', '', JSON.stringify({ function_code: '文'.repeat(400000) }))
    expect(() => checkToolBatch([messages[0]], messages[1])).toThrow('拆分')
    const parts: Parameters<typeof appendToolCalls>[0] = new Map()
    const chunks = Array.from({ length: 32 }, (_, index) => ({ index }))
    expect(appendToolCalls(parts, chunks)).toHaveLength(32)
    expect(appendToolCalls(parts, [{ index: 0, id: 'call1' }])).toHaveLength(32)
    expect(() => appendToolCalls(parts, [{ index: 32 }])).toThrow('操作过多')
  })

  it('为回执后的工作区预留空间，避免数据已修改才发现回答无法回传', () => {
    const large = workspaceSnapshot({
      vars: [{ name: 'x', missingValues: ['！'.repeat(13000)] }],
      page: '数据',
      revision: 1,
      filterExpression: '',
      totalCount: 1,
      usableCount: 1,
    })
    const current = prepareHistory([user('测'.repeat(350000))], large)
    const action: Message = {
      role: 'assistant',
      id: 'a',
      content: '',
      tool_calls: [
        {
          type: 'function',
          id: 'c',
          function: { name: 'apply_filter', arguments: '{"filter_expression":":::x::: > 0"}' },
        },
      ],
    }
    expect(() => checkToolBatch(current.history, action)).toThrow('拆分')
    expect(() => checkToolBatch([user('简短提问')], { ...action, promptTokens: 410_000 })).toThrow(
      '拆分',
    )
    const trimmed = prepareHistory([user('第一轮'), answer(400_000), user('第二轮')], snapshot)
    expect(() => checkToolBatch(trimmed.history, { ...action, promptTokens: 410_000 })).toThrow(
      '拆分',
    )
  })

  it('估算未超 400k 但重复空白触及传输上限时也会先压缩完整的旧轮次', () => {
    const text = ' '.repeat(2_400_000) + '问题'
    const input = [
      user(text),
      answer(35000),
      user(text),
      answer(55000),
      user(text),
      answer(75000),
      user(text),
    ]
    const result = prepareHistory(input, snapshot)
    expect(result.archive).toBeUndefined()
    expect(result.tokens).toBeLessThan(contextLimit)
    expect(result.messages).toHaveLength(1)
    expect(result.messages[0].content).toContain('过往摘要')
    expect(result.messages[0].content).toContain(text)
    expect(result.history).toHaveLength(input.length)
    expect(result.history.at(-1)?.compaction?.firstUser).toBe(6)
  })

  it('仅页面变化时只追加页面信息，压缩后重新带上完整的数据摘要', () => {
    const first = prepareHistory([user('初始请求')], snapshot)
    const page = workspaceSnapshot({
      revision: 2,
      vars: [{ name: '仅当前工作区的变量', mean: 1.25 }],
      page: '统计',
      currentResult: '统计报告',
      filterExpression: '',
      totalCount: 12,
      usableCount: 12,
    })
    const second = prepareHistory([...first.history, answer(17000), user('切换页面')], page)
    expect(second.messages.at(-1)?.content).toContain('页面更新')
    expect(second.messages.at(-1)?.content).not.toContain('仅当前工作区的变量')
    const next = prepareHistory([...second.history, answer(400_000), user('继续')], page)
    expect(next.messages[0].content).toContain('仅当前工作区的变量')
    expect(next.messages[0].content).toContain('统计报告')
    expect(next.messages[0].content).toContain('过往摘要')
    expect(next.messages[0].content).not.toContain('页面更新')
    expect(JSON.stringify(next.messages)).not.toContain('"compaction":')
  })

  it.each(['', 'not json', '[]', 'null'])(
    '历史回放时规范化无效的工具参数 %j，保留本地原值',
    (args) => {
      const history = turn('x', '参数错误', args)
      const { messages: sent } = prepareHistory(history, snapshot)
      expect(sent[1]).toMatchObject({ tool_calls: [{ function: { arguments: '{}' } }] })
      expect(history[1]).toMatchObject({ tool_calls: [{ function: { arguments: args } }] })
    },
  )

  it('变量名中的引号和换行留在 JSON 内，保留高精度缺失设置并排除未声明的内容', () => {
    const col = {
      name: '样本"\n变量',
      missingValues: [1234.56789991],
      privateRecord: '一条原始记录',
    }
    const { json: prompt } = workspaceSnapshot({
      revision: 3,
      vars: [col],
      page: '数据',
      filterExpression: '',
      totalCount: 1,
      usableCount: 1,
    })
    expect(prompt).not.toContain(col.privateRecord)
    expect(systemPrompt).not.toContain(col.name)
    const context: unknown = JSON.parse(prompt)
    expect(context).toMatchObject({
      variables: [{ name: col.name, missingValues: col.missingValues }],
    })
  })

  it('翻页不会重复或漏掉命中的列', () => {
    const cols = Array.from({ length: 123 }, (_, i) => ({ name: (i % 2 ? 'Answer' : 'Item') + i }))
    const first = variablePage(cols, { query: 'item' })
    const next = variablePage(cols, { query: 'Item', offset: first.nextOffset })
    expect(first.variableCount).toBe(62)
    expect(next.nextOffset).toBeUndefined()
    expect([...first.variables, ...next.variables].map((col) => col.name)).toEqual(
      cols.filter((_, i) => i % 2 === 0).map((col) => col.name),
    )
  })
})

describe('跨页面处理提示', () => {
  it('快速完成、取消和并行执行均不留下常驻提示', () => {
    vi.useFakeTimers()
    try {
      const fast = showProcessing()
      fast()
      showProcessing(AbortSignal.abort())
      const controller = new AbortController()
      const first = showProcessing(controller.signal)
      const second = showProcessing()
      expect(useProcessing.getState()).toBe(0)
      vi.advanceTimersByTime(150)
      expect(useProcessing.getState()).toBe(2)
      controller.abort()
      first()
      expect(useProcessing.getState()).toBe(1)
      second()
      second()
      vi.runAllTimers()
      expect(useProcessing.getState()).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})
