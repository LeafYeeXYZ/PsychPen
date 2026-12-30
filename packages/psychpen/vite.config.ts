import { defaultClientConditions, defaultServerConditions, defineConfig } from 'vite-plus'

export default defineConfig({
  resolve: { conditions: ['psychpen-source', ...defaultClientConditions] },
  ssr: { resolve: { conditions: ['psychpen-source', ...defaultServerConditions] } },
  test: { include: ['tests/**/*.test.ts'], maxWorkers: 3, setupFiles: ['./tests/setup.ts'] },
})
