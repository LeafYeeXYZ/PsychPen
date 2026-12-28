import type { DataRow, Variable } from '../../types'
import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { tx } from '../locale'
import { getLanguage } from '../locale'
import { bookMarkdown, initialSettings, type BookSettings, type Section } from './book'
import { sectionData, type Content, type DocumentInput } from './content'

export async function generateBook(
  content: Section[],
  settings: BookSettings,
  kind: 'docx' | 'md',
  signal: AbortSignal,
  show: (s: string) => void,
  current?: { revision: number; dataRows: DataRow[]; dataCols: Variable[] },
) {
  signal.throwIfAborted()
  if (!content.length) throw new Error(tx('请先勾选报告内容', 'Select content for the report.'))
  const sections: Content[] = []
  const transfers: ArrayBuffer[] = []
  const images = new Map<string, string>()
  let budget = 32 * 1024 * 1024
  for (const [index, s] of content.entries()) {
    let png: Uint8Array | undefined
    if (s.item.kind === 'chart' || s.item.kind === 'plot') {
      show(tx('正在绘制插图 {0} / {1}', 'Drawing figure {0} of {1}', index + 1, content.length))
      const { printChart } = await import('./capture')
      signal.throwIfAborted()
      let url: string
      if (s.item.kind === 'plot') {
        if (!current || current.revision !== s.item.revision)
          throw new Error(
            tx('绘图数据已变更，请重新添加插图。', 'The data changed. Add the figure again.'),
          )
        const { generateFigure } = await import('../plots/generate')
        const figure = await generateFigure(
          { spec: s.item.spec, rows: current.dataRows, cols: current.dataCols },
          signal,
        )
        url = await printChart(figure, signal)
      } else url = await printChart(s.item.chart, signal)
      budget -= url.length
      if (!url.startsWith('data:image/png;base64,'))
        throw new Error(tx('插图渲染失败，请重试', 'Could not render the figure. Try again.'))
      if (budget < 0)
        throw new Error(tx('插图总量过大，请分批导出', 'Too many figures. Export in batches.'))
      if (kind === 'md') images.set(s.item.key, url)
      else {
        const binary = atob(url.slice(url.indexOf(',') + 1))
        const data = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
        transfers.push(data.buffer)
        png = data
      }
      await new Promise((resolve) => setTimeout(resolve, 0))
      signal.throwIfAborted()
    }
    if (kind === 'docx') sections.push(sectionData(s, png))
  }
  if (kind === 'md')
    return new Blob([bookMarkdown(content, settings, images)], {
      type: 'text/markdown;charset=utf-8',
    })
  show(tx('正在生成 Word 文件', 'Creating Word document'))
  const input: DocumentInput = {
    title: settings.title.trim() || initialSettings.title,
    note: settings.note,
    style: { digits: settings.digits, stars: settings.stars },
    sections,
  }
  return runWorker<Blob>(
    () =>
      new Worker(new URL('./word.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
    transfers,
  )
}
export function saveBook(file: Blob, title: string, ext: 'docx' | 'md') {
  const name =
    Array.from(title.replace(/[\p{Cc}/\\?%*:|"<>]/gu, ' ').trim())
      .slice(0, 65)
      .join('') || initialSettings.title
  downloadFile(file, 'PsychPen - ' + name + '.' + ext)
}
