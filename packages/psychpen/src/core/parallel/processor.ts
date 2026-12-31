import { statisticTask } from '../bootstrap.ts'
import { factorTask } from '../factors/parallel.ts'
import { semTask } from '../latent/bootstrap.ts'
import { ordinalTask } from '../latent/ordinalSample.ts'
import { validityTask } from '../latent/validityBootstrap.ts'
import { simpleTask } from '../mediation/bootstrap.ts'
import { conditionalTask } from '../mediation/conditional.ts'
import { multipleTask } from '../mediation/multiple.ts'
import { profileTask } from '../profiles.ts'
import type { Input, Model, Output, Request } from './jobs.ts'
import { batch } from './resample.ts'

function prepare(model: Model) {
  if (model.kind === 'efa' || model.kind === 'rotation' || model.kind === 'stability')
    return factorTask(model)
  if (model.kind === 'ordinal') return ordinalTask(model)
  if (model.kind === 'profiles') {
    const run = profileTask(model)
    return (input: Input) => ({ fit: run(new Float64Array(input)) })
  }
  if (model.kind === 'validity') {
    const { evaluate, width } = validityTask(model)
    return (input: Input) => batch(evaluate, model.columns[0].length, new Uint32Array(input), width)
  }
  const { evaluate, width } =
    model.kind === 'sem'
      ? semTask(model)
      : model.kind === 'multiple'
        ? multipleTask(model)
        : model.kind === 'conditional'
          ? conditionalTask(model)
          : model.kind === 'simple'
            ? simpleTask(model.columns)
            : statisticTask(model)
  const n = model.kind === 'sem' ? model.n : model.columns[0].length
  return (input: Input) => batch(evaluate, n, new Uint32Array(input), width)
}

export function processor() {
  let run: (input: Input) => Output
  return ({ model, input }: Request) => {
    if (model) run = prepare(model)
    return run(input)
  }
}
