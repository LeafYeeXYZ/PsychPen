import { describe, expect, it } from 'vite-plus/test'

import { filterSummary, variablePage } from '../src/tools/funcs/variable/info'

function bytes(value: unknown) {
  return Buffer.byteLength(JSON.stringify(value))
}

describe('助手的变量摘要', () => {
  it('普通列保留精度和有效设置，只发送声明过的字段与计数', () => {
    const name = '变量\n"😀'
    const data = { name, mean: 0.1234567890123456, missingValues: [1234.56789991, '未知'] }
    const subVars = { center: true, privateData: '不应发送' }
    const cols = [{ ...data, subVars, privateData: '不应发送' }]
    const result = variablePage(cols, {}, [{ [name]: '原始记录' }, {}])
    expect(result.variables).toEqual([
      {
        ...data,
        subVars: { center: true },
        afterFilter: { valid: 1, missing: 1, unique: 1 },
      },
    ])
    expect(JSON.stringify(result)).not.toMatch(/不应发送|原始记录/)
  })

  it('超长列名仍能用原名搜索，省略整项设置并保持后续列可查', () => {
    const name = '😀'.repeat(10_000) + 'End'
    const huge = { name, mean: 1.25, missingRefer: '\n'.repeat(30_000), missingValues: [name] }
    const result = variablePage([huge, { name: 'other' }])
    expect(bytes(result)).toBeLessThanOrEqual(40_000)
    expect(result.variables).toEqual([
      { mean: 1.25, omittedFields: ['name', 'missingValues', 'missingRefer'] },
      { name: 'other' },
    ])
    expect(variablePage([huge], { query: 'end' }).variables).toEqual([result.variables[0]])
    expect(huge.missingValues).toEqual([name])
  })

  it('限制批量设置的缺失值列表，拒绝嵌套记录，不传递部分定义', () => {
    const missingValues = Array.from({ length: 10_000 }, (_, i) => String(i))
    const cols = Array.from({ length: 40 }, (_, i) => ({ name: '题目' + i, missingValues }))
    const result = variablePage(cols)
    expect(bytes(result)).toBeLessThanOrEqual(40_000)
    expect(result.variables).toHaveLength(40)
    expect(result.variables.every((v) => v.omittedFields?.includes('missingValues'))).toBe(true)
    const invalid = variablePage([{ name: 'x', missingValues: [{ raw: '原始记录' }] }])
    expect(invalid.variables).toEqual([{ name: 'x', omittedFields: ['missingValues'] }])
  })

  it('按 JSON 实际字节提前分页，游标指向筛选结果中下一条完整记录', () => {
    const cols = Array.from({ length: 19 }, (_, i) => ({
      name: (i % 2 ? 'item' : 'other') + i,
      missingValues: ['\t"\\😀'.repeat(1400)],
    }))
    const found = []
    let offset = 0
    for (;;) {
      const page = variablePage(cols, { query: 'ITEM', offset })
      expect(bytes(page)).toBeLessThanOrEqual(40_000)
      expect(page.variables.length).toBeLessThan(page.variableCount)
      found.push(...page.variables)
      if (page.nextOffset === undefined) break
      expect(page.nextOffset).toBeGreaterThan(offset)
      offset = page.nextOffset
    }
    expect(found).toEqual(cols.filter((_, i) => i % 2))
  })
})

describe('助手的筛选表达式', () => {
  it.each(['', ':::变量::: > 0.1234567890123456', ':::文字::: === "😀"'])(
    '保留普通条件 %s',
    (expression) => expect(filterSummary(expression)).toEqual({ filterExpression: expression }),
  )

  it.each(['测', '😀', '\u0000', '"\\\n'])('按完整码点截断并保留 JSON 格式 %j', (text) => {
    const input = 'a' + text.repeat(10_000)
    const result = filterSummary(input)
    expect(result).toMatchObject({ filterExpressionTruncated: true })
    expect(result.filterExpression.isWellFormed()).toBe(true)
    expect(input.startsWith(result.filterExpression)).toBe(true)
    expect(bytes(result)).toBeLessThanOrEqual(8_000)
    expect(bytes(result)).toBeGreaterThan(7_990)
    expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  })
})
