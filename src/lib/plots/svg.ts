import { tx } from '../locale'
import { lengthOf, type Figure } from './paper'

const ns = 'http://www.w3.org/2000/svg'
function element<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
) {
  const node = document.createElementNS(ns, name)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  return node
}
const sources = new WeakMap<SVGSVGElement, Figure>()
export function sourceFigure(svg: SVGSVGElement) {
  const figure = sources.get(svg)
  if (!figure) throw new Error(tx('请重新生成图表。', 'Regenerate the figure.'))
  return figure
}
export function labelParts(label: string, size: number) {
  return label
    .split(/([₀-₉]+)/u)
    .filter(Boolean)
    .map((text) => {
      const sub = /^[₀-₉]/u.test(text)
      return {
        text: sub ? Array.from(text, (ch) => String(ch.charCodeAt(0) - 0x2080)).join('') : text,
        size: sub ? size * 0.74 : size,
        offset: sub ? size * 0.21 : 0,
      }
    })
}
export const fontFamily = '"Maple Mono", "Chill Round Gothic", sans-serif'
export function figureSVG(figure: Figure) {
  const { width, height, mm, marks, title, description } = figure
  const svg = element('svg', {
    width: mm + 'mm',
    height: height / 6 + 'mm',
    viewBox: '0 0 ' + width + ' ' + height,
    role: 'img',
    'aria-label': title + (description ? ' · ' + description : ''),
    'font-family': fontFamily,
    'font-weight': 400,
    'xml:space': 'preserve',
    'pointer-events': 'none',
    'data-width': mm,
  })
  const desc = element('desc')
  desc.textContent = description
  svg.append(desc, element('rect', { width, height, fill: 'white' }))
  for (const m of marks) {
    if (m.kind === 'path') {
      const path = element('path', {
        d: m.d,
        fill: m.fill,
        stroke: m.stroke,
        'stroke-width': m.width,
        'stroke-linejoin': 'round',
      })
      if (m.opacity !== 1) path.setAttribute('opacity', String(m.opacity))
      if (m.dash) path.setAttribute('stroke-dasharray', m.dash)
      svg.append(path)
    } else {
      const node = element('text', {
        x: m.x,
        y: m.y,
        fill: m.fill,
        'text-anchor': m.anchor,
        'font-size': m.size,
      })
      if (m.angle) node.setAttribute('transform', 'rotate(' + m.angle + ' ' + m.x + ' ' + m.y + ')')
      for (const part of labelParts(m.label, m.size)) {
        if (part.offset) {
          const sub = element('tspan', { 'font-size': part.size, 'baseline-shift': -part.offset })
          sub.textContent = part.text
          node.append(sub)
        } else node.append(part.text)
      }
      svg.append(node)
    }
  }
  sources.set(svg, figure)
  return svg
}

type Face = { family: string; file: string; ranges: string }
let index: Map<number, Face> | undefined
// The landing page includes Maple Mono. Opening the workspace adds the CJK
// subsets. Use the same local CSS rules for rendering and SVG embedding.
function* fontRules() {
  for (const sheet of document.styleSheets) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule && ['400', 'normal'].includes(rule.style.fontWeight))
        yield rule
    }
  }
}
function fontIndex() {
  if (index) return index
  const glyphs = new Map<number, Face>()
  for (const rule of fontRules()) {
    const family = rule.style.fontFamily.replace(/['"]/g, '')
    const file = rule.style.getPropertyValue('src').match(/\/fonts\/[\w-]+\.woff2/)?.[0]
    if (!file || (family !== 'Maple Mono' && family !== 'Chill Round Gothic')) continue
    const ranges = rule.style.getPropertyValue('unicode-range')
    const face = { family, file, ranges }
    for (const [, start, end] of ranges.matchAll(/U\+([\da-f]+)(?:-([\da-f]+))?/gi)) {
      for (let cp = parseInt(start, 16); cp <= parseInt(end ?? start, 16); cp++) {
        if (!glyphs.has(cp) || family === 'Maple Mono') glyphs.set(cp, face)
      }
    }
  }
  if (!glyphs.has(65) || !glyphs.has(0x4e00))
    throw new Error(tx('未能读取绘图字体。', 'Could not read the plot fonts.'))
  index = glyphs
  return glyphs
}

function fontsFor(text: string) {
  const glyphs = fontIndex()
  const faces = new Set<Face>()
  const missing = new Set<string>()
  for (const ch of text) {
    const face = glyphs.get(ch.codePointAt(0) ?? 0)
    if (face) faces.add(face)
    else if (ch.trim() && !/\p{Cf}/u.test(ch)) missing.add(ch)
  }
  return { faces, missing: [...missing].join('') }
}
function figureText(figure: Figure) {
  const unique = new Set<string>()
  for (const mark of figure.marks) {
    if (mark.kind !== 'text') continue
    for (const part of labelParts(mark.label, mark.size)) for (const ch of part.text) unique.add(ch)
  }
  return [...unique].join('')
}
// The worker reserves space before fonts are available. Lock final text widths
// to the actual loaded typefaces, including subscripts, for both output formats.
const fitted = new WeakMap<Figure, Promise<{ missing: string; widths: number[] }>>()
export function labelWidth(ctx: CanvasRenderingContext2D, label: string, size: number) {
  const parts = labelParts(label, size).map((part) => {
    const font = '400 ' + part.size + 'px ' + fontFamily
    ctx.font = font
    return { ...part, font, width: ctx.measureText(part.text).width }
  })
  const measured = parts.reduce((sum, part) => sum + part.width, 0)
  const width = Math.min(lengthOf(label, size), measured)
  return { parts, measured, width }
}
async function measure(figure: Figure, text: string) {
  const { missing } = fontsFor(text)
  await document.fonts.load('400 20px ' + fontFamily, text)
  const canvas = document.createElement('canvas')
  canvas.height = canvas.width = 1
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(tx('无法测量图中文字。', 'Could not measure figure labels.'))
    const widths = figure.marks
      .filter((m) => m.kind === 'text')
      .map((m) => labelWidth(ctx, m.label, m.size).width)
    return { missing, widths }
  } finally {
    canvas.width = canvas.height = 0
  }
}
export function prepareFonts(figure: Figure) {
  let pending = fitted.get(figure)
  if (!pending) {
    pending = measure(figure, figureText(figure))
    fitted.set(figure, pending)
    pending.catch(() => fitted.delete(figure))
  }
  return pending
}
export async function readyFonts(svg: SVGSVGElement) {
  const { missing, widths } = await prepareFonts(sourceFigure(svg))
  svg.querySelectorAll('text').forEach((node, i) => {
    if (widths[i] > 0) {
      node.setAttribute('textLength', String(widths[i]))
      node.setAttribute('lengthAdjust', 'spacingAndGlyphs')
    }
  })
  return missing
}
function inlineFont(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Invalid data URL'))
    })
    reader.addEventListener('error', () => reject(reader.error))
    reader.readAsDataURL(blob)
  })
}

/** Only locally hosted faces used by visible labels are included. No remote font URLs. */
export async function embeddedSVG(source: SVGSVGElement, signal?: AbortSignal) {
  signal?.throwIfAborted()
  await readyFonts(source)
  signal?.throwIfAborted()
  const svg = source.cloneNode(true)
  if (!(svg instanceof SVGSVGElement)) throw new Error('Invalid SVG')
  const { faces } = fontsFor(figureText(sourceFigure(source)))

  const css: string[] = []
  const queue = [...faces]
  async function embed() {
    for (let face = queue.shift(); face; face = queue.shift()) {
      signal?.throwIfAborted()
      const response = await fetch(face.file, { signal })
      if (!response.ok)
        throw new Error(tx('字体加载失败，请重试。', 'Could not load a font. Please try again.'))
      const url = await inlineFont(new Blob([await response.arrayBuffer()], { type: 'font/woff2' }))
      css.push(
        '@font-face{font-family:"' +
          face.family +
          '";font-weight:400;font-display:swap;src:url("' +
          url +
          '") format("woff2");unicode-range:' +
          face.ranges +
          '}',
      )
    }
  }
  await Promise.all(Array.from({ length: Math.min(queue.length, 4) }, embed))
  signal?.throwIfAborted()
  const style = element('style')
  style.textContent = css.toSorted().join('\n')
  svg.prepend(style)
  svg.removeAttribute('data-width')
  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: 'image/svg+xml;charset=utf-8',
  })
}
