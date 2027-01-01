import { readFile } from 'node:fs/promises'

import { readCsv } from 'psychpen/sheet'

export async function dataset(name: string) {
  const file = await readFile('packages/psychpen/benchmarks/datasets/' + name + '.csv')
  const { rows, cols } = await readCsv(file)
  return { data: rows, cols }
}
