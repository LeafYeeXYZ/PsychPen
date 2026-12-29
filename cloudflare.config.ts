import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'psychpen',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-19',
    // Cloudflare manages both domain bindings outside this config.
    workersDev: false,
    previewUrls: false,
    assets: { notFoundHandling: 'none' },
    observability: {
      logs: { enabled: true, headSamplingRate: 1 },
      traces: { enabled: true, headSamplingRate: 1 },
    },
  },
})
