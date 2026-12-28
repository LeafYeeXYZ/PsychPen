import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { root, site } from './paths.mjs'

export function verify(out) {
  const ids = new Map()
  const links = []
  for (const name of readdirSync(out, { recursive: true })) {
    if (!name.endsWith('.html')) continue
    const path = '/docs/' + name.replaceAll('\\', '/').replace(/index\.html$/, '')
    const html = readFileSync(join(out, name), 'utf8')
    if (html.match(/<h1\b/g)?.length !== 1) throw new Error('Expected one title in ' + path)
    if (/<script\b(?![^>]*\ssrc=)|\son\w+="/i.test(html))
      throw new Error('Inline script in ' + path)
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
