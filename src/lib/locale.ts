export type Language = 'zh' | 'en'
export type Translate = (zh: string, en: string, ...values: unknown[]) => string

// 页面在首次绘制前确定语言。每个任务在启动时继承页面语言。
let current: Language =
  typeof document === 'undefined'
    ? typeof self !== 'undefined' && self.name === 'psychpen-en'
      ? 'en'
      : 'zh'
    : document.documentElement.lang === 'en'
      ? 'en'
      : 'zh'
const listeners = new Set<() => void>()

export function getLanguage() {
  return current
}
export function subscribeLanguage(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function setLanguage(language: Language, persist = true) {
  if (current === language) return
  current = language
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN'
    try {
      if (persist) localStorage.setItem('psychpen-language', language)
    } catch {
      // 站点存储不可用时仍可切换当前页。
    }
  }
  for (const listener of listeners) listener()
}

// 只替换文案中的占位符，保留数据和用户输入的原文。
function format(pattern: string, values: unknown[]) {
  return values.length
    ? pattern.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)]))
    : pattern
}
export const translators: Record<Language, Translate> = {
  zh: (zh, _en, ...values) => format(zh, values),
  en: (_zh, en, ...values) => format(en, values),
}

export const tx: Translate = (zh, en, ...values) => format(current === 'en' ? en : zh, values)
