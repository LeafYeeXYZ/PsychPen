# 方差分析

同一次分析的总体检验和后续比较使用同一批完整观测。

| 研究设计                         | 选择的方法            | 数据格式                           |
| -------------------------------- | --------------------- | ---------------------------------- |
| 比较不同教学组的成绩             | 单因素或 Welch 单因素 | 成绩列和教学组列                   |
| 同一批学生在三个时点测量         | 重复测量              | 每行一人，每个时点一列             |
| 不同年级、教学组的学生各测一次   | 两因素                | 成绩列、年级列和教学组列           |
| 比较教学组与对照组的前后测变化   | 混合设计              | 组别列和按时间排列的测量列         |
| 年级、组别和教学方式共同影响成绩 | 多因素                | 一个成绩列，每个组间因素一列       |
| 同一批学生在不同任务和时点测量   | 多因素重复测量        | 每个任务与时点组合一列，可加组别列 |
| 控制前测成绩后比较组别           | 协方差                | 后测成绩、组别和前测成绩列         |
| 联合比较多项测验成绩             | 多元方差              | 多个得分列和组别列                 |

组间固定效应的报告给出[效应量](../tools.md#效应量计算器)的 95% 置信区间。

## 单因素方差分析

选择一个数值型因变量和一个至少有两个组别的分组变量。可选 Scheffé、Bonferroni 或 Tukey 事后比较。各组人数不等时，Tukey 比较自动采用 [Tukey–Kramer](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/TukeyHSD.html)。

[API · `oneWayAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.oneWayAnova/)

### 组间对比

组间对比假定方差相等。仅 Dunnett 法校正多重比较。

- **计划比较**按组别顺序输入系数，系数之和须为零且不能全为零。
- **正交对比**还会根据各组样本量检查对比之间的正交性。
- **多项式趋势**默认将 k 组视为等距水平，检验至 k − 1 阶。间距不等时可输入实际水平值。
- **[Dunnett 法](https://doi.org/10.1080/01621459.1955.10501294)** 用各组均值减去指定的对照组均值，报告校正后的 p 值和同时置信区间。

[API · `oneWayContrasts`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.oneWayContrasts/)

## Welch 单因素方差分析

独立组的方差不同时，选择数值型因变量和分组变量，每组至少两条观测，组内须有变异。总体检验采用 Welch 校正，两两比较采用 Games–Howell 法。

两组比较使用等价的 Welch t 检验。三组及以上时，若某一对的自由度小于 2，报告仍列出差值、自由度和 q，该对的校正 p 和区间显示为「—」。

[API · `welchAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.welchAnova/)

## 两因素方差分析

检验两个组间因素 A、B 的主效应及 A × B 交互作用。每个组合都须有观测，且组内须有足够的变异。[简单效应与多重比较](#两因素和混合设计的交互效应与多重比较)的计算方式与混合设计相同。

[API · `twoWayAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.twoWayAnova/)

## 多因素方差分析

每行一名独立被试。选择一个数值型因变量和至少两个组间因素。各组合人数可以不同，每个组合都要有观测，且残差自由度须大于零。完整模型包含所有阶数的交互作用。例如，年级 × 组别 × 教学方式交互作用检验组别与教学方式的交互作用是否随年级而变化。详见[后续检验与交互图](#多因素设计的后续检验与交互图)。

[API · `factorialAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.factorialAnova/)

## 重复测量方差分析

按条件顺序选择至少两列数值。只纳入所有所选条件都有测量值的被试，至少需要两人。可选 Scheffé、Bonferroni 或 Tukey 事后比较。

三个及以上重复条件自动报告 [Mauchly’s test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/mauchly.test.html)、Greenhouse–Geisser（GG）与 Huynh–Feldt（HF）校正。首表为未校正结果。若不满足球形性，优先参考校正后的自由度和 p。样本不足或矩阵奇异时会提示无法检验球形性，仍保留可估计的校正。

末表按每对测量的差值计算标准误，对可以检验的配对做 Holm 校正，与基于公共误差均方的可选事后比较分开。

[API · `repeatedMeasuresAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.repeatedMeasuresAnova/)

## 多因素重复测量方差分析

每人一行，每个组内因素水平组合一列，最后一个因素变化最快。以效价（积极、消极）和时间（前测、后测、追踪）为例，先分配积极条件下的三次测量，再分配消极条件下的三次测量。支持按“积极_前测”等列名自动匹配。

选择组间因素即可分析混合设计。也可只保留一个组内因素，搭配多个组间因素。只纳入所有测量和组别信息都完整的被试。Levene 检验分别检查各测量列在组间组合上的方差齐性。

每个组内效应都有对应的误差项。组内对比维数大于 1 时，分别报告 Mauchly 球形性检验、GG、HF 和下界校正。与组间因素的交互采用对应组内效应的校正系数。校正改变自由度和 p 值，F 值保持不变。

### 多因素设计的后续检验与交互图

两种多因素分析都采用 III 型平方和，对未指定因素的各水平等权平均。在「边际均值与简单效应」中，将 A 设为检验因素，固定 B 和 C，即可检验每个 B × C 组合下 A 的效应。将 A 和 B 同时设为检验因素，固定 C，即可检验 C 各水平下的 A × B 交互作用。两两比较针对检验因素的水平组合。

检验使用完整模型的合并残差。适用时先进行 GG 校正，再对所选效应整体校正。两两比较在每个固定组合内分别校正。可选 Holm（默认）、Bonferroni、Benjamini–Hochberg 或不校正。置信区间均为逐项区间。

在「交互图」中设置横轴、分组线和可选的分面因素。其他因素可固定水平或等权平均。误差线默认显示 95% 置信区间，也可显示标准误或隐藏。

[API · `factorialRepeatedMeasuresAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.factorialRepeatedMeasuresAnova/)

## 混合设计方差分析

选择组间因素，再按时间或条件顺序选择至少两列数值，每组至少两名被试具备完整测量。组别 × 时间交互作用检验各组随时间的变化是否不同。[分组折线图](../plots.md#分组折线图)展示各组的均值变化。

三个及以上测量条件还会报告 Mauchly 球形性检验及 Greenhouse–Geisser 校正。整体检验依据扣除组别效应后的残差，组内简单效应使用该组的校正系数。若球形性不成立，查看校正后的自由度和 p 值。样本量不足或协方差矩阵奇异时，报告会提示无法可靠检验球形性，仍保留可估计的校正。

### 两因素和混合设计的交互效应与多重比较

两因素与混合设计均使用 III 型平方和，主效应对另一因素各水平等权。报告包含 F、自由度、p 和偏 η²。检验交互后，可以固定一个因素的水平，查看另一个因素的简单效应和两两比较。

所有简单效应一起做多重校正，各固定水平内的两两比较分别校正。可选 Holm、Bonferroni 或 Benjamini–Hochberg。差值方向为第一项减第二项。混合设计中同组不同测量按行配对。

[API · `mixedAnova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.mixedAnova/)

## 协方差分析 (ANCOVA)

例如，要在控制前测成绩后比较两个教学组，选后测成绩作因变量、教学组作分组变量、前测成绩作协变量。组别与协变量的联合交互检验用于判断各组斜率是否相同。调整后均值基于共同斜率模型，协变量固定在全部有效样本的均值。斜率不同时重点看交互效应。单一协变量另列交互模型在各组重叠范围两端和中点的比较。若同班学生的观测相关，可考虑[多层线性模型](mixed.md#多层线性模型-hlm)。

[API · `ancova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.ancova/)

## 多元方差分析 (MANOVA)

同时选择至少两个因变量与一个分组列。加入数值协变量即为 MANCOVA，模型假设各组斜率相同。参考 Pillai 等整体组别检验，再看各因变量的 Holm 校正结果。因变量之间不能完全共线。

多元检验按 [R: summary.manova](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/summary.manova.html) 报告 Pillai、Wilks、Hotelling–Lawley 和 Roy。组别自由度为 1 时四项近似 F 相同。多组设计的 Roy 近似 F 为上界。残差自由度须至少等于因变量数，若某项近似 F 的分母自由度仍不足，该项保留原统计量，无法计算的检验结果显示为“—”。

[API · `manova`](https://psychpen.leaf.place/docs/zh-CN/api/functions/anova.manova/)
