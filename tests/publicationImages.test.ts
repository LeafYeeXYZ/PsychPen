import { expect, it, vi } from 'vite-plus/test'

import { runWorker } from '../src/lib/calculates/task'
import type { Section } from '../src/lib/publication/book'
import { markdownImage, printChart } from '../src/lib/publication/capture'
import { generateBook } from '../src/lib/publication/export'

vi.mock('../src/lib/publication/capture', () => ({ printChart: vi.fn(), markdownImage: vi.fn() }))
vi.mock('../src/lib/calculates/task', () => ({ runWorker: vi.fn() }))

const chart: Section = {
  kind: 'chart',
  chart: { title: '回归', coefficients: [] },
  key: 'chart',
  sourceId: 'report',
  caption: '图 1',
  notes: [],
}

it('Word 直接传输原始 PNG 缓冲区，无需转换为 Markdown 图片', async () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const image = new Blob([png], { type: 'image/png' })
  vi.spyOn(image, 'arrayBuffer').mockResolvedValue(png.buffer)
  vi.mocked(printChart).mockResolvedValueOnce(image)
  await generateBook([chart], 'docx', new AbortController().signal, vi.fn())
  expect(markdownImage).not.toHaveBeenCalled()
  const [, sections, , transfer] = vi.mocked(runWorker).mock.calls[0]
  expect(transfer?.[0]).toBe(png.buffer)
  expect(sections).toMatchObject([{ kind: 'chart', png }])
})

it.each(['md', 'docx'] as const)('%s 在读取超出图片总量限制的 PNG 前停止', async (kind) => {
  const image = new Blob(['PNG'], { type: 'image/png' })
  vi.spyOn(image, 'size', 'get').mockReturnValue(24 * 1024 * 1024)
  const read = vi.spyOn(image, 'arrayBuffer')
  vi.mocked(printChart).mockResolvedValueOnce(image)
  await expect(generateBook([chart], kind, new AbortController().signal, vi.fn())).rejects.toThrow(
    '插图总量过大',
  )
  expect(read).not.toHaveBeenCalled()
  expect(markdownImage).not.toHaveBeenCalled()
})
