export type Language = 'zh' | 'en'
export type Translate = (zh: string, en: string, ...values: unknown[]) => string

let current: Language = 'en'

/**
 * Messages default to English. Pass `'zh'` for Chinese. Set the language separately in each Worker.
 *
 * 提示信息默认用英文。传入 `'zh'` 可切换为中文。每个 Worker 需单独设置。
 */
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
