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
  { show, singleReport }: { show?: (s: string) => void; singleReport?: string } = {},
) {
  signal.throwIfAborted()
  if (!content.length)
    throw new Error(tx('请先加入统计结果或图表', 'Add a result or figure first.'))
  const wordSections: Content[] = []
  const transfers: ArrayBuffer[] = []
  const images = new Map<string, string>()
  const files: Record<string, Uint8Array> = {}
  let budget = 24 * 1024 * 1024
  const count = content.filter((s) => s.kind !== 'markdown').length
  let index = 0
  for (const s of content) {
    let png: Uint8Array | undefined
    if (s.kind !== 'markdown') {
      index++
      show?.(tx('正在绘制插图 {0} / {1}', 'Drawing figure {0} of {1}', index, count))
      const { printChart } = await import('./capture')
      signal.throwIfAborted()
      const image = await printChart(s.kind === 'plot' ? s.figure : s.chart, signal)
      signal.throwIfAborted()
      if (image.type !== 'image/png' || !image.size)
        throw new Error(tx('插图渲染失败，请重试', 'Could not render the figure. Try again.'))
      budget -= image.size
      if (budget <= 0)
        throw new Error(tx('插图总量过大，请分批导出', 'Too many figures. Export in batches.'))
      const buffer = await image.arrayBuffer()
      png = new Uint8Array(buffer)
      if (kind === 'md') {
        const path = 'images/figure-' + index + '.png'
        images.set(s.key, path)
        files[path] = png
      } else transfers.push(buffer)
      await new Promise((resolve) => setTimeout(resolve, 0))
      signal.throwIfAborted()
    }
    if (kind === 'docx') wordSections.push(sectionData(s, png))
  }
  if (kind === 'md') {
    const markdown = bookMarkdown(content, images, singleReport)
    if (!images.size) return new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
    show?.(tx('正在打包报告和图片', 'Packaging report and figures'))
    const { createZip } = await import('psychpen/zip')
    signal.throwIfAborted()
    const zip = await createZip({ 'report.md': markdown, ...files })
    signal.throwIfAborted()
    return new Blob([zip], { type: 'application/zip' })
  }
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
export function saveBook(file: Blob, format: 'docx' | 'md', title = reportTitle()) {
  const ext = file.type === 'application/zip' ? 'zip' : format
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
  const item = current.entry ??
    current.calculation ?? {
      id: 'current',
      study: null,
      title,
      report,
      tables,
      chart,
    }
  const file = await generateBook(sections([item]), format, signal, { singleReport: report })
  signal.throwIfAborted()
  saveBook(file, format, title)
}
