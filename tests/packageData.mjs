// The shipped simulations have no quoted fields. Read numbers identically in Node and browsers.
export function readSample(csv) {
  const [header, ...rows] = csv
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(','))
  return header.map((_, i) =>
    rows.map((r) => (r[i] === '' ? null : Number.isFinite(+r[i]) ? +r[i] : r[i])),
  )
}

const split = (values, by) =>
  [...new Set(by)].map((level) => values.filter((_, i) => by[i] === level))

export function practiceData(csv) {
  const cols = readSample(csv)
  const [, grade, group, pre, mid, post, x, m, w, y, before, event, r1, r2] = cols
  const items = cols.slice(16)
  const factors = { motivation: ['M1', 'M2', 'M3', 'M4'], efficacy: ['E1', 'E2', 'E3', 'E4'] }
  const labels = Object.values(factors).flat()
  const rows = x.map((value, i) => ({
    x: value,
    m: m[i],
    w: w[i],
    y: y[i],
    group: group[i],
    ...Object.fromEntries(items.map((column, j) => [labels[j], column[i]])),
  }))
  const [a, b] = split(post, group)
  return {
    grade,
    group,
    pre,
    mid,
    post,
    x,
    m,
    w,
    y,
    before,
    event,
    r1,
    r2,
    items,
    factors,
    rows,
    a,
    b,
    byGrade: split(post, grade),
  }
}
