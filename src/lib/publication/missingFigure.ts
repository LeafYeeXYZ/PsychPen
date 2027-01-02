import type { ReportChart } from '../calculates/analysisResult'
import { Paper, ink, lengthOf, numberLabel } from '../plots/paper'

export function missingFigure(
  { title, x, y, categories = [], series }: ReportChart,
  { counts, rates, observed, missing, note }: NonNullable<ReportChart['missingMap']>,
) {
  const left = Math.min(224, Math.max(128, ...categories.map((s) => lengthOf(s, 20) + 38)))
  const paper = new Paper(title, {
    width: Math.max(116, Math.ceil((left + 174 + series.length * 42) / 6)),
  })
  const light = '#ededed'
  paper.legend([
    { label: observed, index: 0, kind: 'bar', color: light },
    { label: missing, index: 1, kind: 'bar', color: ink },
  ])
  const width = (paper.width - left - 174) / series.length
  const height = 32
  const top = paper.top + 56
  const right = paper.width - 98
  paper.text(left - 12, top - 38, x, 18, 'end')
  paper.text(left - 12, top - 10, 'n', 18, 'end')
  paper.text(right, top - 10, y, 18)
  const patterns = series.map(({ name }, j) => {
    const cx = left + width * (j + 0.5)
    paper.text(cx, top - 38, name, 18)
    paper.text(
      cx,
      top - 10,
      String(counts[j]),
      Math.min(17, (width - 2) / (0.6 * String(counts[j]).length)),
    )
    return name + ' (n = ' + counts[j] + ')'
  })
  paper.table = [['', ...patterns, y]]
  categories.forEach((label, i) => {
    const cy = top + i * height
    const sy = cy + height / 2 + 6
    let text = ''
    for (const ch of label) {
      if (lengthOf(text + ch, 20) > left - 38) {
        text += '…'
        break
      }
      text += ch
    }
    paper.text(left - 12, sy, text, 20, 'end')
    const status = series.map(({ data }, j) => {
      const absent = data[i] === 1
      paper.rect(left + j * width, cy, width, height, absent ? ink : light, 2, 'white')
      return absent ? missing : observed
    })
    const percent = numberLabel(100 * rates[i], 2)
    paper.text(right, sy, percent, 20)
    paper.table.push([label, ...status, percent])
  })
  if (note) paper.notes.push(note)
  return paper.finish(top + categories.length * height)
}
