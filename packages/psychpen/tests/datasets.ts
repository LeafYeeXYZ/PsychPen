import { readFileSync } from 'node:fs'

// The pinned CSVs use unquoted fields. Drop missing values only in the requested columns.
export function rows(dataset: string, names: string[]) {
  const file = new URL('../benchmarks/datasets/' + dataset + '.csv', import.meta.url)
  const [header, ...lines] = readFileSync(file, 'utf8').trim().split(/\r?\n/)
  const fields = header.split(',')
  const indices = names.map((name) => {
    const i = fields.indexOf(name)
    if (i < 0) throw new Error(dataset + ': ' + name)
    return i
  })
  return lines
    .map((line) => {
      const row = line.split(',')
      return indices.map((i) => row[i])
    })
    .filter((row) => row.every((value) => value !== ''))
}

export function numericRows(dataset: string, names: string[]) {
  return rows(dataset, names).map((row) => row.map(Number))
}
