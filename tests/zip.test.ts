import { crc32, inflateRawSync } from 'node:zlib'

import { expect, it } from 'vite-plus/test'

import { createZip, openZip, ZipSizeError } from '../src/lib/zip'

it('ZIP 以标准 DEFLATE 和 CRC32 保存 UTF-8 文本，二进制内容原样存储', async () => {
  const name = '表格/内容.xml'
  const text = '姓名\t分数\r\n小明\t98\r\n'.repeat(1024)
  const image = Uint8Array.of(137, 80, 78, 71)
  const zip = await createZip({ [name]: text, 'media/a.png': image, empty: '' })
  const view = new DataView(zip.buffer)
  const start = 30 + view.getUint16(26, true)
  const end = start + view.getUint32(18, true)
  expect(view.getUint16(6, true)).toBe(0x800)
  expect(view.getUint16(8, true)).toBe(8)
  expect(view.getUint32(14, true)).toBe(crc32(Buffer.from(text)))
  expect(inflateRawSync(zip.subarray(start, end)).toString()).toBe(text)
  expect(view.getUint16(end + 8, true)).toBe(0)
  const archive = openZip(zip.buffer)
  expect(await archive.read('media/a.png')).toEqual(image)
  expect(await archive.read('empty')).toHaveLength(0)
  expect(new TextDecoder().decode(await archive.read(name))).toBe(text)
})

it('ZIP 仅读取指定条目，拒绝校验失败、大小超限和已取消的读取', async () => {
  const zip = await createZip({ a: Uint8Array.of(1, 2), b: 'score'.repeat(2000) })
  zip[31] ^= 1
  const archive = openZip(zip.buffer)
  await expect(archive.read('a')).rejects.toThrow('ZIP')
  await expect(archive.read('b', 100)).rejects.toThrow(ZipSizeError)
  await expect(archive.read('b', 10000, AbortSignal.abort())).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(await archive.read('b', 10000)).toHaveLength(10000)
})

it('ZIP 拒绝重复名称、越界偏移和与实际解压长度不一致的目录', async () => {
  const zip = await createZip({ a: 'abc'.repeat(1000), b: 'def' })
  const view = new DataView(zip.buffer)
  const central = view.getUint32(zip.length - 6, true)
  view.setUint32(central + 24, 1, true)
  await expect(openZip(zip.buffer).read('a')).rejects.toThrow('ZIP')
  view.setUint32(central + 42, zip.length, true)
  await expect(openZip(zip.buffer).read('a')).rejects.toThrow('ZIP')
  zip[central + 46] = 'b'.charCodeAt(0)
  expect(() => openZip(zip.buffer)).toThrow('ZIP')
  expect(() => openZip(zip.slice(0, -1).buffer)).toThrow('ZIP')
})
