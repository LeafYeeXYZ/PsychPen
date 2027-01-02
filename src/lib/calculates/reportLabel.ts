/**
 * Flatten line breaks and escape Markdown in variable and group names.
 * 将变量名和组名中的换行替换为空格，并转义 Markdown 标记。
 */
export function reportLabel(value: string | number) {
  return String(value)
    .replace(/\r\n?|\n/g, ' ')
    .replace(/[\\|`*[\]<>~$&_]/g, '\\$&')
}

// Match whole symbols in column headings. Keep units, acronyms and Greek letters upright.
const headerSymbol =
  /(?:(?<![\p{L}\p{N}_-])|(?<=Δ))(df|SD|SE|SS|MS|Mdn|dz|(?<=^|Δ)B|[bdfghknpqrtuzDFHMNPRTUVWZ])(?=[²₁₂ₓᶻ′]|[^\p{L}\p{N}_-]|$)/gu
export function headerParts(label: string) {
  return label.includes(' × ') ? [label] : label.split(headerSymbol)
}
export function reportHeader(label: string) {
  return headerParts(label)
    .map((part, i) => (i % 2 ? '<i>' + part + '</i>' : reportLabel(part)))
    .join('')
}
