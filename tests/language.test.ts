import { afterEach, it, expect } from 'vite-plus/test'

import {
  MAIN_PAGES_LABELS,
  VARIABLE_SUB_PAGES_LABELS,
  PLOTS_SUB_PAGES_MAP,
  STATISTICS_SUB_PAGES_MAP,
  TOOLS_VIEW_SUB_PAGES_LABELS,
} from '../src/hooks/useNav'
import { getLanguage, setLanguage, subscribeLanguage, tx, translators } from '../src/lib/locale'
import { menuName } from '../src/lib/menu'
import { englishExample } from '../src/lib/sheet/exampleText'

afterEach(() => setLanguage('zh'))

it('只替换文案占位符，保留数据中的括号、换行与特殊字符', () => {
  const name = '平均值 {1} $& $1 \n“|”'
  expect(tx('{0} 和 {1}', '{1} and {0}', name, 'SD')).toBe(name + ' 和 SD')
  setLanguage('en')
  expect(tx('{0} 和 {1}', '{1} and {0}', name, 'SD')).toBe('SD and ' + name)
  expect(translators.zh('数据', 'Data')).toBe('数据')
})

it('语言切换可取消订阅，方法编号与分组保留原值', () => {
  const events: string[] = []
  const stop = subscribeLanguage(() => events.push(getLanguage()))
  setLanguage('en')
  setLanguage('en')
  stop()
  for (const menu of [PLOTS_SUB_PAGES_MAP, STATISTICS_SUB_PAGES_MAP]) {
    const labels = Object.values(menu).flat()
    expect(new Set(labels.map((label) => menuName(label))).size).toBe(labels.length)
    for (const key of [...Object.keys(menu), ...labels]) {
      expect(menuName(key)).not.toMatch(/\p{Script=Han}/u)
      expect(menuName(key, 'zh')).toBe(key)
    }
  }
  for (const labels of [
    MAIN_PAGES_LABELS,
    VARIABLE_SUB_PAGES_LABELS,
    TOOLS_VIEW_SUB_PAGES_LABELS,
  ]) {
    for (const key of Object.values(labels)) expect(menuName(key)).not.toMatch(/\p{Script=Han}/u)
  }
  setLanguage('zh')
  expect(events).toEqual(['en'])
})

it('内置示例用独立的英文副本，保留原表与数值', () => {
  const source = [{ 组别: '对照', 动机1: 4, 时间: 0, Q3: '-99' }]
  const copy = englishExample(source)
  expect(copy).toEqual([{ Group: 'Control', Motivation1: 4, Time: 0, Q3: '-99' }])
  expect(source[0].组别).toBe('对照')
})
