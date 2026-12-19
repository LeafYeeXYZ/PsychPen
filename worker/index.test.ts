import { describe, expect, it } from 'vite-plus/test'

import worker from './index'

describe('静态资源未命中时的 Worker 响应', () => {
  it('失效的脚本地址不会返回首页，也不会被长期缓存', async () => {
    const response = worker.fetch(
      new Request('https://psychpen.leafyee.xyz/build/missing.js', {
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
      new Request('https://psychpen.leafyee.xyz/missing', {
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
      new Request('https://psychpen.leafyee.xyz/build/missing.js', { method: 'HEAD' }),
    )
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.body).toBeNull()
  })
})
