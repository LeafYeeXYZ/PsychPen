type Cell = string | number | undefined

function field(value: Cell) {
  if (typeof value !== 'string') return value ?? ''
  const text = /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(value) ? "'" + value : value
  return /[",;\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

/**
 * Encode diagnostic rows in batches to keep large detail downloads out of the saved report.
 *
 * 分批生成逐行核查明细，避免把大型下载文件写入已保存的报告。
 */
export function detailCsv(headers: string[], rows: Iterable<Cell[]>) {
  const chunks: BlobPart[] = ['\ufeff', headers.map(field).join(','), '\r\n']
  const lines: string[] = []
  for (const row of rows) {
    lines.push(row.map(field).join(','))
    if (lines.length === 4096) {
      chunks.push(new Blob([lines.join('\r\n'), '\r\n']))
      lines.length = 0
    }
  }
  if (lines.length) chunks.push(lines.join('\r\n'), '\r\n')
  return new Blob(chunks, { type: 'text/csv;charset=utf-8' })
}
