import { readFile } from 'node:fs/promises'

import { estimateProfiles } from 'psychpen/profiles'
import { it, expect } from 'vite-plus/test'

import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
import { prepareRows } from '../src/lib/calculates/pipeline'
import { profileInput } from '../src/lib/calculates/profileReport'
import { parseSheet, ImportTypes } from '../src/lib/sheet'

async function readFixture(name: string) {
  const file = await readFile('tests/fixtures/' + name + '.csv')
  return prepareRows((await parseSheet(Uint8Array.from(file).buffer, ImportTypes.CSV)).rows).data
}

it('从 CSV 导入的追踪数据可以构造纵向和多层模型', async () => {
  const mixed = await readFixture('mixed')
  expect(mixed).toHaveLength(169)
  const design = longitudinalDesign(mixed, {
    subject: '被试',
    time: '时间',
    group: '组别',
    y: '表现',
    controls: ['投入'],
    reference: '对照组',
  })
  expect(design.counts).toHaveLength(36)
  expect(design.trajectory.grid).toEqual([0, 1, 2, 3, 4])
  expect(
    multilevelDesign(mixed, {
      y: '表现',
      cluster: '被试',
      within: ['投入'],
      between: ['基础'],
      moderator: '基础',
      interaction: '投入',
    }).terms,
  ).toHaveLength(4)
})

it('从 CSV 导入的指标可以用于潜在剖面拟合', async () => {
  const profiles = await readFixture('profiles')
  expect(profiles).toHaveLength(180)
  const fit = estimateProfiles(
    profileInput(profiles, {
      variables: ['动机', '效能'],
      scale: 'raw',
      variance: 'equal',
      starts: 12,
      seed: 80,
      maxClasses: 2,
    }),
  )
  expect(fit.chosen.k).toBe(2)
  expect(fit.candidates[1].ll).toBeCloseTo(-515.66203, 4)
})
