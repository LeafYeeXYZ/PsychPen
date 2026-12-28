import { setMessageLanguage, type Language } from 'psychpen/locale'
export { tx, translators, type Language, type Translate } from 'psychpen/locale'

// 页面在首次绘制前确定语言。每个任务在启动时继承页面语言。
let current: Language =
  typeof document === 'undefined'
    ? typeof self !== 'undefined' && self.name === 'psychpen-en'
      ? 'en'
      : 'zh'
    : document.documentElement.lang === 'en'
      ? 'en'
      : 'zh'
setMessageLanguage(current)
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
  setMessageLanguage(language)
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
