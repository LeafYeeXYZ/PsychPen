/**
 * Choose the language for statistical messages and format messages with placeholders.
 *
 * 选择统计提示的语言，填入带占位符的消息模板。
 *
 * @module locale
 */

/**
 * Use `en` for English messages or `zh` for Simplified Chinese.
 *
 * 提示语言可选英文（`en`）或简体中文（`zh`）。
 */
export type Language = 'zh' | 'en'
/**
 * Format one of two message templates, replacing numbered placeholders such as `{0}`.
 *
 * 从中英文模板中选取一种，用传入的值替换 `{0}` 等编号占位符。
 */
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
/**
 * Format messages in a specific language without changing the current setting.
 *
 * 按指定语言生成提示信息，保持当前语言设置不变。
 */
export const translators: Record<Language, Translate> = {
  zh: (zh, _en, ...values) => format(zh, values),
  en: (_zh, en, ...values) => format(en, values),
}

/**
 * Format a message in the current language. Pass the Chinese template first and the English template second.
 *
 * 按当前语言生成提示信息。先传入中文模板，再传入英文模板。
 */
export const tx: Translate = (zh, en, ...values) => format(current === 'en' ? en : zh, values)
