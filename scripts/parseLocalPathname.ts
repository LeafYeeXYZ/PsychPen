function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

/**
 * Return the normalized local pathname. Reject invalid or nonlocal paths, control characters
 * and leading double slashes with `null`.
 * 返回规范化的本地路径。路径无效、指向外部、含控制字符或以双斜杠开头时返回 `null`。
 */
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
