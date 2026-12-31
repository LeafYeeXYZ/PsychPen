import { readFileSync } from 'node:fs'

function sample(name, keepMissing) {
  const file = new URL(
    '../../packages/psychpen/benchmarks/datasets/' + name + '.csv',
    import.meta.url,
  )
  const [header, ...records] = readFileSync(file, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','))
  const rows = records
    .filter((row) => keepMissing || !row.includes(''))
    .map((row) =>
      Object.fromEntries(
        row.map((v, j) => [header[j], v === '' ? null : Number.isNaN(+v) ? v : +v]),
      ),
    )

  if (name === 'schizophrenia2') {
    const initial = new Map(rows.filter((r) => r.month === 0).map((r) => [r.subject, r.disorder]))
    return rows
      .filter((r) => r.month === 10 && initial.has(r.subject))
      .map((r) => ({ month0: initial.get(r.subject), month10: r.disorder }))
  }
  if (name === 'sleepstudy') {
    // Reserve days 0 and 1 for the grouping variable and baseline covariate.
    const first = new Map(rows.filter((r) => r.Days === 0).map((r) => [r.Subject, r.Reaction]))
    const second = new Map(rows.filter((r) => r.Days === 1).map((r) => [r.Subject, r.Reaction]))
    const median = [...first.values()].toSorted((a, b) => a - b)[Math.floor(first.size / 2)]
    return rows
      .filter((r) => r.Days > 1)
      .map((r) => ({
        ...r,
        Day0Group: first.get(r.Subject) < median ? 'Faster' : 'Slower',
        Day1: second.get(r.Subject),
      }))
  }
  if (name === 'bfi') return rows.slice(0, 600)
  return rows
}

const samples = new Map()
export function benchmarkRows(name, copies = 1, keepMissing = false) {
  const key = name + (keepMissing ? '-all' : '')
  if (!samples.has(key)) samples.set(key, sample(name, keepMissing))
  const rows = samples.get(key)
  if (copies === 1) return rows
  const id = name === 'sleepstudy' ? 'Subject' : name === 'MathAchieve' ? 'School' : undefined
  return Array.from({ length: rows.length * copies }, (_, i) => {
    const row = { ...rows[i % rows.length] }
    if (id) row[id] = Math.floor(i / rows.length) + '-' + row[id]
    return row
  })
}
