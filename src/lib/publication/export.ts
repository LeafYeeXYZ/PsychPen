import { runWorker } from '../calculates/task'
import { downloadFile } from '../download'
import { getLanguage } from '../locale'
import { bookMarkdown, initialSettings, type BookSettings, type Section } from './book'
import { sectionData, type Content, type DocumentInput } from './content'

export async function generateBook(
  content: Section[],
  settings: BookSettings,
  kind: 'docx' | 'md',
  signal: AbortSignal,
  show: (s: string) => void,
) {
  signal.throwIfAborted()
  if (!content.length) throw new Error('请先勾选报告内容')
  const sections: Content[] = []
  const transfers: ArrayBuffer[] = []
  const images = new Map<string, string>()
  let budget = 32 * 1024 * 1024
  for (const [index, s] of content.entries()) {
    let png: Uint8Array | undefined
    if (s.item.kind === 'chart') {
      show('正在绘制插图 ' + (index + 1) + ' / ' + content.length)
      const { printChart } = await import('./capture')
      signal.throwIfAborted()
      const url = printChart(s.item.chart)
      budget -= url.length
      if (!url.startsWith('data:image/png;base64,')) throw new Error('插图渲染失败，请重试')
      if (budget < 0) throw new Error('插图总量过大，请分批导出')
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
  show('正在生成 Word 文件')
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
