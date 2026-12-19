import { describe, expect, it } from 'vite-plus/test'

import { answerText } from '../src/agent/completion'
import { appendToolCalls, isCompleteFunctionToolCall } from '../src/agent/toolCalls'
import {
  VARIABLE_SUB_PAGES_LABELS,
  PLOTS_SUB_PAGES_LABELS,
  STATISTICS_SUB_PAGES_LABELS,
  TOOLS_VIEW_SUB_PAGES_LABELS,
} from '../src/hooks/useNav'
import { Funcs } from '../src/tools/enum'
import { nav_to_plots_view_desc } from '../src/tools/funcs/nav/nav_to_plots_view'
import { nav_to_statistics_view_desc } from '../src/tools/funcs/nav/nav_to_statistics_view'
import { nav_to_tools_view_desc } from '../src/tools/funcs/nav/nav_to_tools_view'
import { nav_to_variable_view_desc } from '../src/tools/funcs/nav/nav_to_variable_view'
import { funcsTools, funcsLabel } from '../src/tools/tools'

describe('AI 助手', () => {
  it('工具契约完整且工具名唯一', () => {
    const names = Object.values(Funcs).toSorted()
    expect(
      funcsTools.map((tool) => (tool.type === 'function' ? tool.function.name : '')).toSorted(),
    ).toEqual(names)
    expect(Array.from(funcsLabel.keys()).toSorted()).toEqual(names)
  })
  it('工具说明覆盖所有子页面', () => {
    expect([...nav_to_variable_view_desc.keys()].toSorted()).toEqual(
      Object.values(VARIABLE_SUB_PAGES_LABELS).toSorted(),
    )
    expect([...nav_to_tools_view_desc.keys()].toSorted()).toEqual(
      Object.values(TOOLS_VIEW_SUB_PAGES_LABELS).toSorted(),
    )
    expect([...nav_to_statistics_view_desc.keys()].toSorted()).toEqual(
      Object.values(STATISTICS_SUB_PAGES_LABELS).toSorted(),
    )
    expect([...nav_to_plots_view_desc.keys()].toSorted()).toEqual(
      Object.values(PLOTS_SUB_PAGES_LABELS).toSorted(),
    )
  })
  it('按索引拼接交错返回的工具参数，避免稀疏数组', () => {
    const parts: Parameters<typeof appendToolCalls>[0] = new Map()
    const first = appendToolCalls(parts, [
      {
        index: 1000000000,
        id: 'b',
        type: 'function',
        function: { name: 'second', arguments: '{"value":' },
      },
      { index: 0, function: { name: 'first', arguments: '{' } },
    ])
    expect(first).toHaveLength(2)
    expect(first.every(isCompleteFunctionToolCall)).toBe(false)
    const calls = appendToolCalls(parts, [
      { index: 0, id: 'a', function: { arguments: '}' } },
      { index: 1000000000, function: { arguments: '42}' } },
    ])
    expect(calls.every(isCompleteFunctionToolCall)).toBe(true)
    expect(calls.map((c) => c.function.arguments)).toEqual(['{}', '{"value":42}'])
    expect(() => appendToolCalls(parts, [{ index: 0, id: 'other' }])).toThrow('ID')
  })
  it.each([
    null,
    { index: -1 },
    { index: 0.4 },
    { index: 0, type: 'other' },
    { index: 0, function: { arguments: 3 } },
  ])('拒绝格式错误的流片段 %j', (chunk) => {
    expect(() => appendToolCalls(new Map(), [chunk])).toThrow()
  })
  it('隐藏完整或尚未收完的 think 标签内容', () => {
    expect(answerText('<think>中间过程')).toBe('')
    expect(answerText('<think>过程</think>答案')).toBe('答案')
  })
})
