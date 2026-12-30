import { describe, expect, it } from 'vite-plus/test'

import worker from './index'

describe('静态资源未命中时的 Worker 响应', () => {
  it.each([
    ['guide', ''],
    ['en/guide/', ''],
    ['zh-CN/guide/index.html', 'zh-CN/'],
    ['methods/', 'statistics/'],
    ['en/methods/index.html', 'statistics/'],
    ['zh-CN/methods', 'zh-CN/statistics/'],
    ['basic-statistics/', 'statistics/'],
    ['en/anova/index.html', 'statistics/'],
    ['zh-CN/regression', 'zh-CN/statistics/'],
    ['cluster-models', 'statistics/'],
    ['zh-CN/factors/', 'zh-CN/statistics/'],
    ['study/', 'variables/'],
    ['zh-CN/study/index.html', 'zh-CN/variables/'],
    ['records', 'reports/'],
    ['zh-CN/publication/', 'zh-CN/reports/'],
    ['library/', 'api/'],
    ['en/library/index.html', 'api/'],
    ['zh-CN/library', 'zh-CN/api/'],
    ['zh-CN/library/', 'zh-CN/api/'],
  ])('文档旧地址 %s 直接跳到对应语言的现有页面', (from, to) => {
    const base = 'https://psychpen.leaf.place/docs/'
    for (const method of ['GET', 'HEAD']) {
      const response = worker.fetch(new Request(base + from + '?lang=auto', { method }))
      expect(response.status).toBe(301)
      expect(response.headers.get('location')).toBe(base + to + '?lang=auto')
    }
  })

  it.each([
    ['performance/', '/docs/benchmarks/'],
    ['verification', '/docs/benchmarks/'],
    ['en/performance/index.html', '/docs/benchmarks/'],
    [
      'en/development/',
      'https://github.com/LeafYeeXYZ/PsychPen/blob/main/packages/docs/content/development.md',
    ],
    ['zh-CN/verification/', '/docs/zh-CN/benchmarks/'],
    [
      'zh-CN/development/',
      'https://github.com/LeafYeeXYZ/PsychPen/blob/main/packages/docs/content/zh-CN/development.md',
    ],
  ])('旧文档地址 %s 只指向对应的公开入口', (path, destination) => {
    const base = 'https://psychpen.leaf.place'
    for (const method of ['GET', 'HEAD']) {
      const response = worker.fetch(new Request(base + '/docs/' + path + '?unused=1', { method }))
      expect(response.status).toBe(301)
      expect(response.headers.get('location')).toBe(new URL(destination, base).href)
    }
  })

  it.each(['', '/', '/benchmarks/', '/api/functions/sem.latentModel/'])(
    '旧英文文档地址 /docs/en%s 跳转到默认路径并保留查询参数',
    (path) => {
      const base = 'https://psychpen.leaf.place/docs'
      const url = base + '/en' + path + '?q=fit'
      for (const method of ['GET', 'HEAD']) {
        const response = worker.fetch(new Request(url, { method }))
        expect(response.status).toBe(301)
        expect(response.headers.get('location')).toBe(base + (path || '/') + '?q=fit')
      }
      expect(worker.fetch(new Request(url, { method: 'POST' })).status).toBe(404)
    },
  )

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
