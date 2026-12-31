import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { pkg, repo, root } from '../packages/docs/paths.mjs'

const read = (file) => readFileSync(join(root, file), 'utf8')
const { version } = pkg
const tag = 'v' + version
assert.equal(JSON.parse(read('package.json')).version, version, 'Workspace and library versions')
const latest = read('CHANGELOG.md').match(/^#{2,3} \[?v?(\d+\.\d+\.\d+(?:-[\w.-]+)?)/m)
assert.equal(latest?.[1], version, 'Latest release in CHANGELOG.md')

const cff = read('CITATION.cff')
const field = (key) => {
  const value = cff.match(new RegExp('^ *(?:- )?' + key + ': (.+)$', 'm'))?.[1].trim()
  assert(value, 'Missing CITATION.cff field ' + key)
  return value.replace(/^(['"])(.*)\1$/, '$2')
}
assert.equal(field('version'), version, 'CITATION.cff version')
assert.equal(field('repository-code'), repo, 'CITATION.cff repository')
assert.equal(field('url'), repo + '/releases/tag/' + tag, 'CITATION.cff release URL')
const date = field('date-released')
assert.match(date, /^\d{4}-\d{2}-\d{2}$/)
assert.equal(new Date(date).toISOString().slice(0, 10), date, 'CITATION.cff release date')
const author = field('family-names') + ', ' + field('given-names')
const citation = `${author} (${date.slice(0, 4)}). _${field('title')}_ (Version ${version}) [Computer software]. GitHub. ${field('url')}`
for (const file of ['README.md', 'README.zh-CN.md']) {
  assert(read(file).trimEnd().endsWith(citation), file + ' citation differs from CITATION.cff')
}

const library = read('packages/psychpen/README.md')
const links = [...library.matchAll(/\]\((https:\/\/github\.com\/[^)]+\/blob\/[^)]+)\)/g)].map(
  (m) => m[1],
)
const base = repo + '/blob/' + tag + '/'
assert(library.includes(tag + '](' + base), 'Package README guide version')
for (const url of links) assert(url.startsWith(base), 'Unexpected package README link ' + url)
for (const path of ['api.md', 'zh-CN/api.md', 'LICENSE', 'packages/psychpen/licenses/jstat.txt']) {
  assert(
    links.some(
      (url) => url.endsWith('/' + path) && (path !== 'api.md' || !url.includes('/zh-CN/')),
    ),
    'Missing package README link ' + path,
  )
}

const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
if (!process.argv.includes('--offline')) {
  const tags = git('tag', '--points-at', 'HEAD', '--list', 'v[0-9]*')
  if (tags || process.argv.includes('--tag')) assert.equal(tags, tag, 'Expected HEAD at ' + tag)
  // Tagged guides can predate a move in the working tree.
  const tagged = git('tag', '--list', tag)
  for (const url of links) {
    const path = url.slice(base.length)
    if (tagged) git('cat-file', '-e', 'refs/tags/' + tag + ':' + path)
    else assert(existsSync(join(root, path)), 'Missing release file ' + path)
  }
}
console.log('Verified release metadata for ' + tag)
