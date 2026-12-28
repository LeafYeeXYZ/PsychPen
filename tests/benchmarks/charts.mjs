import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { labels } from './methods.mjs'
import { agreement, difference, gapExponent, number, ratio, superscript } from './results.mjs'

const fonts = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8')
const agreementFonts = readFileSync(new URL('./agreement-fonts.css', import.meta.url), 'utf8')
const blue = '#1e40af'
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
function rect(x, y, width, height, color) {
  return `<rect x="${x}" y="${y}" width="${px(width)}" height="${height}" rx="2" fill="${color}"/>`
}
function svg(lang, title, desc, height, body, extraFonts = '') {
  const family = lang
    ? "system-ui, -apple-system, 'Segoe UI', sans-serif"
    : 'Bench, system-ui, sans-serif'
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}" role="img" aria-labelledby="title desc">`,
    '<title id="title">' + xml(title) + '</title><desc id="desc">' + xml(desc) + '</desc>',
    `<rect width="960" height="${height}" rx="12" fill="white"/>`,
    ...(lang ? [] : ['<style>' + fonts + extraFonts + '</style>']),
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

const statistics = new Map([
  ['interceptVar', ['随机截距方差', 'Random intercept variance']],
  ['covariance', ['截距与斜率协方差', 'Intercept–slope covariance']],
  ['residualVar', ['残差方差', 'Residual variance']],
  ['slopeVar', ['随机斜率方差', 'Random slope variance']],
  ['interceptSE', ['截距标准误', 'Intercept SE']],
  ['daysSE', ['天数系数标准误', 'Days coefficient SE']],
  ['chiSquare', ['校正 χ²', 'Scaled χ²']],
  ['intercept2', ['精神分裂症组截距', 'Schizophrenia intercept']],
  ['intercept3', ['分裂情感性障碍组截距', 'Schizoaffective intercept']],
])

function statistic(field, lang) {
  if (/^cut\d+$/.test(field)) return (lang ? 'Threshold ' : '阈值 ') + field.slice(3)
  if (/^N\d+$/.test(field)) return field + (lang ? ' coefficient' : ' 回归系数')
  assert(statistics.has(field), 'Missing statistic label for ' + field)
  return statistics.get(field)[lang]
}

const remlFields = new Set([
  'interceptVar',
  'covariance',
  'residualVar',
  'slopeVar',
  'interceptSE',
  'daysSE',
])
const ordinalFields = new Set(['N1', 'cut1', 'cut2', 'cut3', 'cut4', 'cut5'])

function referenceMark(id, sample, field) {
  if (id === 'LMM' && sample === 'sleepstudy' && remlFields.has(field)) return '*'
  if (id === 'Ordinal' && sample === 'bfi' && ordinalFields.has(field)) return '**'
  return ''
}

export function agreementBars(rows, lang) {
  const { ranked } = agreement(rows)
  const cutoff = '10' + superscript(gapExponent)
  const title = lang
    ? 'Absolute differences above ' + cutoff
    : '与 R 的绝对差超过 ' + cutoff + ' 的结果'
  const top = 49,
    step = 54
  const psychpenX = 318,
    rX = 454
  const x0 = 558,
    x1 = lang ? 840 : 858
  const upper = Math.max(-2, Math.log10(ranked[0]?.dr ?? 0))
  const width = (value) => ((Math.log10(value) - gapExponent) * (x1 - x0)) / (upper - gapExponent)
  const body = [
    '<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="8" height="8">',
    `<rect width="8" height="8" fill="${colors[2]}"/>`,
    `<path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" stroke="${colors[1]}" stroke-width="1.5" stroke-opacity=".8"/>`,
    '</pattern></defs>',
    text(22, 30, lang ? 'Statistic' : '统计量', 'start', ink, 600),
    text(psychpenX, 30, 'PsychPen', 'middle', ink, 600),
    text(rX, 30, 'R', 'middle', ink, 600),
    text(938, 30, lang ? 'Abs. gap' : '绝对差', 'end', ink, 600),
  ]
  for (let i = gapExponent; i <= upper; i++) {
    const x = px(x0 + width(10 ** i))
    body.push(
      text(x, 30, '10' + superscript(i), 'middle', muted, 500, 15),
      line(x, top - 8, x, top),
    )
  }
  for (const [i, { id, sample, field, psychpen, r, dr }] of ranked.entries()) {
    const mark = referenceMark(id, sample, field)
    const name = statistic(field, lang) + mark
    const method =
      { FIML: 'CFA · MLR + FIML', CFA: 'CFA · MLR', WLSMV: 'CFA · WLSMV' }[id] ??
      labels.get(id)[lang]
    const detail = method + ' · ' + sample
    const y = top + i * step + step / 2
    const length = width(dr)
    const label = [detail, name, 'PsychPen ' + psychpen, 'R ' + r, 'Δ ' + dr].join(' · ')
    body.push(
      '<g><title>' + xml(label) + '</title>',
      line(22, y - step / 2, 938, y - step / 2),
      text(22, y - 2, name, 'start', ink, 600, 17),
      text(22, y + 18, detail, 'start', muted, 450, 15),
      text(psychpenX, y + 6, psychpen.toFixed(7), 'middle', ink, 500, 17),
      text(rX, y + 6, r.toFixed(7), 'middle', ink, 500, 17),
      rect(x0, y - 6, length, 12, mark ? 'url(#hatch)' : blue),
      text(x0 + length + 9, y + 5.5, difference(dr), 'start', mark ? muted : blue, 700, 16),
      '</g>',
    )
  }
  return svg(
    lang,
    title,
    lang
      ? 'Absolute differences from R’s default estimates on a logarithmic scale, largest first. Hatched bars mark estimates where PsychPen was closer to the closed-form REML solution (*) or a high-precision numerical solution (**).'
      : '与 R 默认结果的绝对差按降序排列，横轴为对数刻度。浅灰斜纹表示 PsychPen 更接近 REML 解析解（*）或高精度数值解（**）。',
    top + step * ranked.length + 2,
    body,
    agreementFonts,
  )
}
