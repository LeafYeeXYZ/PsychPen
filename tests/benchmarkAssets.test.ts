import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

it('公开数据基准的样本量、耗时中位数、绝对差和双语图表与 CSV 一致', () => {
  const output = execFileSync(process.execPath, ['tests/benchmarks/report.mjs', '--check'], {
    encoding: 'utf8',
  })
  expect(output).toContain('21 datasets, 72 cases, 454 values')
  expect(output).toContain('Extended CFA 35 models, 260 loadings')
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

it('按未舍入的绝对差降序展示所有超过 10⁻⁶ 的可比结果', () => {
  const values = readFileSync('docs/package-accuracy.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => line.split(','))
    .filter((cells) => cells[6] !== '')
  const ranked = values
    .filter((cells) => Number(cells[6]) > 1e-6)
    .toSorted((a, b) => Number(b[6]) - Number(a[6]))
  expect(ranked).toHaveLength(17)
  for (const dir of ['readme/', 'readme/en/']) {
    const chart = readFileSync(dir + 'agreement.svg', 'utf8')
    expect(chart).not.toMatch(/webR|原生 R|native R/i)
    expect(chart).not.toMatch(/<circle|#f1f5f9|3\.74%/)
    const marks = [...chart.matchAll(/<g><title>([^<]+)<\/title>([\s\S]*?)<\/g>/g)]
    expect(marks).toHaveLength(ranked.length)
    expect(chart).toMatch(/<pattern id="hatch"[^>]*>\s*<rect [^>]*fill="#b6c2d1"\/>\s*<path /)
    expect(chart).not.toMatch(/>(PsychPen|R)<\/text>/)
    expect(chart.match(/fill="url\(#hatch\)"/g)).toHaveLength(14)
    expect(chart.match(/[^*]\*<\/text>/g)).toHaveLength(6)
    expect(chart.match(/\*\*<\/text>/g)).toHaveLength(8)
    let previous = Infinity
    for (const [i, [, label, row]] of marks.entries()) {
      const [method, sample, , , psychpen, r, gap] = ranked[i]
      expect(label).toContain(sample + ' · ')
      expect(label).toContain('PsychPen ' + psychpen + ' · R ' + r + ' · Δ ' + gap)
      expect(row.match(/<text /g)).toHaveLength(3)
      const mark = method === 'LMM' ? '*' : ['Ordinal', 'Multinomial'].includes(method) ? '**' : ''
      expect(row.match(/\*+(?=<\/text>)/)?.[0] ?? '').toBe(mark)
      const bar = row.match(/<rect [^>]*width="([\d.]+)"[^>]*fill="([^"]+)"/)
      expect(bar?.[2]).toBe(mark ? 'url(#hatch)' : '#1e40af')
      const width = Number(bar?.[1])
      expect(width).toBeGreaterThan(0)
      expect(width).toBeLessThanOrEqual(previous)
      previous = width
    }
    expect(chart).toMatch(/随机截距方差|Random intercept variance/)
    expect(chart).toMatch(/校正 χ²|Scaled χ²/)
    expect(chart).toMatch(/阈值 5|Threshold 5/)
    expect(chart).toMatch(/精神分裂症组截距|Schizophrenia intercept/)
  }
})

it('CFA 保留两边的默认输出，数值定义或量尺不同的字段不计算绝对差', () => {
  const lines = readFileSync('docs/package-accuracy.csv', 'utf8').trim().split('\n').slice(1)
  const raw = lines.map((line) => line.split(',')).filter((cells) => cells.at(-1) === '')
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
