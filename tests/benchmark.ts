import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

import { mediationBootstrap } from '../packages/psychpen/src/core/mediation/bootstrap'
import { LinearRegressionStandard } from '../packages/psychpen/src/core/regression/linear'
import { useData } from '../src/hooks/useData'
import { pearsonAnalysis } from '../src/lib/calculates/analysisReports'
import { describe } from '../src/lib/calculates/describe'
import { prepareRows } from '../src/lib/calculates/pipeline'
import { generator } from '../src/lib/random'
import { parseSheet } from '../src/lib/sheet'

async function measure(name: string, work: (round: number) => unknown) {
  const times: number[] = []
  let result: unknown
  for (let i = -3; i < 9; i++) {
    const start = performance.now()
    result = await work(i)
    if (i >= 0) times.push(performance.now() - start)
  }
  const hash = createHash('sha256').update(JSON.stringify(result)).digest('hex').slice(0, 16)
  const median = times.toSorted((a, b) => a - b)[4]
  console.log(name, median.toFixed(2) + ' ms', hash)
}

const files = process.argv.slice(2)
if (files.length) {
  for (const path of files) {
    if (!/\.sav$/i.test(path)) throw new Error('请提供 SAV 示例文件')
    const file = Uint8Array.from(await readFile(path)).buffer
    await measure(basename(path), async () => (await parseSheet(file, 'sav')).rows)
  }
} else {
  const random = generator(311)
  const variable = Array.from({ length: 32 }, (_, i) => 'v' + i)
  const raw = Array.from({ length: 12000 }, () =>
    Object.fromEntries(
      variable.map((name, i) => [
        name,
        i % 3 ? random().toFixed(6) : String(Math.floor(random() * 5) + 1),
      ]),
    ),
  )
  const { data, cols } = prepareRows(raw)

  console.log(process.version, process.arch, data.length + ' × ' + cols.length)
  await measure('行整理', () => prepareRows(raw).data)
  await measure('列摘要', () => describe(cols, data).updatedCols)
  await measure('Pearson 496 对', () =>
    pearsonAnalysis(data, { variable, alpha: 0.05, correction: 'holm' }),
  )
  const predictors = data.map((row) => variable.slice(0, 16).map((name) => Number(row[name])))
  const outcome = data.map((row) => Number(row.v16))
  await measure('多元回归 16 列', () => {
    const { coefficients, standardErrors, vif } = new LinearRegressionStandard(predictors, outcome)
    return { coefficients, standardErrors, vif }
  })
  const sample = (name: string) => data.slice(0, 240).map((row) => Number(row[name]))
  const x = sample('v0'),
    m = sample('v1'),
    y = sample('v2')
  await measure('简单中介 5000 次', () => mediationBootstrap(x, m, y, 5000, 0.05, generator(312)))

  const state = useData.getState
  if (!state().temporary) throw new Error('请在 Node 环境运行，勿写入浏览器数据')
  await state().setData(raw)
  try {
    await measure('连续筛选', async (i) => {
      await state().setFilterExpression(i % 2 ? ':::v0::: > 2' : ':::v1::: <= 0.5')
      return state().dataRows
    })
  } finally {
    await state().setData(null)
  }
}
