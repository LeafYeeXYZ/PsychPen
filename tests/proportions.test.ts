import { expect, it } from 'vite-plus/test'

import { proportionReport } from '../src/lib/calculates/proportionReport'

const settings = { variable: 'pass', group: 'arm', event: '1' }
const rows = [
  { pass: 1, arm: 10, n: 7 },
  { pass: 0, arm: 10, n: 18 },
  { pass: 1, arm: 2, n: 13 },
  { pass: 0, arm: 2, n: 7 },
]
it('按数值组顺序计算比例差，汇总与逐行数据一致', () => {
  const { report: weighted } = proportionReport([...rows, { pass: 1, arm: 10 }], {
    ...settings,
    count: 'n',
  })
  expect(weighted).toContain('“2”减“10”')
  expect(weighted).toContain('因缺失排除 1 条')
  const { report: raw } = proportionReport(
    rows.flatMap((r) => Array(r.n).fill(r)),
    settings,
  )
  for (const text of ['.37', '.029', '[.05, .69]', 'Yates']) {
    expect(raw).toContain(text)
    expect(weighted).toContain(text)
  }
  expect(
    proportionReport(rows, { ...settings, event: '0', count: 'n', correct: false }).report,
  ).toContain('.013')
})
it('单侧比例检验报告有方向的 z 和单侧 p', () => {
  const { report } = proportionReport(rows, { ...settings, count: 'n', alternative: 'greater' })
  expect(report).toContain('比例差 ＞ 0')
  expect(report).toContain('<i>z</i> = 2.18')
  expect(report).not.toContain('χ²')
})
it('标出小期望数并拒绝无效事件和频数', () => {
  expect(proportionReport(rows, settings).report).toContain('Fisher')
  expect(() => proportionReport(rows, { ...settings, event: 'yes' })).toThrow()
  expect(() => proportionReport([...rows, { pass: 2, arm: 10 }], settings)).toThrow()
  expect(() =>
    proportionReport([...rows, { pass: 0, arm: 10, n: -2 }], { ...settings, count: 'n' }),
  ).toThrow()
})
