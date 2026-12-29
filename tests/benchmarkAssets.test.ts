import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

it('公开基准的数值、双语精度表和性能图与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('21 datasets, 72 cases, 462 values')
  expect(output).toContain(
    '18 differences above 1e-6, 18 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 462 100.00% R 364 78.79% adjusted R 377 81.60%')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('224 direct, 238 numeric, 292 rows, 0 above limits')
  expect(output).toContain('Refitted 50 results: 15 to 28 within limits, 412 unchanged')
})

it('两种语言都在柱尾显示相对耗时，webR 仅参与计时', () => {
  expect(readFileSync('docs/package-accuracy.csv', 'utf8')).not.toContain('webR')
  for (const dir of ['readme/', 'readme/en/']) {
    const bars = readFileSync(dir + 'performance.svg', 'utf8')
    expect(bars.match(/ms \(1x\)<\/text>/g)).toHaveLength(8)
    expect(bars.match(/ms \([\d.]+x\)<\/text>/g)).toHaveLength(24)
    expect(bars).not.toMatch(/各组独立刻度|Separate scales|原生 R|native R/i)
  }
})

const lines = readFileSync('docs/package-accuracy.csv', 'utf8').trim().split('\n').slice(1)
const raw = lines.map((line) => line.split(',')).filter((cells) => cells.at(-1) === '')

it('CFA 保留两边的默认输出，数值定义或量尺不同的字段不计算绝对差', () => {
  expect(raw).toHaveLength(6)
  for (const [method, , , field, psychpen, r] of raw) {
    expect(psychpen).not.toBe('')
    expect(r).not.toBe('')
    expect(['CFA', 'CFAml']).toContain(method)
    expect(['AIC', 'BIC', 'SRMR']).toContain(field)
  }
  const ordinal = lines.filter((line) => /^WLSMV,bfi,2694,N[2-5](SE)?,/.test(line))
  expect(ordinal).toHaveLength(8)
  for (const line of ordinal) {
    const [, , , , x, r, diff] = line.split(',')
    expect(diff).not.toBe('')
    expect(Number(diff)).toBe(Math.abs(Number(x) - Number(r)))
  }
  expect(lines.filter((line) => line.includes(',std.'))).toHaveLength(28)
})

it('两份 README 说明未计入达标率的 HS1939 结果', () => {
  for (const file of ['README.zh-CN.md', 'README.md']) {
    const text = readFileSync(file, 'utf8')
    const note = text.split('\n').find((line) => line.startsWith('_') && line.includes('HS1939'))
    expect(note).toContain(String(raw.length))
    expect(note).toMatch(/ML.+MLR.*SRMR.*AIC.*BIC/)
  }
})

it('逐列取最大绝对差，保留双精度舍入以下的误差和调整设置', () => {
  for (const file of ['docs/benchmarks.md', 'docs/en/benchmarks.md']) {
    const text = readFileSync(file, 'utf8')
    const rows = text
      .split('\n')
      .filter((line) => line.startsWith('| ') && line.split('|').length === 8)
      .slice(2)
    expect(rows).toHaveLength(292)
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
    for (const mark of 'abcdef') {
      expect(cells.some((c) => c[5].endsWith('<sup>' + mark + '</sup>'))).toBe(true)
      expect(text).toContain('- <sup>' + mark + '</sup>')
    }
  }
})
