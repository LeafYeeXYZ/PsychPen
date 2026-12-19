import { ImportTypes } from './formats'

export async function loadRows(file?: File, signal?: AbortSignal) {
  if (!file) {
    const response = await fetch('/demo.csv', { signal })
    if (!response.ok) throw new Error('示例数据加载失败')
    file = new File([await response.blob()], 'demo.csv')
  }
  const ext = file.name.split('.').pop()?.toLowerCase()
  const type = Object.values(ImportTypes).find((name) => name === ext)
  if (!type) throw new Error('不支持该文件格式，请选择下方列出的格式')
  const [{ importSheet }, buffer] = await Promise.all([import('./index'), file.arrayBuffer()])
  signal?.throwIfAborted()
  const rows = await importSheet(buffer, type)
  return { rows, large: file.size > 1024 * 1024 }
}
