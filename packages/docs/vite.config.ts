import { defineConfig } from 'vite-plus'

export default defineConfig({
  test: { include: ['packages/docs/tests/**/*.test.ts'] },
})
