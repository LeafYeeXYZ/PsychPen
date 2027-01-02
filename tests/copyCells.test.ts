import { expect, it } from 'vite-plus/test'

import { sheetText } from '../src/lib/publication/book'
import * as pub from '../src/lib/publication/table'
it('复制保留小概率、单侧区间、组合数值和文本标签', () => {
  const { tables, table } = pub.createTables()
  const x = 1 / 3
  table(
    '检验',
    ['组别', 'p', '估计', '区间', '频数'],
    [
      [
        '=自定义',
        pub.probability(0.000012),
        pub.formatted(x, '<b><i>.333</i></b>'),
        pub.openBounds(-Infinity, x),
        pub.compound([3, 100 * x], ['n', '%'], '3<br />33.3%'),
      ],
    ],
  )
  const copy = JSON.parse(JSON.stringify(tables[0]))
  expect(sheetText(copy).split('\n')[1]).toBe("'=自定义\t<.001***\t.333\t(−∞, .333]\t3 33.3%")
  expect(sheetText(copy, true).split('\n')[1]).toBe(
    ["'=自定义", 0.000012, x, '−∞', x, 3, 100 * x].join('\t'),
  )
  expect(sheetText(copy, true).split('\n')[0]).toContain('频数 n\t频数 %')
})
