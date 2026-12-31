import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

const read = (file: string | URL) => readFileSync(file, 'utf8')
const installed = (file: string) => read(new URL('../' + file, import.meta.resolve('psychpen')))

it('keeps the dependency-free library and third-party notices in sync with the app', () => {
  const app = JSON.parse(read('package.json'))
  const library = JSON.parse(installed('package.json'))
  expect(library.version).toBe(app.version)
  expect(library.license).toBe(app.license)
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies'])
    expect(Object.keys(library[field] ?? {}), field).toEqual([])
  expect(read('LICENSE').replaceAll('\r\n', '\n')).toBe(installed('LICENSE'))
  expect(read('public/licenses/jstat.txt')).toBe(installed('licenses/jstat.txt'))
  for (const name of ['jstat', 'savvy', 'sheetjs'])
    expect(read('public/licenses/' + name + '.txt')).toMatch(/copyright/i)
  for (const name of ['Maple-Mono', 'Chill-Round-Gothic'])
    expect(read('public/fonts/OFL-' + name + '.txt')).toMatch(/SIL OPEN FONT LICENSE/i)
})

it('keeps the changelog, citations and versioned package links consistent without Git history', () => {
  execFileSync(process.execPath, ['scripts/check-release.mjs', '--offline'])
})

function targets(text: string, zh: boolean) {
  const prefix = 'https://psychpen.leaf.place/docs/' + (zh ? 'zh-CN/' : '')
  return [...text.matchAll(/\]\(([^)]+)\)/g)].map(([, link]) => {
    if (link.startsWith('https://psychpen.leaf.place/docs/')) {
      expect(link.startsWith(prefix), link).toBe(true)
      const [page, anchor] = link.slice(prefix.length).split('#')
      if (page === 'api/' && !anchor) return page
      const file =
        'packages/docs/content/' + (zh ? 'zh-CN/' : '') + (page.slice(0, -1) || 'README') + '.md'
      expect(existsSync(file), link).toBe(true)
      if (!anchor) return page
      const headings = [...read(file).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title.toLowerCase().replaceAll(' ', '-'),
      )
      expect(headings, link).toContain(anchor)
      return page + '#' + headings.indexOf(anchor)
    }
    if (link.startsWith('https://')) return link
    expect(existsSync(link), link).toBe(true)
    if (link === (zh ? 'README.md' : 'README.zh-CN.md')) return 'translation'
    if (link.startsWith('readme/')) {
      const directory = zh ? 'readme/' : 'readme/en/'
      expect(link.startsWith(directory), link).toBe(true)
      return link.slice(directory.length)
    }
    return link
  })
}

const figures = (body: string) =>
  new Set(body.replaceAll(/\]\([^)]+\)/g, ']').match(/\d+(?:[.,]\d+)*(?:%|[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)?/gu))

it('matches README sections, link placement, examples, figures and numeric claims across languages', () => {
  const en = read('README.md').trim().split(/^## /m)
  const zh = read('README.zh-CN.md').trim().split(/^## /m)
  expect(zh).toHaveLength(en.length)
  for (const [i, section] of en.entries()) {
    const [title, ...body] = section.split('\n')
    const [translated, ...other] = zh[i].split('\n')
    expect(targets(translated, true), title).toEqual(targets(title, false))
    expect(targets(other.join('\n'), true), title).toEqual(targets(body.join('\n'), false))
    expect(figures(zh[i]), title).toEqual(figures(section))
  }
  expect(zh[0].split('```').filter((_, i) => i % 2)).toEqual(
    en[0].split('```').filter((_, i) => i % 2),
  )
  expect(zh.at(-1)?.split('\n').slice(1)).toEqual(en.at(-1)?.split('\n').slice(1))
})
