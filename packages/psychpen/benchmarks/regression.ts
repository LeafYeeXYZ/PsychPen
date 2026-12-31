import { createHash } from 'node:crypto'

import { mediationBootstrap } from '../src/core/mediation/bootstrap.ts'
import { generator } from '../src/distributions.ts'
import { LinearRegressionStandard } from '../src/regression.ts'

async function measure(name: string, work: () => unknown) {
  const times: number[] = []
  let result: unknown
  for (let i = -3; i < 9; i++) {
    const start = performance.now()
    result = await work()
    if (i >= 0) times.push(performance.now() - start)
  }
  const hash = createHash('sha256').update(JSON.stringify(result)).digest('hex').slice(0, 16)
  const median = times.toSorted((a, b) => a - b)[4]
  console.log(name, median.toFixed(2) + ' ms', hash)
}

const random = generator(311)
const data = Array.from({ length: 12000 }, () =>
  Array.from({ length: 32 }, (_, i) =>
    i % 3 ? Number(random().toFixed(6)) : Math.floor(random() * 5) + 1,
  ),
)

console.log(process.version, process.arch, data.length + ' × ' + data[0].length)
const predictors = data.map((row) => row.slice(0, 16))
const outcome = data.map((row) => row[16])
await measure('多元回归 16 列', () => {
  const { coefficients, standardErrors, vif } = new LinearRegressionStandard(predictors, outcome)
  return { coefficients, standardErrors, vif }
})

const sample = (column: number) => data.slice(0, 240).map((row) => row[column])
const x = sample(0),
  m = sample(1),
  y = sample(2)
await measure('简单中介 5000 次', () => mediationBootstrap(x, m, y, 5000, 0.05, generator(312)))
