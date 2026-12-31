import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

import baseline from './size-baseline.json' with { type: 'json' }

export function measure(data: Buffer) {
  return { raw: data.length, gzip: gzipSync(data, { level: 6 }).length }
}

// Compression varies slightly across Node and bundler versions. Report growth without a hard limit.
export function reportSizes(
  section: 'web' | 'npm',
  files: Record<string, ReturnType<typeof measure>>,
) {
  const previous: Record<string, number> = baseline[section]
  const current: Record<string, number> = {}
  console.log(section, '原始体积 / gzip 体积 / 相比基线的变化')
  for (const [key, { raw, gzip }] of Object.entries(files)) {
    if (!(raw > 0 && gzip > 0)) throw new Error('无效体积 ' + key)
    current[key] = gzip
    const diff = gzip - previous[key]
    const delta = Object.hasOwn(previous, key) ? (diff > 0 ? '+' : '') + diff + ' B' : '新增'
    console.log(key, raw + ' B', gzip + ' B gzip', delta)
  }
  const missing = Object.keys(previous).filter((key) => !Object.hasOwn(current, key))
  if (process.argv.includes('--update')) {
    const path = new URL('./size-baseline.json', import.meta.url)
    writeFileSync(path, JSON.stringify({ ...baseline, [section]: current }, null, 2) + '\n')
  } else if (missing.length) throw new Error('未检出基线项目 ' + missing.join(', '))
}

function directoryBytes(path: string) {
  return readdirSync(path, { recursive: true, withFileTypes: true }).reduce(
    (n, f) => n + (f.isFile() ? statSync(join(f.parentPath, f.name)).size : 0),
    0,
  )
}

if (import.meta.main) {
  const root = '.cloudflare/output/v1/workers/default/assets'
  if (existsSync(join(root, '_webr'))) throw new Error('构建中存在遗留的 webR 资源')
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  const entry = new Set(
    [...html.matchAll(/\b(?:src|href)="\/(build\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]),
  )
  const files = readdirSync(join(root, 'build'), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && /\.(js|css)$/.test(f.name))
    .map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/'))
    .toSorted()
  if (!entry.size || ![...entry].every((f) => files.includes(f)))
    throw new Error('请先在项目根目录执行 vp build')
  const sizes: Record<string, ReturnType<typeof measure>> = {
    entry: { raw: 0, gzip: 0 },
    'all JS/CSS': { raw: 0, gzip: 0 },
    'Cloudflare Worker': measure(readFileSync(join(root, '../bundle/index.js'))),
  }
  for (const name of files) {
    const { raw, gzip } = measure(readFileSync(join(root, name)))
    const worker = /^(.+\.worker)-[\w-]+\.js$/.exec(basename(name))
    const groups = ['all JS/CSS']
    if (entry.has(name)) groups.push('entry')
    if (worker) groups.push(worker[1])
    for (const group of groups) {
      const total = (sizes[group] ??= { raw: 0, gzip: 0 })
      total.raw += raw
      total.gzip += gzip
    }
  }
  reportSizes('web', sizes)
  console.log('全部静态资源', directoryBytes(root) + ' B')
}
