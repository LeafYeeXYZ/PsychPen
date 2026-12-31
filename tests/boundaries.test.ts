import { globSync, readFileSync } from 'node:fs'
import { dirname, resolve, sep } from 'node:path'

import { parseSync, Visitor } from 'vite-plus'
import { expect, it, vi } from 'vite-plus/test'

vi.mock('../src/hooks/useStates', () => ({}))
vi.mock('../src/lib/records/parameters', () => {
  throw new Error('首页不应加载统计参数校验')
})

it('首页可以独立于统计参数校验模块加载', async () => {
  await expect(import('../src/App')).resolves.toHaveProperty('App')
})

it('统计库仅依赖自身源码，应用和 Worker 通过公开入口调用统计库', () => {
  const pkg = resolve('packages/psychpen') + sep
  const library = pkg + 'src' + sep
  const manifest = JSON.parse(readFileSync(pkg + 'package.json', 'utf8'))
  const entries = new Set(Object.keys(manifest.exports).map((key) => 'psychpen' + key.slice(1)))
  const sources = new Set(
    Object.values<Record<string, string>>(manifest.exports).map((entry) =>
      resolve(pkg, entry['psychpen-source']),
    ),
  )
  const errors: string[] = []
  for (const file of globSync([
    'src/**/*.{ts,tsx}',
    'worker/**/*.ts',
    'packages/psychpen/src/**/*.ts',
  ])) {
    const internal = resolve(file).startsWith(library)
    const check = (source: string) => {
      const target = resolve(dirname(file), source)
      if (internal) {
        if (source.startsWith('.') && target.startsWith(library)) return
      } else {
        if (entries.has(source)) return
        if (!source.startsWith('psychpen/') && !target.startsWith(pkg)) return
      }
      errors.push(file + ' → ' + source)
    }
    const { program } = parseSync(file, readFileSync(file, 'utf8'))
    new Visitor({
      ImportDeclaration: (node) => check(node.source.value),
      ExportAllDeclaration(node) {
        if (sources.has(resolve(file))) errors.push(file + ' · 公开入口须逐项列出导出')
        check(node.source.value)
      },
      ExportNamedDeclaration(node) {
        if (node.source) check(node.source.value)
      },
      ImportExpression(node) {
        if (node.source.type === 'Literal') check(String(node.source.value))
        else if (internal) errors.push(file + ' · 动态导入路径无法核对')
      },
    }).visit(program)
  }
  expect(errors).toEqual([])
})
