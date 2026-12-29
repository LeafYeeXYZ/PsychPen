/** Strip trailing punctuation from interface labels only. 仅用于去除界面标签的末尾标点。 */
export function uiText(text: string) {
  return text.trimEnd().replace(/[。！？；：，、…!?;:,.]+$/u, '')
}
