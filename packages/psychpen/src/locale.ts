export type Language = 'zh' | 'en'
export type Translate = (zh: string, en: string, ...values: unknown[]) => string

let current: Language = 'en'

/** Set the diagnostic language for this JavaScript realm. 设置当前 JavaScript 运行环境的诊断消息语言。 */
export function setMessageLanguage(language: Language) {
  current = language
}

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
