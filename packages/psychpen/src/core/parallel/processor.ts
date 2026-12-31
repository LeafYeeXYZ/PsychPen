import { statisticTask } from '../bootstrap.ts'
import { simpleTask } from '../mediation/bootstrap.ts'
import { conditionalTask } from '../mediation/conditional.ts'
import { multipleTask } from '../mediation/multiple.ts'
import { profileTask } from '../profiles.ts'
import type { Input, Model, Output, Request } from './jobs.ts'
import { batch } from './resample.ts'

function prepare(model: Model) {
  if (model.kind === 'profiles') {
    const run = profileTask(model)
    return (input: Input) => ({ fit: run(new Float64Array(input)) })
  }
  const { evaluate, width } =
    model.kind === 'multiple'
      ? multipleTask(model)
      : model.kind === 'conditional'
        ? conditionalTask(model)
        : model.kind === 'simple'
          ? simpleTask(model.columns)
          : statisticTask(model)
  return (input: Input) => batch(evaluate, model.columns[0].length, new Uint32Array(input), width)
}

export function processor() {
  let run: (input: Input) => Output
  return ({ model, input }: Request) => {
    if (model) run = prepare(model)
    return run(input)
  }
}
