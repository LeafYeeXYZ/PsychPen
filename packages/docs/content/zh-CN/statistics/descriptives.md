# 描述统计与频数分析

频数、精确二项检验、两独立样本比例检验、交叉表和信号检测论均支持汇总数据。逐条记录时留空频数列，汇总数据以非负整数指定每行代表的观测次数。

## 描述统计

「被试内变量」逐列汇总多个数值变量。「被试间变量」按一个分类变量分组，分别汇总同一数值变量。分组时，所有统计量均在组内计算。

| 统计量               | 计算方式                                               |
| -------------------- | ------------------------------------------------------ |
| 均值置信区间         | 基于 t 分布，默认置信水平为 95%                        |
| 绝对离差中位数 (MAD) | 取各观测与中位数之差的绝对值的中位数，不乘缩放系数     |
| 变异系数 (CV)        | 样本标准差除以均值，仅在均值为正时计算，适用于等比变量 |
| 偏度与超额峰度       | 根据标准化中心矩计算，正态分布的超额峰度为 0           |
| 百分位数             | 给定百分比求分数，位置介于两个观测之间时线性插值       |
| 百分等级             | 给定分数求不高于该分数的观测占比                       |

[API · `describe`](https://psychpen.leaf.place/docs/zh-CN/api/functions/descriptive.describe/) · [API · `extendedDescriptives`](https://psychpen.leaf.place/docs/zh-CN/api/functions/descriptive.extendedDescriptives/)

## 频数与 χ² 拟合优度检验

汇总一个分类变量的频数和百分比。χ² 拟合优度检验可比较各类别比例是否相等，或按正权重指定理论比例。若理论比例为 1∶2∶1，输入 1、2、1，即使某类别的观测频数为 0 也要列出。

Pearson 残差的平方表示各类别对 χ² 的贡献，效应量为 Cohen’s w。

[API · `frequencies`](https://psychpen.leaf.place/docs/zh-CN/api/functions/categorical.frequencies/) · [API · `goodnessOfFit`](https://psychpen.leaf.place/docs/zh-CN/api/functions/categorical.goodnessOfFit/)

## 精确二项检验

检验二分类目标事件的比例。目标事件使用原始编码，即使本次未出现也可指定。例如，检验通过率是否高于 60% 时，目标事件为“通过”的编码，假设比例为 0.6，方向为右尾。

[双侧精确检验](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/binom.test.html)累加原假设下概率不大于观测结果的所有结果的概率。Clopper–Pearson 双侧置信区间采用等尾法，两者在临界值附近可能给出不同判断。

[API · `binomialTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.binomialTest/)

## 两独立样本比例检验

比较两个独立组中同一事件的发生比例。比例差按第一组减第二组计算，0.08 表示第一组高 8 个百分点。[等比例检验](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/prop.test.html)默认启用 Yates 连续性校正。

期望频数较小时可用交叉表中的 Fisher 精确检验。配对数据用 [McNemar 检验](#mcnemar-配对检验)。

[API · `twoProportionTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.twoProportionTest/)

## 交叉表与 χ² 独立性检验

以组别为行、是否通过为列时，行百分比即为各组的通过率和未通过率。独立性检验使用未经连续性校正的 Pearson χ²，效应量为 Cramér’s V。

2 × 2 表另给出双侧 Fisher 精确检验和有方向的 φ。反转行或列的顺序会改变 φ 的符号。四格频数都大于零时，另报告样本优势比和 Wald 置信区间。

[API · `chiSquare`](https://psychpen.leaf.place/docs/zh-CN/api/functions/categorical.chiSquare/)

## 信号检测论

指定「有信号」和回答「有」的编码，每组须同时有信号和噪声试次。击中率、漏报率、虚报率和正确拒绝率始终按原始频数报告。

计算辨别力 d′、判断标准 c 和似然比 β 时，默认将 0 和 1 分别[校正](https://doi.org/10.3758/BF03203619)为 0.5/N 和 1 − 0.5/N，N 为相应的信号或噪声试次数。对数线性校正给四格频数各加 0.5。不校正时，出现极端比例则三项指标均无定义。

[API · `signalDetection`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.signalDetection/)

## Cochran Q 检验

比较同一批被试在三个及以上时点的目标事件比例。每人一行，每个时点一列，各列使用相同的二分类编码。仅纳入所有时点都有记录的被试。两两比较可用 McNemar 检验并校正多重比较。

[API · `cochranQ`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.cochranQ/)

## McNemar 配对检验

两次配对测量各占一列，使用相同的二分类编码。检验比较两个方向的变化人数，如从“未通过”到“通过”与从“通过”到“未通过”。

报告同时给出连续性校正后的 χ² 和双侧精确二项检验。所有配对均一致时，无不一致配对可供检验。

[API · `mcnemar`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.mcnemar/)
