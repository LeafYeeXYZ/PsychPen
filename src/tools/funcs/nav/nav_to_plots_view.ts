import { z } from 'zod'

import { PLOTS_SUB_PAGES_LABELS } from '../../../hooks/useNav'
import { tx } from '../../../lib/locale'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const nav_to_plots_view_type = z.strictObject({
  page: z.enum(PLOTS_SUB_PAGES_LABELS),
})

const plotActions = () =>
  tx('点击「生成」查看图表，再点「保存图片」下载。', ' Select Plot, then Save image to download.')

export const nav_to_plots_view_desc: Map<PLOTS_SUB_PAGES_LABELS, () => string> = new Map([
  [
    PLOTS_SUB_PAGES_LABELS.HISTOGRAM,
    () =>
      tx(
        '选择一个数值列，按组距或分箱数绘制，密度模式可叠加核密度曲线。{0}',
        'Choose a numeric column and a bin width or count. Density mode can include a kernel density curve.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.CORRELATION_MAP,
    () =>
      tx(
        '选择至少两个数值列和相关方法。可选整行或成对删除缺失值，并设置多重比较校正。{0}',
        'Select numeric columns and a correlation method. Choose listwise or pairwise deletion and an optional multiple-testing adjustment.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.PAIRED,
    () =>
      tx(
        '按测量顺序选择至少两列，每行代表一个被试。可指定唯一编号列核对配对。{0}',
        'Choose repeated numeric measures in order. One row represents one participant. Optionally check a unique ID column.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.VIOLIN,
    () =>
      tx(
        '选择数值列或按组查看分布。可切换为雨云图，显示半侧密度和原始观测点。{0}',
        'Select numeric columns or groups. Raincloud mode adds individual points beside a half violin.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.FOREST,
    () =>
      tx(
        '选择名称、估计值、区间下限和上限列。差值的参照线通常取 0，比值通常取 1。{0}',
        'Select label, estimate, lower and upper limits. Use 0 as a reference for differences or 1 for ratios.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.LIKERT,
    () =>
      tx(
        '选择整数计分的题目列，指定首个分值和等级数。奇数等级的中间选项跨零线居中。{0}',
        'Select integer-scored items, the first score and number of levels. An odd scale centers its middle response at zero.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.JOHNSON_NEYMAN,
    () =>
      tx(
        '选择预测变量、连续调节变量和结果变量，可增加控制变量。图中显示条件斜率和 95% 置信区间。{0}',
        'Select a predictor, continuous moderator, outcome and optional covariates. The plot shows the conditional slope with a 95% confidence band.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.MATRIX_MAP,
    () =>
      tx(
        '选择两个不同的分类列和一个数值列，按类别组合汇总。空格表示没有有效数据。{0}',
        'Select two grouping variables and one numeric column. Empty cells indicate no valid observations.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.SCATTER_MATRIX,
    () =>
      tx(
        '选择 2 至 6 个数值列，所有面板共用完整记录。对角线标注列名。{0}',
        'Choose 2 to 6 numeric columns. All panels use the same complete cases. The diagonal identifies each column.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_LINE_PLOT,
    () =>
      tx(
        '比较各列时选「被试内变量」，按横轴顺序选择数值列。按组比较时选「被试间变量」，指定分组列和数值列。选择统计量，可启用曲线平滑并调整 Y 轴范围。{0}',
        'Select numeric columns in axis order for repeated measures or a group and value column for independent groups. Choose the statistic, smoothing and Y range.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.STACK_LINE_PLOT,
    () =>
      tx(
        '选择多个配对数值列，或指定分组列和一个数值列。另选「分组变量」，每个取值对应一条折线。可更换统计量、启用平滑或调整 Y 轴范围。{0}',
        'Select paired columns or a group and value column. A grouping variable draws one line per level. Choose the statistic and Y range.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.PARALLEL_LINE_PLOT,
    () =>
      tx(
        '按从左到右的顺序选择至少两列，每条完整记录绘为一条折线。可调整线宽和颜色。自定义标签时，标签数量须与所选列数一致。{0}',
        'Select two or more columns in axis order. Each complete row gives one line. Enter one label per column.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_SCATTER_PLOT,
    () =>
      tx(
        '为 X、Y 轴选择不同的数值列，可调整点大小。要显示回归方程，先选择回归线类型。对数回归要求 X 为正，指数回归要求 Y 为正。{0}',
        'Choose distinct X and Y columns. Select a fit to show its equation. A logarithmic fit needs positive X and an exponential fit needs positive Y.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_BOX_PLOT,
    () =>
      tx(
        '选择一个或多个数值列，或指定分组列和一个数值列。箱内横线为中位数，空心点为超出 1.5 倍四分位距界限的观测。{0}',
        'Select numeric columns or a group and value column. The line shows the median. Open dots lie beyond the 1.5 × IQR fences.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT,
    () =>
      tx(
        '选择多个配对数值列，或指定分组列和一个数值列。柱高表示均值，误差棒默认上下各一个标准差。可调整误差棒、数据标签和 Y 轴最大值。{0}',
        'Select paired columns or a group and value column. Bars show means with ±1 SD by default. Adjust errors, labels and Y range.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.GROUPED_BAR_PLOT,
    () =>
      tx(
        '选择一个分组列和一个或多个数值列，比较各组均值。可设置误差棒、Y 轴范围和标签。分组标签按页面提示的顺序填写，变量标签按选列顺序填写。{0}',
        'Select a group column and one or more numeric columns to compare means. Enter group labels in the order shown and variable labels in selection order.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.BASIC_PIE_PLOT,
    () =>
      tx(
        '选择一列，按有效取值统计各类别的频数。图例可显示计数、百分比或两者。自定义标签要与有效类别一一对应，数值按升序，文本按中文自然顺序。{0}',
        'Choose a column to count its observed categories. Show counts, percentages or both. Enter one label per category in the order shown.{0}',
        plotActions(),
      ),
  ],
  [
    PLOTS_SUB_PAGES_LABELS.QQ_PLOT,
    () =>
      tx(
        '选择两个不同的数值列，或将其中一轴设为「标准正态分布」。至少需要两条完整记录。可选择是否标准化，并将取点数设为 4 至 1000。{0}',
        'Select two numeric columns or compare one to the standard normal distribution. Use at least two complete rows. Choose 4–1,000 points and optional standardization.{0}',
        plotActions(),
      ),
  ],
])

export const nav_to_plots_view = defineTool(
  Funcs.NAV_TO_PLOTS_VIEW,
  '打开绘图页面',
  '仅导航到绘图方法并返回操作说明。',
  nav_to_plots_view_type,
)
