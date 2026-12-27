/** 只处理界面文案，不改报告正文、用户输入和数据值。 */
export function uiText(text: string) {
  return text.trimEnd().replace(/[。！？；：，、…!?;:,.]+$/u, '')
}
