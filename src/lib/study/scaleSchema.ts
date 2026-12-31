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
  itemMissing: z.array(column).max(5001).optional(),
  duration: name.optional(),
  minTime: z.number().min(0).optional(),
  maxTime: z.number().min(0).optional(),
})
