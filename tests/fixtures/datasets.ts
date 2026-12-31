import { readFile } from 'node:fs/promises'

import { prepareRows } from '../../src/lib/calculates/pipeline'
import { ImportTypes, parseSheet } from '../../src/lib/sheet'

export async function dataset(name: string) {
  const file = await readFile('packages/psychpen/benchmarks/datasets/' + name + '.csv')
  const sheet = await parseSheet(Uint8Array.from(file).buffer, ImportTypes.CSV)
  return prepareRows(sheet.rows)
}
