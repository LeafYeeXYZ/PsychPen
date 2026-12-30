import { readFileSync } from 'node:fs'

import { expect, it } from 'vite-plus/test'

const read = (file: string | URL) => readFileSync(file, 'utf8')
const installed = (file: string) => read(new URL('../' + file, import.meta.resolve('psychpen')))

it('keeps the published version and licenses in sync with the app', () => {
  expect(JSON.parse(read('package.json')).version).toBe(
    JSON.parse(installed('package.json')).version,
  )
  expect(read('LICENSE').replaceAll('\r\n', '\n')).toBe(installed('LICENSE'))
  expect(read('public/licenses/jstat.txt')).toBe(installed('licenses/jstat.txt'))
})
