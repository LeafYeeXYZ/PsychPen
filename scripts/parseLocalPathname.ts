function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

/** 拦截跨源前缀、控制字符与解析后以双斜杠开头的路径，仅返回本地路径 */
export function parseLocalPathname(rawUrl: string): string | null {
  if (
    !rawUrl.startsWith('/') ||
    rawUrl.startsWith('//') ||
    rawUrl.startsWith('/\\') ||
    hasControlChar(rawUrl)
  ) {
    return null
  }
  try {
    const url = new URL(rawUrl, 'http://localhost')
    if (url.origin !== 'http://localhost' || url.pathname.startsWith('//')) {
      return null
    }
    return url.pathname
  } catch {
    return null
  }
}
