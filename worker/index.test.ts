import { describe, expect, it } from 'vite-plus/test'

import worker from './index'

describe('静态资源未命中时的 Worker 响应', () => {
  it.each([
    ['performance/', '/docs/benchmarks/'],
    ['verification', '/docs/benchmarks/'],
    ['en/performance/index.html', '/docs/en/benchmarks/'],
    ['en/development/', 'https://github.com/LeafYeeXYZ/PsychPen/blob/main/docs/en/development.md'],
  ])('旧文档地址 %s 只指向对应的公开入口', (path, destination) => {
    const base = 'https://psychpen.leaf.place'
    for (const method of ['GET', 'HEAD']) {
      const response = worker.fetch(new Request(base + '/docs/' + path + '?unused=1', { method }))
      expect(response.status).toBe(301)
      expect(response.headers.get('location')).toBe(new URL(destination, base).href)
    }
  })

  it('失效的脚本地址不会返回首页，也不会被长期缓存', async () => {
    const response = worker.fetch(
      new Request('https://psychpen.leaf.place/build/missing.js', {
        headers: { 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Dest': 'script' },
      }),
    )
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Content-Type')).toContain('text/plain')
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(await response.text()).toBe('Not Found')
  })

  it('直接导航到不存在的页面时提供回到首页的链接', async () => {
    const response = worker.fetch(
      new Request('https://psychpen.leaf.place/missing', {
        headers: { 'Sec-Fetch-Mode': 'navigate' },
      }),
    )
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Content-Type')).toContain('text/html')
    expect(await response.text()).toContain('href="/"')
  })

  it('HEAD 请求返回 404 和缓存策略，不发送正文', () => {
    const response = worker.fetch(
      new Request('https://psychpen.leaf.place/build/missing.js', { method: 'HEAD' }),
    )
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.body).toBeNull()
  })
})
