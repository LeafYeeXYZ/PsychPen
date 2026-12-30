import { readFile, readdir } from 'node:fs/promises'

import { afterEach, expect, it, vi } from 'vite-plus/test'

import { exampleNames, examples, simulatedExamples } from '../src/lib/sheet/examples'
import { loadRows } from '../src/lib/sheet/load'

afterEach(() => vi.unstubAllGlobals())

it('四份模拟数据和公开数据集共用示例目录', async () => {
  expect(simulatedExamples).toEqual(['demo', 'mixed', 'profiles', 'questionnaire'])
  expect((await readdir('public')).filter((name) => name.endsWith('.csv'))).toEqual([])
  const files = await readdir('public/datasets')
  expect(files.filter((name) => /\.(csv|zip)$/.test(name)).toSorted()).toEqual(
    exampleNames.map((key) => key + (key === 'BIG5' ? '.zip' : '.csv')).toSorted(),
  )
})

it.each(exampleNames)('示例 %s 的行列数与导入结果一致', async (name) => {
  vi.stubGlobal('fetch', async (path: string) => new Response(await readFile('public' + path)))
  const { rows } = await loadRows(undefined, undefined, name)
  expect(rows).toHaveLength(examples[name].rows)
  expect(rows[0]).not.toHaveProperty('rownames')
  expect(new Set(rows.flatMap((row) => Object.keys(row))).size).toBe(examples[name].columns)
  if (name === 'BIG5') expect(rows[0]).toMatchObject({ country: 'US', E1: '4', O10: '5' })
})
