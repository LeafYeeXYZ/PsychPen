import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { boundFor, error, scaleFor } from '../precision.mjs'
import { rates } from './rates.ts'

function record(group, field, { errors, bound, scale }) {
  group.total++
  errors.forEach((e, i) => {
    group.max[i] = Math.max(group.max[i], e / scale)
    if (e <= bound) group.passed[i]++
    else group.failed[i].push(field)
  })
}

export function summarize(rows, detail, expanded) {
  const byMethod = new Map()
  let agreement = 0
  for (const [method, row] of rows) {
    const group = { method, total: 0, passed: [0, 0, 0], max: [0, 0, 0], failed: [[], [], []] }
    for (const [field, value] of row.values) {
      if (value.dr <= 0.00005) agreement++
      const result = detail.get(method + '.' + field)
      record(group, field, result)
    }
    byMethod.set(method, group)
  }
  const [header, ...lines] = readFileSync(
    new URL('../results/package-expanded.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
  assert.equal(header, 'method,field,psychpen,R,rSource,adjustedR,reference,absError')
  const keys = new Set(detail.keys())

  for (const cells of [...lines.map((line) => line.split(',')), ...expanded]) {
    const [m, f, x, r, source, adjusted, ref, gap] = cells
    const key = m + '.' + f
    const group = byMethod.get(m)
    assert(cells.length === 8 && group && f && !keys.has(key), key)
    keys.add(key)
    assert(['output', 'formula'].includes(source), key)
    assert(
      [x, r, adjusted || r, ref, gap].every((v) => v && Number.isFinite(Number(v))),
      key,
    )
    if (Math.abs(Number(x) - Number(r)) <= 0.00005) agreement++
    const tuned =
      ['Logistic', 'Ordinal', 'Multinomial', 'HLM', 'LMM', 'WLSMVBig5', 'LPABig5'].includes(m) ||
      (m === 'EFA' && /^(item\d+\.[hu]|fit\.(?!df).+|variance|proportion)$/.test(f))
    assert.equal(Boolean(adjusted), tuned, key)
    const bound = boundFor(m, f, ref, rows.get(m).n)
    const errors = [x, r, adjusted || r].map((v) => error(Number(v), ref))
    assert(Math.abs(errors[0] - Number(gap)) <= errors[0] * 1e-14, key)
    if (Number(ref) === 0 && Number(ref.split('e')[0]) !== 0) {
      assert.equal(Number(x), 0, key)
      assert.equal(gap.split('e')[1], ref.split('e')[1], key)
      assert.equal(Number(gap.split('e')[0]), Number(ref.split('e')[0]), key)
    }
    if (/(^|\.)p$/.test(f) && Number(ref) > 0 && Number(ref) < 1e-8) {
      assert(Math.abs(Math.log(Number(x)) / Math.log(Number(ref)) - 1) <= bound, key)
    }
    record(group, f, { errors, bound, scale: scaleFor(f, ref, rows.get(m).n) })
  }
  const groups = [...byMethod.values()]
  assert.equal(
    keys.size,
    groups.reduce((sum, group) => sum + group.total, 0),
  )
  const failures = groups.flatMap((g) => g.failed[0].map((f) => g.method + '.' + f))
  const headerNames = ['Passed', 'MaxError', 'Failed'].flatMap((suffix) =>
    ['psychpen', 'R', 'adjustedR'].map((engine) => engine + suffix),
  )
  const csv =
    [
      ['method', 'total', ...headerNames].join(','),
      ...groups.map((g) =>
        [g.method, g.total, ...g.passed, ...g.max, ...g.failed.map((list) => list.join(' '))].join(
          ',',
        ),
      ),
    ].join('\n') + '\n'
  const scores = [0, 1, 2].map((i) => rates(groups, i))
  return { groups, csv, scores, failures, agreement, total: keys.size }
}

const line = (values) => '| ' + values.join(' | ') + ' |'

export function rateTable({ groups, scores }, lang) {
  const count = groups.length
  const header = lang
    ? [count + ' tests', 'PsychPen', 'R (default)', 'R (adjusted)']
    : [count + ' 组测试', 'PsychPen', 'R（默认）', 'R（调整后）']
  const percents = (key) => scores.map((score) => (100 * score[key]).toFixed(2) + '%')
  return [
    line(header),
    line(['---', '---:', '---:', '---:']),
    line([lang ? 'All results passed' : '整组通过率', ...percents('fraction')]),
    line([lang ? 'Mean pass rate' : '组内通过率均值', ...percents('mean')]),
  ].join('\n')
}
