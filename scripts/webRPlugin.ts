import { createReadStream } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'

import type { Plugin } from 'vite-plus'

import { parseLocalPathname } from './parseLocalPathname'

const dist = dirname(createRequire(import.meta.url).resolve('webr'))

// 只发送 webR 的公开运行文件，URL 必须命中构建和开发共用的文件清单。
async function runtime() {
  const files = new Map<string, string>()
  for (const file of ['R.js', 'R.wasm', 'libRblas.so', 'libRlapack.so', 'webr-worker.js']) {
    files.set('/_webr/' + file, resolve(dist, file))
  }
  const vfs = resolve(dist, 'vfs')
  for (const file of await readdir(vfs, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const path = resolve(file.parentPath, file.name)
    files.set('/_webr/' + path.slice(dist.length + 1).replaceAll('\\', '/'), path)
  }
  files.set('/_webr/LICENSE.md', resolve(dist, '../LICENSE.md'))
  return files
}

export function webRPlugin(): Plugin {
  return {
    name: 'psychpen-webr',
    enforce: 'pre',
    async configureServer(server) {
      const files = await runtime()
      server.middlewares.use((req, res, next) => {
        const file = files.get(parseLocalPathname(req.url ?? '') ?? '')
        if (!file || !(req.method === 'GET' || req.method === 'HEAD')) return next()
        res.setHeader(
          'Content-Type',
          file.endsWith('.js')
            ? 'text/javascript'
            : file.endsWith('.wasm')
              ? 'application/wasm'
              : 'application/octet-stream',
        )
        if (req.method === 'HEAD') {
          res.end()
          return
        }
        createReadStream(file).on('error', next).pipe(res)
      })
    },
    generateBundle: {
      order: 'post',
      async handler(_, bundle) {
        if (bundle['index.html']?.type !== 'asset') return
        for (const [path, file] of await runtime()) {
          this.emitFile({ type: 'asset', fileName: path.slice(1), source: await readFile(file) })
        }
      },
    },
  }
}
