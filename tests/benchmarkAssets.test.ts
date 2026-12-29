import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

it('公开基准的数值、双语精度表和性能图与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('21 datasets, 72 cases, 454 values')
  expect(output).toContain(
    '18 differences above 1e-6, 18 closer to the independent reference in PsychPen',
  )
  expect(output).toContain('Within limits: PsychPen 454 100.00% R 356 78.41% adjusted R 369 81.28%')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
  expect(output).toContain('224 direct, 230 numeric, 290 rows, 0 above limits')
  expect(output).toContain('Refitted 50 results: 15 to 28 within limits, 404 unchanged')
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
  expect(raw).toHaveLength(14)
  for (const [method, , , field, psychpen, r] of raw) {
    expect(psychpen).not.toBe('')
    expect(r).not.toBe('')
    if (method === 'WLSMV') expect(field).toMatch(/^N[2-5](?:SE)?$/)
    else {
      expect(['CFA', 'CFAml']).toContain(method)
      expect(['AIC', 'BIC', 'SRMR']).toContain(field)
    }
  }
  expect(lines.filter((line) => line.includes(',std.'))).toHaveLength(28)
})

it('两份 README 按数据集列出未计入达标率的 CFA 结果', () => {
  for (const file of ['README.zh-CN.md', 'README.md']) {
    const text = readFileSync(file, 'utf8')
    const rows = text.split('\n').filter((line) => /^\| (HS1939|bfi) ·/.test(line))
    expect(rows.map((row) => row.split(' ')[1])).toEqual(['HS1939', 'bfi'])
    for (const row of rows) {
      const [, model, statistics, count] = row.split('|').map((cell) => cell.trim())
      const dataset = model.split(' · ')[0]
      expect(Number(count)).toBe(raw.filter((cells) => cells[1] === dataset).length)
      if (dataset === 'HS1939') {
        expect(model).toMatch(/ML.+MLR/)
        expect(statistics).toMatch(/SRMR.*AIC.*BIC/)
      } else {
        expect(model).toContain('WLSMV')
        expect(statistics).toContain('N2–N5')
      }
    }
  }
})

it('逐列取最大绝对差，保留双精度舍入以下的误差和调整设置', () => {
  for (const file of ['docs/benchmarks.md', 'docs/en/benchmarks.md']) {
    const text = readFileSync(file, 'utf8')
    const rows = text
      .split('\n')
      .filter((line) => line.startsWith('| ') && line.split('|').length === 8)
      .slice(2)
    expect(rows).toHaveLength(290)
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
