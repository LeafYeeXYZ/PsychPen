import type { SemModel, SemMoments } from 'psychpen/sem'
import { z } from 'zod'

import { semVariables } from '#psychpen-parallel'

import type { DataRow } from '../../types'
import { tx } from '../locale'

export interface AdvancedSemSettings {
  models: string
  moments?: string
}

const momentsSchema = z.strictObject({
  variables: z.array(z.string().min(1)).min(1),
  covariance: z.array(z.array(z.number())),
  n: z.int().positive(),
  means: z.array(z.number()).optional(),
  divisor: z.enum(['n', 'n-1']).optional(),
})

function json(text: string, field: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(tx('请检查{0}的 JSON 格式', 'Check the JSON syntax for {0}.', field))
  }
}

export function semSettings({ models, moments }: AdvancedSemSettings) {
  const specs = json(models, tx('模型', 'models'))
  if (
    !Array.isArray(specs) ||
    !specs.length ||
    specs.some((m) => !m || typeof m !== 'object' || Array.isArray(m))
  )
    throw new Error(
      tx('请在数组中填写至少一个模型对象', 'Enter an array of one or more model objects.'),
    )
  const variables = [...new Set(specs.flatMap(semVariables))]
  let sample: SemMoments | undefined
  if (moments?.trim()) {
    const result = momentsSchema.safeParse(json(moments, tx('样本矩', 'sample moments')))
    if (!result.success)
      throw new Error(
        tx(
          '请核对样本矩的 variables、covariance 和 n',
          'Check variables, covariance and n in the sample moments.',
        ),
      )
    sample = result.data
  }
  return { specs, sample, numeric: sample ? [] : variables }
}

export interface AdvancedSemInput {
  specs: SemModel[]
  data: DataRow[] | SemMoments
}

export function advancedSemInput(rows: DataRow[], options: AdvancedSemSettings): AdvancedSemInput {
  const { specs, sample, numeric } = semSettings(options)
  // Only send the columns used by these models to the analysis Worker.
  const data =
    sample ?? rows.map((row) => Object.fromEntries(numeric.map((key) => [key, row[key]])))
  return { specs, data }
}
