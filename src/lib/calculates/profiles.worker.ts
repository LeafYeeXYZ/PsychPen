import { acceleratedProfiles } from 'psychpen/profiles'

import { withGpu } from './gpu'
import { modelWorker } from './modelWorker'
import { buildProfileReport, profileResults, type ProfileJob } from './profileReport'

globalThis.addEventListener(
  'message',
  modelWorker(async (data: ProfileJob, progress) => {
    const cpu = () => buildProfileReport(data, progress)
    const { columns, starts, maxClasses: k } = data
    if (k < 2 || columns[0].length * columns.length * starts * ((k * (k + 1)) / 2 - 1) < 3_000_000)
      return cpu()
    return withGpu(
      async (compute) => profileResults(data, await acceleratedProfiles(data, compute, progress)),
      cpu,
    )
  }),
)
