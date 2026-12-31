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
 *
 * @param zh - Simplified Chinese message template.
 *
 * 简体中文消息模板。
 * @param en - English template with the same placeholder indices.
 *
 * 使用相同占位符编号的英文模板。
 * @param values - Replacements in index order, starting at `{0}`.
 *
 * 按编号顺序传入的替换值，从 `{0}` 开始。
 */
export type Translate = (zh: string, en: string, ...values: unknown[]) => string

let current: Language = 'en'

/**
 * Set the language of statistical messages separately in each Worker.
 *
 * 设置统计提示的语言。每个 Worker 需单独设置。
 *
 * @param language - English (`'en'`, default) or Simplified Chinese (`'zh'`).
 *
 * 英文（`'en'`，默认）或简体中文（`'zh'`）。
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
