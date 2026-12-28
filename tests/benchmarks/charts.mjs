import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { labels } from './methods.mjs'
import { cfaRows, difference, number, ratio, superscript } from './results.mjs'

const fonts = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8')
const blue = '#1e40af',
  amber = '#b45309'
const ink = '#172554',
  muted = '#475569',
  grid = '#e2e8f0'
const colors = [blue, '#64748b', '#b6c2d1']
const xml = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const px = (x) => Number(x.toFixed(3))
function text(x, y, value, anchor = 'start', fill = ink, weight = 500, size = 17) {
  return `<text x="${px(x)}" y="${px(y)}" text-anchor="${anchor}" fill="${fill}" font-size="${size}" font-weight="${weight}">${xml(value)}</text>`
}
function line(x, y, end, bottom, color = grid) {
  return `<path d="M${x} ${y}L${end} ${bottom}" stroke="${color}"/>`
}
function leader(path, color) {
  return `<path d="${path}" stroke="${color}" stroke-width="1.25" fill="none" stroke-linejoin="round"/>`
}
function rect(x, y, width, height, color) {
  return `<rect x="${x}" y="${y}" width="${px(width)}" height="${height}" rx="2" fill="${color}"/>`
}
function dot(x, y, color, label) {
  return `<circle cx="${px(x)}" cy="${y}" r="5" fill="${color}"><title>${xml(label)}</title></circle>`
}
function svg(lang, title, desc, height, body) {
  const family = lang
    ? "system-ui, -apple-system, 'Segoe UI', sans-serif"
    : 'Bench, system-ui, sans-serif'
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}" role="img" aria-labelledby="title desc">`,
    '<title id="title">' + xml(title) + '</title><desc id="desc">' + xml(desc) + '</desc>',
    `<rect width="960" height="${height}" rx="12" fill="white"/>`,
    ...(lang ? [] : ['<style>' + fonts + '</style>']),
    '<g font-family="' + family + '" style="font-variant-numeric:tabular-nums">',
    ...body,
    '</g>',
    '</svg>',
    '',
  ].join('\n')
}

// Select before comparing the engines. Use the eight longest warm PsychPen times.
export function slowest(rows) {
  return [...rows].toSorted((a, b) => b[1].time.psychpen - a[1].time.psychpen).slice(0, 8)
}

export function bars(rows, lang) {
  const body = []
  const selection = slowest(rows)
  const engines = ['PsychPen', 'R', 'webR']
  for (const [i, label] of engines.entries()) {
    const left = [22, 160, 232][i]
    body.push(rect(left, 19, 18, 11, colors[i]), text(left + 26, 30, label, 'start', ink, 600))
  }
  const start = 238,
    span = lang ? 571 : 559,
    step = 78
  for (const [i, [id, { n, sample, time }]] of selection.entries()) {
    const top = 49 + i * step
    const name = labels.get(id)[lang]
    const values = [time.psychpen, time.R, time.webR]
    const longest = Math.max(...values)
    body.push(
      '<g><title>' + xml(name + ' · ' + sample) + '</title>',
      line(22, top, 938, top),
      text(22, top + 33, name, 'start', ink, 600, 17),
      text(22, top + 56, sample + ' · N = ' + number(n), 'start', muted, 450, 15),
    )
    for (const [j, value] of values.entries()) {
      const width = (span * value) / longest
      const label = ratio(value) + 'ms (' + ratio(value / time.psychpen) + 'x)'
      const y = top + 18 + j * 21
      body.push(
        `<g><title>${engines[j]} · ${label}</title>`,
        rect(start, y - 6, width, 12, colors[j]),
        text(start + width + 9, y + 5.5, label, 'start', j ? muted : blue, j ? 400 : 700, 16),
        '</g>',
      )
    }
    body.push('</g>')
  }
  return svg(
    lang,
    lang ? 'Warm time per call' : '预热后的单次耗时',
    lang
      ? 'Median milliseconds per call for PsychPen, R and webR. Each ratio is relative to PsychPen in the same row. Bars start at zero.'
      : '从上到下分别是 PsychPen、R 和 webR 的耗时中位数。柱长从零开始，括号为同组耗时相对 PsychPen 的倍数。',
    51 + selection.length * step,
    body,
  )
}

// Move overlapping marks vertically. Preserve every horizontal coordinate.
function pack(points) {
  const placed = []
  for (const mark of points.toSorted((a, b) => b.value - a.value)) {
    let level = 0
    while (placed.some((p) => p.level === level && Math.abs(mark.x - p.x) < 12)) {
      level = level <= 0 ? 1 - level : -level
    }
    placed.push({ ...mark, level })
  }
  return placed
}

const zero = 232,
  small = 294,
  start = 366,
  end = 800
const exponents = [-16, -13, -10, -7, -4, -1]
function coordinate(value) {
  const lower = exponents[0],
    upper = exponents.at(-1)
  assert(
    Number.isFinite(value) && value >= 0 && value <= 10 ** upper,
    'Absolute difference exceeds the chart range',
  )
  return value === 0
    ? zero
    : value < 10 ** lower
      ? small
      : start + ((Math.log10(value) - lower) * (end - start)) / (upper - lower)
}
function peakLabel(mark, y, color) {
  const x = px(mark.x)
  const label = difference(mark.value)
  return [
    leader(`M${px(x + 6)} ${y}l12 -8h8`, color),
    text(x + 32, y - 2, label, 'start', color, 650, 16),
  ]
}

export function dots(rows, lang) {
  const body = [
    text(
      22,
      31,
      lang ? 'Absolute difference vs R' : 'PsychPen 与 R 的绝对差',
      'start',
      muted,
      500,
      15,
    ),
  ]
  const ticks = [zero, small, ...exponents.map((i) => coordinate(10 ** i))]
  const axis = ['0', '<10⁻¹⁶', ...exponents.map((i) => '10' + superscript(i))]
  let top = 46
  function row(name, height, metric) {
    const y = top + height / 2
    body.push(line(22, top, 938, top), text(22, y - 3, name, 'start', ink, 600, 16))
    if (metric) body.push(text(22, y + 17, metric, 'start', muted, 400, 14))
    else {
      const x = lang ? 144 : 122
      body.push(
        dot(27, y + 12, blue, lang ? 'Standardized loading' : '标准化载荷'),
        text(39, y + 17, lang ? 'Std. loading' : '标准化载荷', 'start', muted, 400, 14),
        dot(x, y + 12, amber, 'χ²'),
        text(x + 12, y + 17, 'χ²', 'start', muted, 400, 14),
      )
    }
    for (const x of ticks) body.push(line(x, top + 1, x, top + height, '#edf2f7'))
  }
  for (const [i, x] of ticks.entries()) body.push(text(x, 31, axis[i], 'middle', muted, 500, 15))
  // Count bfi alpha once. The item analysis and the standalone call use identical scores.
  for (const [name, zh, en, fields, include] of [
    [
      ['内部一致性', 'Internal consistency'],
      'Cronbach’s α',
      'Cronbach’s α',
      /^alpha$/,
      (id) => id !== 'Items',
    ],
    [['组合信度', 'Composite reliability'], 'McDonald’s ω', 'McDonald’s ω', /^omega$/],
    [['组内相关', 'Intraclass correlation'], 'ICC', 'ICC', /^ICC/],
    [
      ['Pearson 相关', 'Pearson correlation'],
      '相关系数 r',
      'Coefficient r',
      /^r$/,
      (id) => id.startsWith('Pearson'),
    ],
    [['均值与相关检验', 'Mean & correlation tests'], 't 值', 't statistic', /^t$/],
    [['方差分析', 'Analysis of variance'], 'F 值', 'F statistic', /F$/, (id) => id !== 'Levene'],
    [['混合模型', 'Mixed models'], '随机截距方差', 'Intercept variance', /^interceptVar$/],
    [['探索性因子分析', 'EFA'], '因子载荷', 'Loadings', /^loading\d+$/],
  ]) {
    const marks = []
    for (const [id, { sample, values }] of rows)
      for (const [field, { dr }] of values) {
        if (!fields.test(field) || (include && !include(id))) continue
        marks.push({
          value: dr,
          x: coordinate(dr),
          label: ['R', labels.get(id)[lang], sample, field, difference(dr)].join(' · '),
        })
      }
    assert(marks.length > 0, name[lang])
    const points = pack(marks)
    const levels = points.map((p) => p.level)
    const above = Math.max(30, 13 - 12 * Math.min(...levels)),
      below = Math.max(28, 13 + 12 * Math.max(...levels))
    row(name[lang], above + below, lang ? en : zh)
    for (const point of points)
      body.push(dot(point.x, top + above + point.level * 12, blue, point.label))
    body.push(...peakLabel(points[0], top + above, blue))
    top += above + below
  }
  for (const { id, name, item, loading, chi } of cfaRows(rows)) {
    row(lang ? 'CFA' : '验证性因子分析', 58)
    const variant = id === 'FIML' ? 'FIML' : name.split(' · ')[0]
    body.push(text(lang ? 64 : 145, top + 26, variant, 'start', muted, 400, 14))
    for (const [key, value, color, dy] of [
      [item, loading.dr, blue, 20],
      ['chiSquare', chi.dr, amber, 42],
    ]) {
      const x = coordinate(value)
      body.push(
        dot(x, top + dy, color, ['R', name, key, difference(value)].join(' · ')),
        ...peakLabel({ value, x }, top + dy, color),
      )
    }
    top += 58
  }
  return svg(
    lang,
    lang ? 'Agreement with R' : '与 R 的数值一致性',
    lang
      ? 'Absolute differences by statistic. For CFA, blue shows the largest standardized loading difference and orange shows the chi-square difference.'
      : '各项统计量与 R 的绝对差。CFA 的蓝点表示标准化载荷中相差最多的一题，橙点表示 χ² 的差值。',
    top + 3,
    body,
  )
}
