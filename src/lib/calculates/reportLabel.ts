/** 转义变量名和组名中的换行、竖线和行内标记，避免破坏报告结构。 */
export function reportLabel(value: string | number) {
  return String(value)
    .replace(/\r\n?|\n/g, ' ')
    .replace(/[\\|`*[\]<>~$&_]/g, '\\$&')
}
