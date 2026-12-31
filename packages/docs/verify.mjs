import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { methodCoverage } from '../../tests/fixtures/methodCoverage.ts'
import { languages, prefix, root, site } from './paths.mjs'

export function verify(out) {
  const bases = languages.map(prefix)
  const ids = new Map()
  const links = []
  const chapters = new Map()
  for (const name of readdirSync(out, { recursive: true })) {
    if (!name.endsWith('.html')) continue
    const path = '/docs/' + name.replaceAll('\\', '/').replace(/index\.html$/, '')
    const html = readFileSync(join(out, name), 'utf8')
    if (html.match(/<h1\b/g)?.length !== 1) throw new Error('Expected one title in ' + path)
    if (/<script\b(?![^>]*\ssrc=)|\son\w+="/i.test(html))
      throw new Error('Inline script in ' + path)
    if (html.includes('id="tsd-nav-container"') && /<nav class="tsd-navigation">\s*<a /.test(html))
      throw new Error('Duplicate API home link in ' + path)
    if (html.includes('<article>') || bases.includes(path)) {
      const body = html.slice(html.indexOf('<body>'))
      const menu = body.match(/<details class="chapters"[^>]*>([\s\S]*?)<\/details>/)?.[1]
      if (!menu || body.slice(0, body.indexOf('</header>')).includes('<nav'))
        throw new Error('Expected one chapter menu in ' + path)
      const targets = [...menu.matchAll(/<a href="([^"]+)"( aria-current="page")?>/g)]
      if (targets.filter((m) => m[2]).length !== 1 || !targets.some((m) => m[1] === path && m[2]))
        throw new Error('Incorrect current chapter in ' + path)
      chapters.set(
        path,
        targets.map((m) => m[1]),
      )
    }
    const anchors = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
    if (new Set(anchors).size !== anchors.length) throw new Error('Duplicate anchor in ' + path)
    ids.set(path, new Set(anchors))
    for (const [, url] of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
      const target = new URL(url, site + path)
      if (!['https:', 'http:', 'mailto:'].includes(target.protocol))
        throw new Error(`Unexpected link in ${path}: ${url}`)
      if (target.origin !== site) continue
      links.push([
        path,
        decodeURIComponent(target.pathname),
        decodeURIComponent(target.hash.slice(1)),
      ])
    }
  }
  const errors = []
  for (const lang of languages) {
    const base = prefix(lang)
    const index = JSON.parse(
      readFileSync(join(out, base.slice('/docs/'.length), 'search.json'), 'utf8'),
    )
    const functions = new Set(
      index
        .filter(([, , url]) => url.startsWith(base + 'api/functions/'))
        .map(([name]) => name.split('.').at(-1)),
    )
    for (const [method, [, ...apis]] of Object.entries(methodCoverage))
      for (const api of apis)
        if (!functions.has(api)) errors.push(`Missing ${lang} API page for ${method}: ${api}`)
    const pages = [...chapters.keys()].filter(
      (path) => path.startsWith(prefix('zh')) === (lang === 'zh'),
    )
    const expected = new Set([...pages, base + 'api/'])
    for (const page of pages) {
      const targets = chapters.get(page)
      if (
        targets.length !== expected.size ||
        ![...expected].every((path) => targets.includes(path))
      )
        errors.push('Incomplete chapter menu: ' + page)
    }
    for (const [, , url] of index) {
      const [path, hash] = url.split('#')
      links.push([base + 'search.json', path, hash])
    }
  }
  for (const [from, path, hash] of links) {
    const anchors = ids.get(path)
    const valid = anchors
      ? !hash || anchors.has(hash)
      : path === '/' ||
        (path.startsWith('/docs/')
          ? existsSync(join(out, path.slice('/docs/'.length))) && !path.endsWith('/')
          : existsSync(join(root, 'public', path)))
    if (!valid) errors.push(`${from} → ${path}${hash ? '#' + hash : ''}`)
  }
  if (errors.length)
    throw new Error(`${errors.length} unresolved links\n${errors.slice(0, 20).join('\n')}`)
  console.log(`Verified ${ids.size} documentation pages and ${links.length} internal links`)
}
