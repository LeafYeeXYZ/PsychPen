import { z } from 'zod'

const name = z.string().min(1).max(1024)
const column = z.strictObject({
  name,
  missingRange: z
    .tuple([z.number(), z.number()])
    .refine(([a, b]) => a <= b)
    .optional(),
  missingValues: z
    .array(z.union([z.string(), z.number()]))
    .max(10000)
    .optional(),
})
const dimension = z.strictObject({
  name,
  items: z.array(name).min(1).max(5000),
  minimum: z.int().min(1),
  aggregate: z.enum(['mean', 'sum']),
})
export const scaleSchema = dimension.extend({
  english: z.boolean().optional(),
  dimensions: z.array(dimension).max(5000).optional(),
  reverse: z.array(name).max(5000),
  lower: z.number(),
  upper: z.number(),
  missing: z.array(z.union([name, z.number()])).max(10000),
  itemMissing: z.array(column).max(5001).optional(),
  duration: name.optional(),
  minTime: z.number().min(0).optional(),
  maxTime: z.number().min(0).optional(),
})

export const scaleBatch = z.array(scaleSchema).min(1).max(5000)
export const scaleTemplate = z.union([scaleSchema, scaleBatch])
