import { z } from 'zod'

import { version } from '../../../package.json'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import { ALLOWED_DISCRETE_METHODS, ALLOWED_INTERPOLATION_METHODS } from '../../types'
import { tx } from '../locale'
import { isMethod, maxRecords, maxBytes, type Plan } from './archive'
import { parameters } from './parameters'
import { checkSource, type Source } from './recipe'

const name = z.string().min(1).max(1024)
const seedSchema = z.int().min(0).max(2147483647)
const expression = z.string().max(32000)
const column = z.strictObject({
  name,
  missingRange: z
    .tuple([z.number(), z.number()])
    .refine(([a, b]) => a <= b)
    .optional(),
  missingMethod: z.enum(ALLOWED_INTERPOLATION_METHODS).optional(),
  missingRefer: name.optional(),
  missingValues: z
    .array(z.union([z.string(), z.number()]))
    .max(10000)
    .optional(),
  subVars: z
    .strictObject({
      english: z
        .array(z.enum(['standard', 'center', 'discrete']))
        .max(3)
        .optional(),
      standard: z.boolean().optional(),
      center: z.boolean().optional(),
      discrete: z
        .strictObject({
          method: z.enum(ALLOWED_DISCRETE_METHODS),
          groups: z.int().min(2).max(100000),
        })
        .optional(),
    })
    .optional(),
})
export const scaleSchema = z.strictObject({
  english: z.boolean().optional(),
  name,
  items: z.array(name).min(1).max(5000),
  reverse: z.array(name).max(5000),
  lower: z.number(),
  upper: z.number(),
  minimum: z.int().min(1),
  aggregate: z.enum(['mean', 'sum']),
  missing: z.array(z.union([name, z.number()])).max(10000),
  itemMissing: z
    .array(column.pick({ name: true, missingValues: true, missingRange: true }))
    .max(5001)
    .optional(),
  duration: name.optional(),
  minTime: z.number().min(0).optional(),
  maxTime: z.number().min(0).optional(),
})
const basis = {
  english: z.boolean().optional(),
  id: name,
  time: name,
  filter: expression,
  seed: seedSchema,
}
const step = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('wide'),
    ...basis,
    policy: z.enum(['ask', 'first', 'last', 'hold']),
  }),
  z.strictObject({
    kind: z.literal('long'),
    ...basis,
    waves: z
      .array(z.union([name, z.number()]))
      .min(1)
      .max(16384),
    series: z.array(z.strictObject({ name, columns: z.array(name).min(1).max(16384) })).max(16384),
    markers: z.array(name).min(1).max(16384).optional(),
  }),
  z.strictObject({ kind: z.literal('score'), rule: scaleSchema }),
  z.strictObject({ kind: z.literal('settings'), columns: z.array(column).max(50000) }),
  z.strictObject({ kind: z.literal('compute'), name, expression, seed: seedSchema }),
])
const schema = z.strictObject({
  format: z.literal('PsychPen'),
  schema: z.literal(1),
  app: name,
  source: z.strictObject({
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    names: z.array(name).min(1),
    rows: z.int().min(1),
    legacy: z.boolean().optional(),
  }),
  analyses: z
    .array(
      z.strictObject({
        method: name,
        values: z.record(z.string(), z.unknown()),
        steps: z.array(step).max(500),
        filter: expression,
        seed: seedSchema,
      }),
    )
    .min(1)
    .max(maxRecords),
})

export function readSteps(text: string, current: Source): Plan[] {
  if (new TextEncoder().encode(text).length > maxBytes)
    throw new Error(tx('步骤文件上限为 8 MiB', 'The steps file limit is 8 MiB'))
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(tx('无法读取 JSON 步骤文件', 'Could not read the JSON steps file'))
  }
  const checked = schema.safeParse(json)
  if (!checked.success)
    throw new Error(
      tx(
        '步骤文件格式、版本或变量设置不兼容，请检查后重试',
        'Check the steps file format, version and variable settings',
      ),
    )
  const { source, analyses } = checked.data
  checkSource(source, current)
  return analyses.map(({ method, values, steps, filter, seed }) => {
    if (!isMethod(method))
      throw new Error(
        tx('当前版本不支持该统计方法', 'This version does not support the selected method'),
      )
    parameters(methods[method], values)
    return { method, values, recipe: { source, steps, filter, seed } }
  })
}

export function writeSteps(plans: Plan[]) {
  const source = plans[0]?.recipe.source
  if (!source?.digest)
    throw new Error(
      tx(
        '无法核对来源，请在 HTTPS 或本机环境重新导入原表',
        'Reimport the original table via HTTPS or localhost to verify the source',
      ),
    )
  for (const p of plans) checkSource(source, p.recipe.source)
  const text = JSON.stringify(
    {
      format: 'PsychPen',
      schema: 1,
      app: version,
      source,
      analyses: plans.map(({ method, values, recipe: { steps, filter, seed } }) => ({
        method,
        values,
        steps,
        filter,
        seed,
      })),
    },
    null,
    2,
  )
  readSteps(text, source)
  return text
}
