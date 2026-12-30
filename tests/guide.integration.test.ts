import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

import { PLOTS_SUB_PAGES_MAP, STATISTICS_SUB_PAGES_MAP } from '../src/hooks/useNav'
import { menuName } from '../src/lib/menu'

for (const lang of ['en', 'zh'] as const) {
  const folder = lang === 'zh' ? 'packages/docs/content/zh-CN' : 'packages/docs/content'
  for (const [chapter, groups] of [
    ['statistics', STATISTICS_SUB_PAGES_MAP],
    ['plots', PLOTS_SUB_PAGES_MAP],
  ] as const) {
    it(`${folder}/${chapter}.md 的分组和方法与界面顺序一致`, () => {
      const guide = readFileSync(`${folder}/${chapter}.md`, 'utf8')
      const headings = guide.match(/^#{2,3} .+$/gm)
      expect(headings).toEqual([
        lang === 'zh' ? '## 总览' : '## Overview',
        ...Object.entries<string[]>(groups).flatMap(([group, methods]) => [
          '## ' + menuName(group, lang),
          ...methods.map((method) => '### ' + menuName(method, lang)),
        ]),
      ])
    })
  }
}
