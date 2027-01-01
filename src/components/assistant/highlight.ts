import { createHighlighter } from '@pierre/highlights/core'
import markdown from '@pierre/highlights/langs/markdown'
import python from '@pierre/highlights/langs/python'
import r from '@pierre/highlights/langs/r'
import typescript from '@pierre/highlights/langs/typescript'
import dark from '@pierre/highlights/themes/github-dark'
import light from '@pierre/highlights/themes/github-light'

// JavaScript and TypeScript share one lexer.
const highlighter = await createHighlighter({
  langs: [typescript, markdown, r, python],
  themes: [light, dark],
})
const decoder = new TextDecoder()
const defaultColor = globalThis.CSS?.supports('color', 'light-dark(#000, #fff)')
  ? 'light-dark()'
  : false

export function highlight(source: string, lang: string) {
  const html = decoder.decode(
    highlighter.codeToHtml(source, { lang, themes: { light, dark }, defaultColor }),
  )
  // Words already provides the surrounding pre and code elements.
  return html.slice(html.indexOf('<code>') + 6, html.lastIndexOf('</code>'))
}
