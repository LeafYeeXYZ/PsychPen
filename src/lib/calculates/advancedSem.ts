import {
  measurementModel,
  type EsemOptions,
  type LatentInteractionOptions,
  type LongitudinalOptions,
  type MeasurementOptions,
  type MimicOptions,
  type SecondOrderOptions,
  type SemModel,
  type SemMoments,
} from 'psychpen/sem'
import { z } from 'zod'

import {
  esemVariables,
  interactionVariables,
  longitudinalVariables,
  mimicVariables,
  secondOrderVariables,
  semVariables,
} from '#psychpen-parallel'

import type { DataRow } from '../../types'
import { tx } from '../locale'

export interface AdvancedSemSettings {
  models: string
  moments?: string
}

type NamedModel =
  | MeasurementOptions
  | (EsemOptions & { kind: 'esem' })
  | (LongitudinalOptions & { kind: 'longitudinal' })
  | (SecondOrderOptions & { kind: 'secondOrderInvariance' })
  | (MimicOptions & { kind: 'mimic' })
  | (LatentInteractionOptions & { kind: 'interaction' })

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

function modelSettings({ models, moments }: AdvancedSemSettings) {
  const specs = json(models, tx('模型', 'models'))
  if (
    !Array.isArray(specs) ||
    !specs.length ||
    specs.some((m) => !m || typeof m !== 'object' || Array.isArray(m))
  )
    throw new Error(
      tx('请在数组中填写至少一个模型对象', 'Enter an array of one or more model objects.'),
    )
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
  if (specs.some((model) => Object.hasOwn(model, 'kind'))) {
    if (specs.length !== 1)
      throw new Error(tx('带 kind 的模型每次拟合一个', 'Fit one model with kind at a time.'))
    const spec: NamedModel = specs[0]
    switch (spec.kind) {
      case 'longitudinal': {
        const { kind, ...options } = spec
        return { analysis: kind, options, numeric: longitudinalVariables(options) }
      }
      case 'secondOrderInvariance': {
        const { kind, ...options } = spec
        return { analysis: kind, options, numeric: secondOrderVariables(options) }
      }
      case 'mimic': {
        const { kind, ...options } = spec
        return { analysis: kind, options, numeric: mimicVariables(options) }
      }
      case 'interaction': {
        const { kind, ...options } = spec
        return { analysis: kind, options, numeric: interactionVariables(options) }
      }
    }
    if (sample && spec.estimator !== 'ML')
      throw new Error(tx('样本矩输入请选择 ML', 'Choose ML for sample moments.'))
    if (spec.kind === 'esem') {
      const { kind, ...options } = spec
      const variables = esemVariables(options)
      return { analysis: kind, options, sample, numeric: sample ? [] : variables }
    }
    if (sample && spec.bootstrap)
      throw new Error(
        tx('重抽样需要原始记录', 'Bootstrap intervals require individual observations.'),
      )
    const variables = semVariables(measurementModel(spec))
    return {
      analysis: 'measurement' as const,
      options: spec,
      sample,
      numeric: sample ? [] : variables,
    }
  }
  const custom: SemModel[] = specs
  const variables = [...new Set(custom.flatMap(semVariables))]
  return { analysis: 'custom' as const, specs: custom, sample, numeric: sample ? [] : variables }
}

export function semSettings(options: AdvancedSemSettings) {
  const settings = modelSettings(options)
  if (!('sample' in settings) && options.moments?.trim())
    throw new Error(
      tx(
        '此模型需要原始记录，请清空样本矩',
        'Clear the sample moments. This model requires individual observations.',
      ),
    )
  const groups = settings.analysis === 'secondOrderInvariance' ? [settings.options.group] : []
  return { ...settings, groups }
}

export function advancedSemInput(rows: DataRow[], options: AdvancedSemSettings) {
  const { numeric, groups, ...spec } = semSettings(options)
  // Only send the columns used by these models to the analysis Worker.
  const columns = [...numeric, ...groups]
  const select = (): DataRow[] =>
    rows.map((row) => Object.fromEntries(columns.map((key) => [key, row[key]])))
  if (spec.analysis === 'custom' || spec.analysis === 'esem' || spec.analysis === 'measurement') {
    const { sample, ...model } = spec
    return { ...model, data: sample ?? select() }
  }
  return { ...spec, data: select() }
}

export type AdvancedSemInput = ReturnType<typeof advancedSemInput>
