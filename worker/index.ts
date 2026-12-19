// 静态资源优先。只有没有对应文件的请求才会到达这里，避免把构建目录的长期缓存应用到 404。
export default {
  fetch(request: Request) {
    const html = request.method === 'GET' && request.headers.get('Sec-Fetch-Mode') === 'navigate'
    const body = html
      ? '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>页面不存在 · PsychPen</title><main><h1>404 · 页面不存在</h1><a href="/">返回 PsychPen</a></main></html>'
      : 'Not Found'
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Type': (html ? 'text/html' : 'text/plain') + '; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'self'",
        'X-Content-Type-Options': 'nosniff',
      },
    })
  },
} satisfies ExportedHandler
