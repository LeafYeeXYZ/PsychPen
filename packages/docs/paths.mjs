import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../../', import.meta.url))
export const tools = resolve(root, 'packages/docs')
export const library = resolve(root, 'packages/psychpen')
export const pkg = JSON.parse(readFileSync(resolve(library, 'package.json'), 'utf8'))
export const site = 'https://psychpen.leaf.place'
export const repo = 'https://github.com/LeafYeeXYZ/PsychPen'
export const languages = ['en', 'zh']
export const contentDir = (lang) =>
  lang === 'zh' ? 'packages/docs/content/zh-CN' : 'packages/docs/content'
export const prefix = (lang) => (lang === 'zh' ? '/docs/zh-CN/' : '/docs/')
export const sibling = (lang) => (lang === 'zh' ? 'en' : 'zh')
export const tr = (lang) => (zh, en) => (lang === 'zh' ? zh : en)

export function alternate(lang, path, other) {
  return `<link rel="canonical" href="${site}${path}"><link rel="alternate" hreflang="${sibling(lang)}" href="${site}${other}">`
}
