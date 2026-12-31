import type { ConditionalJob, MultipleJob } from 'psychpen/mediation'

import { multiplePlan, conditionalPlan } from '#psychpen-parallel'

import { tx } from '../locale'
import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'

globalThis.addEventListener(
  'message',
  modelWorker((data: ConditionalJob | MultipleJob, report) => {
    const progress = (step: number, total: number) =>
      report(tx('Bootstrap 抽样 {0} / {1}', 'Bootstrap sample {0} / {1}', step, total))
    return 'groups' in data
      ? runParallel(multiplePlan(data, progress))
      : runParallel(conditionalPlan(data, progress))
  }),
)
