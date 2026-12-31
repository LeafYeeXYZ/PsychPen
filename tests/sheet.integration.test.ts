import { estimateProfiles } from 'psychpen/profiles'
import { it, expect } from 'vite-plus/test'

import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
import { profileInput } from '../src/lib/calculates/profileReport'
import { dataset } from './fixtures/datasets'

it('从 CSV 导入的追踪数据可以构造纵向模型', async () => {
  const { data } = await dataset('sleepstudy')
  expect(data).toHaveLength(180)
  const design = longitudinalDesign(data, {
    subject: 'Subject',
    time: 'Days',
    y: 'Reaction',
  })
  expect(design.counts).toHaveLength(18)
  expect(design.trajectory.grid).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
})

it('从 CSV 导入的学校数据可以分解组内和组间效应并构造跨层交互', async () => {
  const { data } = await dataset('MathAchieve')
  const students = data.map((row) => ({ ...row, Minority: Number(row.Minority === 'Yes') }))
  expect(
    multilevelDesign(students, {
      y: 'MathAch',
      cluster: 'School',
      within: ['Minority'],
      between: ['MEANSES'],
      moderator: 'MEANSES',
      interaction: 'Minority',
    }).terms,
  ).toHaveLength(4)
})

it('从 CSV 导入的指标可以用于潜在剖面拟合', async () => {
  const { data: profiles } = await dataset('NeuroCog')
  expect(profiles).toHaveLength(242)
  const fit = estimateProfiles(
    profileInput(profiles, {
      variables: ['Speed', 'Attention'],
      scale: 'raw',
      variance: 'equal',
      starts: 12,
      seed: 80,
      maxClasses: 2,
    }),
  )
  expect(fit.chosen.k).toBe(2)
  expect(fit.candidates[1].ll).toBeCloseTo(-1872.17766526, 4)
})
