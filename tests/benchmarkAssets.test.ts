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

it('单项用主题蓝，CFA 行内分色并和图例一一对应', () => {
  for (const dir of ['readme/', 'readme/en/']) {
    const chart = readFileSync(dir + 'agreement.svg', 'utf8')
    expect(chart).not.toMatch(/webR|最大绝对差|原生 R|native R/i)
    const ticks = chart.match(/<text [^>]+y="31"[^>]*>[^<]+<\/text>/g)
    expect(ticks?.[0]).toMatch(/(?:PsychPen 与 R 的绝对差|Absolute difference vs R)/)
    expect(ticks?.[1]).toContain('>0</text>')
    for (const tick of ticks ?? [])
      expect(tick).toContain('fill="#475569" font-size="15" font-weight="500"')
    const circles = [...chart.matchAll(/<circle [^>]*fill="(#[\da-f]+)"><title>([^<]+)<\/title>/g)]
    const legend = circles.filter(([, , label]) => !label.startsWith('R · '))
    const marks = circles.filter(([, , label]) => label.startsWith('R · '))
    const colors = new Set(legend.map(([, color]) => color))
    expect(legend).toHaveLength(8)
    expect(colors.size).toBe(2)
    expect(new Set(marks.map(([, color]) => color))).toEqual(colors)
    for (const [i, [, color, label]] of legend.entries()) {
      if (i % 2) {
        expect(label).toBe('χ²')
        expect(color).toBe(legend[1][1])
      } else {
        expect(label).toMatch(/^(?:标准化载荷|Standardized loading)$/)
        expect(color).toBe('#1e40af')
      }
    }
    for (const [, color, name] of marks) {
      expect(color).toBe(name.includes(' · chiSquare · ') ? legend[1][1] : legend[0][1])
    }
    for (const pattern of [/ · std\./, / · chiSquare · /]) {
      const points = marks.filter(([, , name]) => pattern.test(name))
      expect(points).toHaveLength(4)
    }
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
