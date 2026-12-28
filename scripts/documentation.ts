import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

import type { Plugin } from 'vite-plus'

// Run TypeDoc in a short-lived process so Vite never retains a TypeScript program.
function buildDocs() {
  execFileSync(process.execPath, ['packages/docs/build.mjs'], { stdio: 'inherit' })
}

export function documentation(): Plugin {
  return {
    name: 'psychpen-documentation',
    buildStart() {
      if (this.environment.name === 'client' && this.environment.config.command === 'build')
        buildDocs()
    },
    configureServer(server) {
      server.middlewares.use('/docs', (_request, _response, next) => {
        if (!existsSync('public/docs/index.html')) buildDocs()
        next()
      })
    },
  }
}
