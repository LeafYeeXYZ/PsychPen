import { describe, expect, it, vi } from 'vite-plus/test'

import { readChatEventStream } from '../src/agent/stream'

function splitBytes(text: string) {
  const bytes = new TextEncoder().encode(text)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
  return new Response(body)
}

describe('AI 流式响应', () => {
  it('跨字节解码中文，支持注释、多行数据、CRLF 和末尾无换行的 DONE', async () => {
    const response = splitBytes(
      '\uFEFF: keep-alive\r\n\r\ndata: {"内容":\r\ndata: "分析"}\r\n\r\ndata: [DONE]',
    )
    await expect(Array.fromAsync(readChatEventStream(response))).resolves.toEqual([
      { 内容: '分析' },
    ])
  })
  it.each([
    ['data: invalid\n\n', '无效 JSON'],
    ['event: error\ndata: {}\n\n', '错误事件'],
  ])('拒绝不完整或错误事件 %s', async (source, error) => {
    await expect(Array.fromAsync(readChatEventStream(new Response(source)))).rejects.toThrow(error)
  })
  it('分别限制单项事件和完整响应的字节数', async () => {
    const data = 'data: "甲乙丙丁"\n\ndata: [DONE]\n\n'
    await expect(
      Array.fromAsync(readChatEventStream(splitBytes(data), { maxEventBytes: 14 })),
    ).rejects.toThrow('大小限制')
    await expect(
      Array.fromAsync(readChatEventStream(new Response(data), { maxBytes: 22 })),
    ).rejects.toThrow('大小限制')
  })
  it('取消后停止等待，并通知上游释放连接', async () => {
    const abort = new AbortController()
    const cancel = vi.fn()
    const response = new Response(new ReadableStream({ cancel }))
    const stream = readChatEventStream(response, { signal: abort.signal })
    const pending = stream.next()
    abort.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
  })
  it('超时后释放读锁', async () => {
    const response = new Response(new ReadableStream())
    await expect(readChatEventStream(response, { idleTimeoutMs: 0 }).next()).rejects.toMatchObject({
      name: 'TimeoutError',
    })
    expect(response.body?.locked).toBe(false)
  })
})
