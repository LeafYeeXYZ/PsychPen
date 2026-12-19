export const SANDBOX_LIMITS = {
  codeLength: 32_000,
  resultLength: 16 * 1024 * 1024,
  errorLength: 1_000,
  requestLength: 64 * 1024 * 1024,
  responseLength: 32 * 1024 * 1024,
  responseCount: 100,
  minTimeoutSeconds: 1,
  maxTimeoutSeconds: 300,
} as const
