import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

import { PLOTS_SUB_PAGES_MAP, STATISTICS_SUB_PAGES_LABELS } from '../src/hooks/useNav'
import { menuName } from '../src/lib/menu'
import { methodCoverage } from './fixtures/methodCoverage'

for (const lang of ['en', 'zh'] as const) {
  const folder = lang === 'zh' ? 'packages/docs/content/zh-CN' : 'packages/docs/content'
  it(`${folder}/plots.md 的分组和方法与界面顺序一致`, () => {
    const guide = readFileSync(`${folder}/plots.md`, 'utf8')
    expect(guide.match(/^#{2,3} .+$/gm)).toEqual([
      lang === 'zh' ? '## 总览' : '## Overview',
      ...Object.entries(PLOTS_SUB_PAGES_MAP).flatMap(([group, methods]) => [
        '## ' + menuName(group, lang),
        ...methods.map((method) => '### ' + menuName(method, lang)),
      ]),
    ])
  })

  it(`${folder}/statistics covers each method once and links its public APIs`, () => {
    const overview = readFileSync(`${folder}/statistics.md`, 'utf8')
    const files = [...overview.matchAll(/\]\((statistics\/[\w-]+\.md)\)/g)]
    const labels: Record<string, string> = STATISTICS_SUB_PAGES_LABELS
    const methods = new Map(
      Object.entries(methodCoverage).map(([key, [, ...apis]]) => {
        const name = menuName(labels[key], lang)
          .replace('T检验', ' t 检验')
          .replace("Welch's T Test", 'Welch')
        return [name, apis]
      }),
    )
    const prefix =
      'https://psychpen.leaf.place/docs/' + (lang === 'zh' ? 'zh-CN/' : '') + 'api/functions/'
    const found: string[] = []
    for (const [, file] of files) {
      const guide = readFileSync(`${folder}/${file}`, 'utf8')
      const headings = [...guide.matchAll(/^(#+) (.+)$/gm)]
      expect(
        headings.some(([, , name]) => methods.has(name)),
        file,
      ).toBe(true)
      for (const [i, heading] of headings.entries()) {
        const [, level, name] = heading
        const expected = methods.get(name)
        if (!expected) continue
        found.push(name)
        const next = headings
          .slice(i + 1)
          .find(([, depth, title]) => depth.length < level.length || methods.has(title))
        const body = guide.slice(heading.index, next?.index).trimEnd()
        const urls = [...body.matchAll(/\]\(([^)]+\/api\/functions\/[^)]+)\)/g)]
        const apis = urls.map(([, url]) => {
          expect(url.startsWith(prefix), url).toBe(true)
          return url.split('.').at(-1)?.replace(/\/$/, '')
        })
        expect(apis, name).toEqual(expect.arrayContaining(expected))
        expect(body, name).toMatch(/\/api\/functions\/[\w.]+\/\)$/)
      }
    }
    expect(found.toSorted()).toEqual([...methods.keys()].toSorted())
  })
}
