/**
 * Flatten line breaks and escape Markdown in variable and group names.
 * 将变量名和组名中的换行替换为空格，并转义 Markdown 标记。
 */
export function reportLabel(value: string | number) {
  return String(value)
    .replace(/\r\n?|\n/g, ' ')
    .replace(/[\\|`*[\]<>~$&_]/g, '\\$&')
}
