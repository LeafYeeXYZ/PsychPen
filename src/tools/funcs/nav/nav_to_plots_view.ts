import { z } from 'zod'

import { PLOTS_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_plots_view_type = z.strictObject({
  page: z.enum(PLOTS_SUB_PAGES_LABELS),
})

const plotActions = '点击「生成」查看图表，再点「保存图片」下载。'

export const nav_to_plots_view_desc: Map<PLOTS_SUB_PAGES_LABELS, string> = new Map([
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_LINE_PLOT,
    '比较各列时选「被试内变量」，按横轴顺序选择数值列。按组比较时选「被试间变量」，指定分组列和数值列。选择统计量，可启用曲线平滑并调整 Y 轴范围。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.STACK_LINE_PLOT,
    '选择多个配对数值列，或指定分组列和一个数值列。另选「堆叠变量」，每个取值对应一条折线。可更换统计量、启用平滑或调整 Y 轴范围。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.PARALLEL_LINE_PLOT,
    '按从左到右的顺序选择至少两列，每条完整记录绘为一条折线。可调整线宽和颜色。自定义标签时，标签数量须与所选列数一致。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_SCATTER_PLOT,
    '为 X、Y 轴选择不同的数值列，可调整点大小。要显示回归方程，先选择回归线类型。对数回归要求 X 为正，指数回归要求 Y 为正。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.THREE_D_SCATTER_PLOT,
    '为 X、Y、Z 轴选择三个不同的数值列，可修改轴标签和点大小。只绘制三列都有数值的记录。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_BOX_PLOT,
    '选择一个或多个数值列，或指定分组列和一个数值列。箱内横线为中位数，橙色点为超出 1.5 倍四分位距界限的观测。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT,
    '选择多个配对数值列，或指定分组列和一个数值列。柱高表示均值，误差棒默认上下各一个标准差。可调整误差棒、数据标签和 Y 轴最大值。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.THREE_D_BAR_PLOT,
    'X、Y 轴分别选择分类列，Z 轴选择数值列，三列不能重复。选择统计量和透明度，每根柱对应一个有数据的类别组合。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.GROUPED_BAR_PLOT,
    '选择一个分组列和一个或多个数值列，比较各组均值。可设置误差棒、Y 轴范围和标签。分组标签按页面提示的顺序填写，变量标签按选列顺序填写。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_PIE_PLOT,
    '选择一列，按有效取值统计各类别的频数。图例可显示计数、百分比或两者。自定义标签要与有效类别一一对应，数值按升序，文本按中文自然顺序。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.WORD_CLOUD_PLOT,
    '选择一列，设置自动分词和内容过滤规则。关闭分词时，每个单元格的内容作为一个词。页面支持手动输入正则表达式，助手只使用内置过滤规则。' +
      plotActions,
  ],
  [
    PLOTS_SUB_PAGES_LABELS.QQ_PLOT,
    '选择两个不同的数值列，或将其中一轴设为「标准正态分布」。至少需要两条完整记录。可选择是否标准化，并将取点数设为 4 至 1000。' +
      plotActions,
  ],
])

export const nav_to_plots_view = defineTool(
  Funcs.NAV_TO_PLOTS_VIEW,
  '打开绘图页面',
  '仅导航到绘图方法并返回操作说明。',
  nav_to_plots_view_type,
)
