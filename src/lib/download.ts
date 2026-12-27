export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  try {
    a.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export function downloadReport(method: string, report: string) {
  downloadFile(
    new Blob([report], { type: 'text/markdown;charset=utf-8' }),
    'PsychPen - ' + method + '.md',
  )
}
