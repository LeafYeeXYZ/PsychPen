import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'psychpen',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-19',
    // psychpen.leafyee.xyz 在 Cloudflare 上单独绑定，日常构建不需要改动 DNS。
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: 'none' },
    observability: {
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 1 },
    },
  },
})
