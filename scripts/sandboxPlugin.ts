import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import type { Plugin } from 'vite-plus'

import { SANDBOX_PATH } from '../src/agent/sandbox/paths'
import { sandboxBridge } from '../src/agent/sandbox/source'
import { parseLocalPathname } from './parseLocalPathname'

export function sandboxPlugin(): Plugin {
  let headersPath: string
  const bridge = sandboxBridge()
  const hash = createHash('sha256').update(bridge).digest('base64')
  const csp = [
    "default-src 'none'",
    `script-src 'sha256-${hash}' 'unsafe-eval'`,
    'worker-src blob:',
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ].join('; ')
  const html = `<!doctype html><meta charset="utf-8"><script>${bridge}</script>`
  const htmlPath = `${SANDBOX_PATH}.html`
  // 沙箱只允许执行桥接脚本，要求 Cloudflare 跳过检测和统计脚本注入
  const cacheControl = 'no-cache, no-transform'
  return {
    name: 'chat-sandbox',
    enforce: 'pre',
    configResolved(config) {
      headersPath = resolve(config.publicDir, '_headers')
    },
    configureServer(server) {
      // 提前返回原始 HTML，以免 Vite 注入脚本或改变哈希
      server.middlewares.use((request, response, next) => {
        const path = parseLocalPathname(request.url ?? '/')
        if (
          !path ||
          (path !== SANDBOX_PATH && path !== htmlPath) ||
          (request.method !== 'GET' && request.method !== 'HEAD')
        ) {
          next()
          return
        }
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.setHeader('Content-Security-Policy', csp)
        response.setHeader('Cache-Control', cacheControl)
        response.end(request.method === 'HEAD' ? undefined : html)
      })
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        if (bundle['index.html']?.type !== 'asset') return
        this.addWatchFile(headersPath)
        const source = bundle['index.html'].source
        const document = typeof source === 'string' ? source : new TextDecoder().decode(source)
        const themeScript = document.match(/<script>([\s\S]*?)<\/script>/)?.[1]
        if (!themeScript) throw new Error('缺少主题初始化脚本')
        const themeHash = createHash('sha256').update(themeScript).digest('base64')
        const siteHeaders = (await readFile(headersPath, 'utf8')).replace(
          'PSYCHPEN_THEME',
          themeHash,
        )
        this.emitFile({ type: 'asset', fileName: htmlPath.slice(1), source: html })
        // Cloudflare 会合并匹配的响应头，先撤销通配规则中的策略再设置沙箱策略
        const sandboxHeaders = [SANDBOX_PATH, htmlPath].map(
          (path) =>
            `${path}\n  ! Content-Security-Policy\n  Content-Security-Policy: ${csp}\n  Cache-Control: ${cacheControl}`,
        )
        this.emitFile({
          type: 'asset',
          fileName: '_headers',
          source: `${siteHeaders.trimEnd()}\n\n${sandboxHeaders.join('\n\n')}\n`,
        })
      },
    },
  }
}
