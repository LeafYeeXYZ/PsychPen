import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = '.cloudflare/output/v1/workers/default/assets'
const html = readFileSync(join(root, 'index.html'), 'utf8')
const entry = new Set(
  [...html.matchAll(/\b(?:src|href)="\/(build\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]),
)
const all = readdirSync(join(root, 'build'), { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.(js|css)$/.test(f.name))
  .map((f) => relative(root, join(f.parentPath, f.name)))
if (!entry.size || ![...entry].every((f) => all.includes(f)))
  throw new Error('请先在项目根目录执行 vp build')
const sizes = all.map((name) => {
  const file = readFileSync(join(root, name))
  return { name, raw: file.length, gzip: gzipSync(file, { level: 6 }).length }
})
function report(name: string, files: typeof sizes) {
  console.log(
    name,
    files.length + ' 个文件',
    files.reduce((n, f) => n + f.raw, 0) + ' B',
    files.reduce((n, f) => n + f.gzip, 0) + ' B gzip',
  )
}
report(
  '首页入口',
  sizes.filter((f) => entry.has(f.name)),
)
report('全部 JS/CSS', sizes)
function directoryBytes(path: string) {
  return readdirSync(path, { recursive: true, withFileTypes: true }).reduce(
    (n, f) => n + (f.isFile() ? statSync(join(f.parentPath, f.name)).size : 0),
    0,
  )
}
if (existsSync(join(root, '_webr'))) throw new Error('构建中存在遗留的 webR 资源')
console.log('全部静态资源', directoryBytes(root) + ' B')
