import assert from 'node:assert/strict'

import { sources } from './data.mjs'

// These pinned CSVs have no quoted values. Independently reproduce data.R's
// complete cases and factor codes so routine regression tests need no R.
function rows(bytes) {
  const [header, ...lines] = bytes.toString().trim().split(/\r?\n/)
  const names = header.split(',')
  return lines.map((line) => {
    const cells = line.split(',')
    assert.equal(cells.length, names.length)
    return Object.fromEntries(names.map((name, i) => [name, cells[i]]))
  })
}

function select(records, names, factors = {}) {
  const fields = names.split(' ')
  const complete = records.filter((row) => fields.every((key) => row[key] !== ''))
  return fields.map((key) =>
    complete.map((row) => {
      const value = factors[key] ? factors[key].indexOf(row[key]) + 1 : Number(row[key])
      assert(Number.isFinite(value) && (!factors[key] || value > 0), key)
      return value
    }),
  )
}

function paired(records, id, condition, levels, value) {
  const table = new Map()
  for (const row of records) {
    if (!table.has(row[id])) table.set(row[id], new Map())
    const cells = table.get(row[id])
    const key = condition(row)
    assert(!cells.has(key), row[id] + ' ' + key)
    cells.set(key, value(row))
  }
  const complete = [...table.values()].filter((row) => levels.every((level) => row.has(level)))
  return levels.map((level) => complete.map((row) => row.get(level)))
}

export async function offlineData() {
  const raw = await sources()
  const source = (key) => rows(raw[key].bytes)
  const bfi = source('items')
  const hs = source('hs')
  const items = 'N1 N2 N3 N4 N5'
  const wordConditions = paired(
    source('words'),
    'Subject',
    (r) => r.Abstract + r.Frequent,
    ['YesYes', 'YesNo', 'NoYes', 'NoNo'],
    (r) => Number(r.Percent),
  )
  const neuro = source('neuro')
  const first = source('aggression').filter((r) => r.item === 'S1WantCurse')
  const choices = ['Never Fun', 'Fairly Often', 'Very Often', 'Always fun']
  const adhd = source('adhd')
  return {
    items: select(bfi, items),
    allItems: bfi.map((r) =>
      Object.fromEntries(items.split(' ').map((k) => [k, r[k] === '' ? null : Number(r[k])])),
    ),
    sat: select(source('sat'), 'ACT SATV SATQ age gender'),
    vocab: select(source('vocab'), 'education vocabulary'),
    growth: select(source('growth'), 'grade8 grade9 grade10 grade11'),
    long: select(source('long'), 'Subject Days Reaction'),
    schools: select(source('schools'), 'School SES MathAch'),
    neuro: select(
      neuro.map((r) => ({ ...r, male: Number(r.Sex === 'Male') })),
      'Dx male Speed Attention Memory Verbal Age',
      { Dx: ['Control', 'Schizophrenia', 'Schizoaffective'] },
    ),
    treatment: select(source('treatment'), 'Treat Prewt Postwt', { Treat: ['Cont', 'CBT', 'FT'] }),
    visits: paired(
      source('visits').filter((r) => r.disorder),
      'subject',
      (r) => r.month,
      ['0', '10'],
      (r) => Number(r.disorder === 'present'),
    ),
    words: wordConditions.slice(0, 2),
    wordConditions,
    aggression: [
      first.map((r) => Number(r.Gender === 'M')),
      first.map((r) => Number(r.r2 === 'Y')),
      first.map((r) => Number(r.Anger)),
    ],
    protest: select(source('protest'), 'prot2 respappr liking sexism'),
    stress: select(source('stress'), 'stress anxiety'),
    recall: select(source('recall'), 'condition correct', {
      condition: ['Before', 'Meshed', 'SFR'],
    }),
    mood: select(source('mood'), 'anxious jittery nervous calm relaxed at.ease'),
    adhd: select(adhd, Object.keys(adhd[0]).slice(2).join(' ')),
    sleep: select(source('sleep'), 'manual automated partial'),
    health: select(source('health'), 'grade depression anxiety'),
    jury: select(source('jury'), 'Attr Crime Years', {
      Attr: ['Average', 'Beautiful', 'Unattractive'],
      Crime: ['Burglary', 'Swindle'],
    }),
    couples: select(source('couples'), 'Husband Wife Freq', { Husband: choices, Wife: choices }),
    hs: select(hs, 'x1 x2 x3 x4 x5 x6 x7 x8 x9'),
    hsFactors: select(hs, 'sex school grade x1', { school: ['Grant-White', 'Pasteur'] }),
  }
}
