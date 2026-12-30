import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const nav_to_data_view = defineTool(
  Funcs.NAV_TO_DATA_VIEW,
  '打开数据页',
  '查看当前数据，或在没有数据时让用户导入文件、打开公开数据集。',
  z.strictObject({}),
)
