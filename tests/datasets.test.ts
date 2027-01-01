import { readFile, readdir } from 'node:fs/promises'

import { afterEach, expect, it, vi } from 'vite-plus/test'

import { datasetNames, datasets } from '../src/lib/sheet/datasets'
import { loadRows } from '../src/lib/sheet/load'

afterEach(() => vi.unstubAllGlobals())

it('公开数据集目录与发布文件一一对应', async () => {
  expect(datasetNames).toHaveLength(22)
  expect((await readdir('public')).filter((name) => name.endsWith('.csv'))).toEqual([])
  const files = await readdir('public/datasets')
  expect(files.filter((name) => /\.(csv|zip)$/.test(name)).toSorted()).toEqual(
    datasetNames.map((key) => key + (key === 'BIG5' ? '.zip' : '.csv')).toSorted(),
  )
})

it.each(datasetNames)('公开数据集 %s 的行列数与导入结果一致', async (name) => {
  vi.stubGlobal('fetch', async (path: string) => new Response(await readFile('public' + path)))
  const { rows, cols } = await loadRows(name)
  expect(cols).toHaveLength(datasets[name].columns)
  expect(rows).toHaveLength(datasets[name].rows)
  expect(rows[0]).not.toHaveProperty('rownames')
  expect(new Set(rows.flatMap((row) => Object.keys(row))).size).toBe(datasets[name].columns)
  if (name === 'BIG5') expect(rows[0]).toMatchObject({ country: 'US', E1: 4, O10: 5 })
})
