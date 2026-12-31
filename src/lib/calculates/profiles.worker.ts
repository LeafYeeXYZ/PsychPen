import { profilePlan } from '#psychpen-parallel'

import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'
import { profileResult, type ProfileJob } from './profileReport'

globalThis.addEventListener(
  'message',
  modelWorker(async (input: ProfileJob, progress) =>
    profileResult(input, await runParallel(profilePlan(input, progress))),
  ),
)
