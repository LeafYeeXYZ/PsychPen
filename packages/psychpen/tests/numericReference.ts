import { execFileSync } from 'node:child_process'

export function reference(file: string) {
  return execFileSync('Rscript', ['--vanilla', 'tests/' + file + '.R'], {
    cwd: new URL('../', import.meta.url),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 ** 2,
  })
}

export function comparisons() {
  const maxima = new Map<string, { count: number; error: number; where: string }>()
  let failures = 0
  function check(
    label: string,
    actual: number[],
    expected: (number | null)[],
    tolerance: number,
    context: string,
  ) {
    if (actual.length !== expected.length)
      throw Error([context, label, actual.length, expected.length].join(' '))
    const row = maxima.get(label) ?? { count: 0, error: 0, where: '' }
    expected.forEach((v, j) => {
      if (v === null && !Number.isFinite(actual[j])) return
      const error = v === null ? Infinity : Math.abs(actual[j] - v) / Math.max(1, Math.abs(v))
      row.count++
      if (!(error <= row.error)) {
        row.error = error
        row.where = [context, j, actual[j], v].join(' ')
      }
      if (!(error <= tolerance)) failures++
    })
    maxima.set(label, row)
  }
  function report() {
    console.table(Object.fromEntries(maxima))
    if (failures) throw Error(failures + ' 项超出误差范围')
  }
  return { check, report }
}
