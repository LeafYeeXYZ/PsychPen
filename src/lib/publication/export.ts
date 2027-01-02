import type { AnalysisOutput } from '../calculates/analysisResult'
import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { tx, getLanguage } from '../locale'
import type { Entry, SavedCalculation } from '../records/report'
import { bookMarkdown, reportTitle, sections, type Section } from './book'
import { sectionData, type Content } from './content'

export async function generateBook(
  content: Section[],
  kind: 'docx' | 'md',
  signal: AbortSignal,
  show?: (s: string) => void,
) {
  signal.throwIfAborted()
  if (!content.length)
    throw new Error(tx('请先加入统计结果或图表', 'Add a result or figure first.'))
  const wordSections: Content[] = []
  const transfers: ArrayBuffer[] = []
  const images = new Map<string, string>()
  let budget = 32 * 1024 * 1024
  const count = content.filter((s) => s.kind !== 'markdown').length
  let index = 0
  for (const s of content) {
    let png: Uint8Array | undefined
    if (s.kind !== 'markdown') {
      show?.(tx('正在绘制插图 {0} / {1}', 'Drawing figure {0} of {1}', ++index, count))
      const { printChart, markdownImage } = await import('./capture')
      signal.throwIfAborted()
      const image = await printChart(s.kind === 'plot' ? s.figure : s.chart, signal)
      signal.throwIfAborted()
      if (image.type !== 'image/png' || !image.size)
        throw new Error(tx('插图渲染失败，请重试', 'Could not render the figure. Try again.'))
      // Keep the same data URL budget for both formats without encoding Word images.
      budget -= 'data:image/png;base64,'.length + 4 * Math.ceil(image.size / 3)
      if (budget < 0)
        throw new Error(tx('插图总量过大，请分批导出', 'Too many figures. Export in batches.'))
      if (kind === 'md') images.set(s.key, await markdownImage(image, signal))
      else {
        const buffer = await image.arrayBuffer()
        transfers.push(buffer)
        png = new Uint8Array(buffer)
      }
      await new Promise((resolve) => setTimeout(resolve, 0))
      signal.throwIfAborted()
    }
    if (kind === 'docx') wordSections.push(sectionData(s, png))
  }
  if (kind === 'md')
    return new Blob([bookMarkdown(content, images)], {
      type: 'text/markdown;charset=utf-8',
    })
  show?.(tx('正在生成 Word 文件', 'Creating Word document'))
  return runWorker<Blob>(
    () =>
      new Worker(new URL('./word.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    wordSections,
    signal,
    transfers,
  )
}
export function saveBook(file: Blob, ext: 'docx' | 'md', title = reportTitle()) {
  downloadFile(file, 'PsychPen - ' + title + '.' + ext)
}

export async function downloadReport(
  title: string,
  current: AnalysisOutput & { entry?: Entry; calculation?: SavedCalculation },
  format: 'md' | 'docx',
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { report, tables, chart } = current
  if (format === 'md')
    return saveBook(new Blob([report], { type: 'text/markdown;charset=utf-8' }), format, title)
  const item = current.entry ??
    current.calculation ?? {
      id: 'current',
      study: null,
      title,
      report,
      tables,
      chart,
    }
  const file = await generateBook(sections([item]), format, signal)
  signal.throwIfAborted()
  saveBook(file, format, title)
}
