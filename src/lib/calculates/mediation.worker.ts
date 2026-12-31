import { simplePlan } from '#psychpen-parallel'

import { generator } from '../random'
import { buildMediationReport, type MediationInput } from './mediationReport'
import { modelWorker } from './modelWorker'
import { runParallel } from './parallel'

globalThis.addEventListener(
  'message',
  modelWorker(async (input: MediationInput) => {
    const { xData, mData, yData, B, seed } = input
    return buildMediationReport(
      input,
      await runParallel(simplePlan(xData, mData, yData, B, 0.05, generator(seed ?? 2026))),
    )
  }),
)
