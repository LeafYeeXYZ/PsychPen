import { median } from 'psychpen/descriptive'

import { dataset } from './datasets'

const { data: students } = await dataset('MathAchieve')
export const schools = [...Map.groupBy(students, (r) => r.School).values()].flatMap((group) => {
  const fraction = group.filter((row) => row.Sex === 'Female').length / group.length
  return group.map(({ School, SES, MathAch, Sex }) => ({
    School,
    SES,
    MathAch,
    female: Number(Sex === 'Female'),
    fraction,
    majority: Number(fraction > 0.5),
  }))
})

const { data: study } = await dataset('sleepstudy')
const baseline = new Map(
  study.filter((r) => r.Days === 0).map((r) => [r.Subject, Number(r.Reaction)]),
)
const cutoff = median([...baseline.values()])
export const sleep = study
  .filter((r) => r.Days !== 0)
  .map(({ Subject, Days, Reaction }) => {
    const initial = Number(baseline.get(Subject))
    return { Subject, Days: Number(Days), Reaction, initial, slow: Number(initial > cutoff) }
  })

export const hlm = {
  y: 'MathAch',
  cluster: 'School',
  within: ['SES'],
  between: ['fraction'],
  interaction: 'SES',
  moderator: 'fraction',
}
export const lmm = {
  y: 'Reaction',
  subject: 'Subject',
  time: 'Days',
  group: 'slow',
  controls: ['initial'],
}
