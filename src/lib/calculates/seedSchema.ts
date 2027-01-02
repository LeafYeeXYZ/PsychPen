import { z } from 'zod'

import { dateSeed } from '../utils'

export const seedValueSchema = z.int().min(0).max(2147483647)

// A JSON Schema default would freeze the date when the assistant tools load.
export const seedSchema = seedValueSchema
  .optional()
  .transform((seed) => seed ?? dateSeed())
  .describe('随机种子，省略时使用本地日期 YYYYMMDD')
