const chapterRedirects = new Map([
  ['guide', ''],
  ['library', 'api/'],
  ['study', 'variables/'],
  ['methods', 'statistics/'],
  ['basic-statistics', 'statistics/'],
  ['anova', 'statistics/'],
  ['regression', 'statistics/'],
  ['cluster-models', 'statistics/'],
  ['factors', 'statistics/'],
  ['records', 'reports/'],
  ['publication', 'reports/'],
])

// Only asset misses reach the Worker. A 404 must never inherit the asset cache lifetime.
export default {
  fetch(request: Request) {
    const url = new URL(request.url)
    if (request.method === 'GET' || request.method === 'HEAD') {
      const path = url.pathname
        .replace(/^\/docs\/en(?:\/|$)/, '/docs/')
        .replace(
          /^(\/docs\/(?:zh-CN\/)?)([a-z-]+)(?:\/index\.html|\/)?$/,
          (original, base, chapter) => {
            const target = chapterRedirects.get(chapter)
            return target === undefined ? original : base + target
          },
        )
      const old =
        /^\/docs\/(zh-CN\/)?(performance|verification|development)(?:\/index\.html|\/)?$/.exec(path)
      if (old) {
        const language = old[1] ?? ''
        const destination =
          old[2] === 'development'
            ? 'https://github.com/LeafYeeXYZ/PsychPen/blob/main/packages/docs/content/' +
              language +
              'development.md'
            : new URL(
                '/docs/' + language + (old[2] === 'verification' ? 'accuracy/' : 'benchmarks/'),
                url,
              ).href
        return Response.redirect(destination, 301)
      }
      if (path !== url.pathname) {
        url.pathname = path
        return Response.redirect(url.href, 301)
      }
    }
    const html = request.method === 'GET' && request.headers.get('Sec-Fetch-Mode') === 'navigate'
    const zh = /^zh(?:-|,|;|$)/i.test(request.headers.get('Accept-Language') ?? '')
    const message = zh ? '页面不存在' : 'Page not found'
    const body = html
      ? `<!doctype html><html lang="${zh ? 'zh-CN' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>${message} · PsychPen</title><main><h1>404 · ${message}</h1><a href="/">${zh ? '返回 PsychPen' : 'Back to PsychPen'}</a></main></html>`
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
