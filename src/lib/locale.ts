import { setMessageLanguage, type Language } from 'psychpen/locale'
export { tx, translators, type Language, type Translate } from 'psychpen/locale'

// Each Worker captures the page language in its name when it starts.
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
      // Storage restrictions must not prevent a language change on this page.
    }
  }
  for (const listener of listeners) listener()
}
