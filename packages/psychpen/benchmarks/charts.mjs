import { readFileSync } from 'node:fs'

import { labels } from './methods.mjs'
import { number, ratio } from './results.mjs'

const fonts = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8')
const blue = '#1e40af'
const ink = '#172554',
  muted = '#475569',
  grid = '#e2e8f0'
const colors = [blue, '#64748b', '#b6c2d1', '#dc2626']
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

// Keep the same research examples across languages and benchmark runs.
const examples = [
  'EFA',
  'HLM',
  'Conditional',
  'SpearmanLarge',
  'SEM',
  'MixedANOVA',
  'WLSMVBig5',
  'LPABig5',
]

export function bars(rows, lang) {
  const cases = examples.map((id) => ({ id, ...rows.get(id) }))
  const body = []
  const engines = ['PsychPen', 'R', 'webR', 'PsychPen (GPU)']
  for (const [i, label] of engines.entries()) {
    const left = [22, 160, 232, 344][i]
    body.push(
      rect(left, 19, 18, 11, colors[i]),
      text(left + 26, 30, label, 'start', i === 3 ? colors[i] : ink, 600),
    )
  }
  const start = 238,
    span = lang ? 571 : 559,
    step = 78
  for (const [i, { id, n, sample, time }] of cases.entries()) {
    const top = 49 + i * step
    const name = labels.get(id.replace(/Big5$/, ''))[lang]
    const values = [time.psychpen, time.R, time.gpu ?? time.webR]
    const longest = Math.max(...values)
    body.push(
      '<g><title>' + xml(name + ' · ' + sample) + '</title>',
      line(22, top, 938, top),
      text(22, top + 33, name, 'start', ink, 600, 17),
      text(22, top + 56, sample + ' · N = ' + number(n), 'start', muted, 450, 15),
    )
    for (const [index, value] of values.entries()) {
      const j = time.gpu && index === 2 ? 3 : index
      const width = (span * value) / longest
      const label = ratio(value) + 'ms (' + ratio(value / time.psychpen) + 'x)'
      const y = top + 18 + index * 21
      body.push(
        `<g><title>${engines[j]} · ${label}</title>`,
        rect(start, y - 6, width, 12, colors[j]),
        text(
          start + width + 9,
          y + 5.5,
          label,
          'start',
          j === 3 ? colors[j] : j ? muted : blue,
          j ? 400 : 700,
          16,
        ),
        '</g>',
      )
    }
    body.push('</g>')
  }
  return svg(
    lang,
    lang ? 'Warm time per call' : '预热后的单次耗时',
    lang
      ? 'Median milliseconds per call for PsychPen and R, with webR in the first six rows and PsychPen (GPU) in the two BIG5 rows. Each ratio is relative to PsychPen on the CPU in the same row. Bars start at zero.'
      : '八组均比较 PsychPen 和 R 的耗时中位数。第三根柱在前六组表示 webR，在后两组 BIG5 中表示 PsychPen (GPU)。柱长从零开始，括号内为相对同组 PsychPen CPU 耗时的倍数。',
    51 + cases.length * step,
    body,
  )
}
