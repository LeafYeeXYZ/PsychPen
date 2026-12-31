import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

it('核对双语文档、README 和统计库生成的性能图', () => {
  execFileSync(process.execPath, ['packages/psychpen/benchmarks/report.mjs', '--check', '--docs'])
})

it('两种语言都在柱尾显示相对耗时，webR 仅参与计时', () => {
  expect(
    readFileSync('packages/psychpen/benchmarks/results/package-accuracy.csv', 'utf8'),
  ).not.toContain('webR')
  for (const dir of ['readme/', 'readme/en/']) {
    const bars = readFileSync(dir + 'performance.svg', 'utf8')
    expect(bars.match(/ms \(1x\)<\/text>/g)).toHaveLength(8)
    expect(bars.match(/ms \([\d.]+x\)<\/text>/g)).toHaveLength(26)
    expect(bars.match(/<title>R · /g)).toHaveLength(8)
    expect(bars.match(/<title>webR · /g)).toHaveLength(8)
    expect(bars).not.toMatch(/WLSMV\) · bfi|(?:潜在剖面分析|Latent profiles) · NeuroCog/)
    const big = bars.split(' · BIG5</title>').slice(1)
    expect(big).toHaveLength(2)
    for (const row of big) {
      expect(row).toMatch(/<title>PsychPen · [\d.]+ms \(1x\)<\/title>/)
      expect(row.match(/<title>[^<]+? · /g)).toEqual([
        '<title>PsychPen (GPU) · ',
        '<title>PsychPen · ',
        '<title>R · ',
        '<title>webR · ',
      ])
    }
    expect(bars).toContain('>PsychPen (GPU)</text>')
    expect(bars.match(/<title>PsychPen \(GPU\) · /g)).toHaveLength(2)
    expect(bars.match(/<rect [^>]*fill="#dc2626"/g)).toHaveLength(3)
    expect(bars).not.toMatch(/各组独立刻度|Separate scales|原生 R|native R/i)
  }
})

it('逐列取最大绝对差，保留双精度舍入以下的误差和调整设置', () => {
  for (const file of [
    'packages/docs/content/benchmarks.md',
    'packages/docs/content/zh-CN/benchmarks.md',
  ]) {
    const text = readFileSync(file, 'utf8')
    const table = text
      .split('\n\n')
      .find((block) => /^\| (?:Method +\| Statistic|统计方法 +\| 统计量)/.test(block))
    const rows = table?.split('\n').slice(2) ?? []
    expect(rows.find((line) => line.includes('BIG5') && /\| p +\|/.test(line))).toContain(
      '3.01 × 10⁻¹⁵⁴¹⁷',
    )
    const cells = rows.map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim()),
    )
    expect(new Set(cells.map(([method, stat]) => method + ' / ' + stat)).size).toBe(cells.length)
    const threshold = cells.find(([, stat]) => stat === '阈值' || stat === 'Threshold')
    expect(threshold?.slice(2)).toEqual([
      '–',
      '2.61 × 10⁻¹⁵',
      '1.13 × 10⁻⁵',
      '1.07 × 10⁻⁷<sup>b</sup>',
    ])
    expect(cells.find(([, stat]) => stat === 'ω')?.[3]).toBe('2.35 × 10⁻¹⁷')
    for (const mark of 'abcdefgh') {
      expect(cells.some((c) => c[5].endsWith('<sup>' + mark + '</sup>'))).toBe(true)
      expect(text).toContain('- <sup>' + mark + '</sup>')
    }
  }
})

it('两份 README 按组计算通过率，组内比例等权平均后再舍入', () => {
  const groups = readFileSync('packages/psychpen/benchmarks/results/package-pass-rates.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => row.split(','))
  const strict = [],
    mean = []
  for (const i of [2, 3, 4]) {
    const fractions = groups.map((row) => Number(row[i]) / Number(row[1]))
    strict.push(((100 * fractions.filter((v) => v === 1).length) / groups.length).toFixed(2) + '%')
    mean.push(((100 * fractions.reduce((sum, v) => sum + v, 0)) / groups.length).toFixed(2) + '%')
  }
  for (const name of ['README.md', 'README.zh-CN.md']) {
    const readme = readFileSync(name, 'utf8').replaceAll(/ +/g, ' ')
    for (const values of [strict, mean]) expect(readme).toContain('| ' + values.join(' | ') + ' |')
  }
})
