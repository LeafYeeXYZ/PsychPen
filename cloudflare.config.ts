import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'psychpen',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-19',
    // 主域名 psychpen.leaf.place 和旧域名均在 Cloudflare 上单独绑定。
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: 'none' },
    observability: {
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 1 },
    },
  },
})
