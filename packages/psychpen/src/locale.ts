export type Language = 'zh' | 'en'
export type Translate = (zh: string, en: string, ...values: unknown[]) => string

let current: Language = 'en'

/** Set the language of diagnostic messages in this JS realm. */
export function setMessageLanguage(language: Language) {
  current = language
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
