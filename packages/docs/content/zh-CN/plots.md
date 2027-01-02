# 绘图

## 总览

同一批被试的多次测量选「被试内变量」，每人一行，按横轴顺序排列各测量列。按组比较同一指标选「被试间变量」，使用一列分组和一列数值。

- **分组顺序** 数值按升序排列，文本按中文自然顺序排列。自定义排序时，指定的组排在前面，其余组保持原顺序。
- **误差棒** 可表示指定倍数的样本标准差、一个标准误或均值的 95% 置信区间。区间基于自由度为 n − 1 的 t 分布。只有一个观测值时省略误差棒。
- **图表数据** 列出样本量、统计量和区间端点。图中的点即使重叠，统计量仍使用全部有效观测。

图宽默认 150 mm，可调至 80 至 220 mm。导出格式包括保留文字并内嵌字体的 SVG，以及 300 或 600 dpi 的 PNG。图表也可随[统计报告](reports.md)导出。

切换图形时会保留草稿。修改设置后须重新生成或撤销更改，才能保存或加入报告。数据、筛选或缺失值处理改变后须重新生成。

[API · `meanSummary`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.meanSummary/) · [API · `meanError`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.meanError/)

## 折线图

![分组折线图](../../../../readme/figures/line.png)

### 基础折线图

按时间或条件展示均值、计数、中位数、极值或总和。默认逐时点使用有效观测，某时点没有有效观测时均值线断开。勾选「只纳入各时点均有效的被试」可固定各时点的样本。

### 分组折线图

在测量列之外指定分组列，每组一条线，最多 12 组。各置信区间仅描述一组在一个时点的均值。组间变化趋势的差异可用[混合设计方差分析](statistics/anova.md#混合设计方差分析)中的组别与时间交互作用检验，也可从该分析结果直接生成此图。

### 配对连线图

每人一行，按时间顺序排列 2 至 16 列测量值。只纳入完整记录，指定被试 ID 时还会检查编号是否重复。细线连接个人得分，粗线连接各时点均值。

### 平行折线图

每条线连接一条完整记录在至少两个变量上的取值。各轴独立定标，线段斜率无法反映原始数值的差距。

## 散点图

![基础散点图](../../../../readme/figures/point.png)

### 基础散点图

X、Y 均为数值变量，最多可分 4 组拟合直线、对数曲线、指数曲线或二次曲线。对数拟合要求 X 为正，指数拟合要求 Y 为正。

线性回归每组至少有 3 对观测时，可显示给定 X 时 Y 均值的逐点 95% 置信带。单个新观测的预测区间通常更宽。

[API · `fitTrend`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.fitTrend/)

### 散点图矩阵

展示 2 至 6 个数值变量的两两关系。每格的 X、Y 分别对应所在列和行的变量。所有格共用完整记录，增加变量可能减少样本量。

## 柱状图

![分组柱状图](../../../../readme/figures/bar.png)

### 基础柱状图

比较多列均值，或按组比较一列数值的均值。基线固定为零，柱上可标出均值和标准差。多列比较只纳入各列均完整的记录。

### 分组柱状图

一个分组列对应 1 至 8 个数值列，各组内并排显示各列均值。仅纳入分组和所选测量值均完整的记录。

## 分布图

![小提琴图](../../../../readme/figures/rain.png)

### 基础箱线图

按列或按组展示分布。箱体从第一四分位数延伸到第三四分位数，箱内的线表示中位数。箱须止于距相应箱缘不超过 1.5 倍四分位距的最远观测。叠加原始观测点时，水平偏移量在重复绘图时保持不变。

[API · `boxSummary`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.boxSummary/)

### Q-Q图

将样本分位数与标准正态分位数比较，或比较两列数值的分位数。可分别按样本均值和标准差进行标准化。参考虚线穿过两组分布对应的第一和第三四分位点，两端的系统性偏离反映尾部差异。

[API · `quantilePairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.quantilePairs/)

### 直方图

默认按 Freedman–Diaconis 规则分箱，四分位距为零时改用 Sturges 规则，常数列只分一箱。也可指定箱数或组距，最多 200 箱。各箱左闭右开，末箱包含上界。以密度为纵轴时可叠加高斯核密度曲线。

[API · `histogram`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.histogram/) · [API · `densityCurve`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.densityCurve/)

### 小提琴图

按列或按组估计高斯核密度，每组至少需要两个不同的观测值。各组宽度按本组密度峰值缩放，最大宽度不能用于比较人数。「显示雨云图和观测点」将半边密度曲线、箱线图和原始观测点叠加显示。

[API · `densityCurve`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.densityCurve/)

## 构成图

![李克特分布图](../../../../readme/figures/likert.png)

### 基础饼图

展示一个分类变量的计数、百分比或两者，最多 8 类。扇区从正上方开始，按图例顺序顺时针排列。

### 李克特分布图

各题采用相同的连续整数计分，支持 2 至 9 个等级、最多 32 题，默认 1 至 5 分。百分比以各题的有效回答数为分母。等级数为奇数时，中间选项的条形以零线为中心向两侧展开。

[API · `likertSummary`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.likertSummary/)

## 热图

![相关热图](../../../../readme/figures/corr.png)

### 相关热图

展示 2 至 20 个数值变量的 Pearson 或 Spearman 相关，可选[整行删除](statistics/regression.md#相关分析)（默认）或成对删除。从相关检验结果生成热图时沿用该检验的缺失值处理设置。颜色越深，相关系数的绝对值越大。

星号表示 p < .05。选择 Holm、Bonferroni 或 BH 校正后，按校正后的 p 值标记。绘图和校正均使用未舍入的结果。

[API · `pearson`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.pearson/) · [API · `spearman`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.spearman/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationPairs/) · [API · `adjustPValues`](https://psychpen.leaf.place/docs/zh-CN/api/functions/distributions.adjustPValues/)

### 分组热图

行和列各对应一个分类变量，每格汇总一个数值变量。例如，用年级作行、班级作列，比较各年级各班的平均成绩。横线表示该组合没有有效观测。

## 效应图

![调节效应区间图](../../../../readme/figures/jn.png)

### 森林图

每行一项，包含项目名、估计值、区间下限和上限，最多 40 项。差值的参照值通常为 0，比值通常为 1。图中仅展示输入的估计值和区间，不合并效应量。

一元、多元和分块线性回归结果可直接生成回归系数图，展示非标准化系数和 95% 置信区间，省略截距。

### 调节效应区间图

横轴为连续调节变量 W，纵轴为 X 对 Y 的条件斜率，可加入控制变量。阴影表示逐点 95% 置信区间，其边界与零线的交点对应 Johnson–Neyman 临界值。在 W 的观测范围内，区间不含零的区段表示斜率显著异于零。

[API · `moderation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.moderation/) · [API · `regionsOfSignificance`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.regionsOfSignificance/)
