# 假设检验

## 前提检验

正态性检验可逐列分析多个数值变量，或按组分析一个数值变量。各样本须有变异。分布形态可通过[直方图或 Q–Q 图](../plots.md#分布图)查看。

### Shapiro–Wilk 正态性检验

每列或每组需要 3 至 5,000 个有效观测值。样本量为 3 时，W 统计量的 p 值为精确概率，样本量更大时采用[近似概率](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/shapiro.test.html)。

[API · `shapiroWilk`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.shapiroWilk/)

### 单样本 KS 检验

以样本均值和标准差估计正态分布参数，采用 Lilliefors 校正。每列或每组至少需要 5 个有效观测值。p 值的近似方法与 [nortest::lillie.test](https://rdrr.io/cran/nortest/man/lillie.test.html) 一致。

[API · `kolmogorovSmirnov`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.kolmogorovSmirnov/)

### 峰度和偏度检验

分别用双侧 z 检验判断超额峰度和偏度是否为 0。每列或每组至少需要 4 个有效观测值。

[API · `skewnessTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.skewnessTest/) · [API · `kurtosisTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.kurtosisTest/)

### Levene 检验

比较两个及以上独立样本的方差，以各组均值或中位数为中心计算绝对离差。可为每个样本单列数据，也可用一个数值列和一个分组列。每组至少需要两个有效值。

[API · `levene`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.levene/)

## Z 与方差检验

### 单样本 Z 检验

总体标准差已知时，检验一个数值变量的总体均值是否等于指定值。若用样本估计标准差，采用[单样本 t 检验](#单样本-t-检验)。

[API · `oneSampleZTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.oneSampleZTest/)

### 独立样本 Z 检验

比较两个独立组的均值。按分组列显示的顺序指定两组的总体标准差。均值差为第一组减第二组，假设差值默认为 0。

[API · `independentZTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.independentZTest/)

### 单总体方差 χ² 检验

检验独立观测来自的正态总体是否有指定方差。若目标标准差为 5，假设方差应填 25。区间也以方差为单位。

[API · `varianceTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.varianceTest/)

### 方差比 F 检验

检验两个独立正态总体的方差比。分子为第一组方差，分母为第二组方差，假设比值为 1 时检验方差相等。[F 检验](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/var.test.html)对偏离正态较敏感，也可选用以中位数为中心的 [Levene 检验](#levene-检验)。

[API · `varianceRatioTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.varianceRatioTest/)

## t 检验

默认采用双尾检验。单尾检验的左尾和右尾分别对应小于和大于假设值，p 值与[均值或均值差的区间](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/t.test.html)采用同一方向。

[标准化均值差](../tools.md#效应量计算器)扣除假设值后计算，区间始终为双侧。Welch 检验用合并标准差计算 d，不提供 d 的置信区间。

### 置换检验

在独立样本 t 检验、配对样本 t 检验或 [Pearson 相关检验](regression.md#pearson-相关检验)中选择置换检验。扣除假设均值差后，独立样本要求组别标签可交换，配对样本要求每对内的两次测量可交换。双侧检验比较偏离假设值的绝对大小。

自动模式在排列数不超过 100 万时精确枚举，超过时默认随机置换 9,999 次。[随机置换的 p 值](https://doi.org/10.1007/s11749-017-0571-1)计入原始排列，默认次数下最小为 .0001。

### 单样本 t 检验

检验一个数值变量的总体均值是否等于指定值。至少需要两个有效观测值，样本方差须大于 0。置信区间针对总体均值。

[API · `oneSampleTTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.oneSampleTTest/)

### 独立样本 t 检验

在两组总体方差相等的假设下，采用合并方差估计均值差的标准误。数据包含一个数值列和一个分组列，每组至少两个有效观测值。均值差按第一组减第二组计算。

[API · `independentTTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.independentTTest/) · [API · `independentPermutationTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.independentPermutationTest/)

### 配对样本 t 检验

检验配对差值的均值是否等于指定值。每人一行，两次测量各占一列。至少需要两对完整记录，且差值不能全部相同。

差值按第一列减第二列计算。依次选择后测和前测时，正值表示得分提高。

[API · `pairedTTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.pairedTTest/) · [API · `pairedPermutationTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.pairedPermutationTest/)

### 不等方差 t 检验 (Welch)

允许两个独立组的总体方差不同，分别估计两组方差，采用 Welch–Satterthwaite 近似自由度。数据格式、最低样本量和差值方向与[独立样本 t 检验](#独立样本-t-检验)相同。

[API · `welchTTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/tests.welchTTest/)

## 秩检验

Mann–Whitney 和 Wilcoxon 均支持单尾和双尾检验。并列观测取平均秩，精确检验保留并列秩。秩二列相关为正表示 A 的取值倾向于高于 B。

Kruskal–Wallis 和 Friedman 的两两比较可选 Holm、Bonferroni 或 Benjamini–Hochberg 校正。无法检验的配对显示为「—」，仍计入计划比较总数。

### Mood 中位数检验

比较两个及以上独立组中高于合并样本中位数的比例。使用未经连续性校正的 Pearson χ² 检验。等于中位数的观测默认归入下方，也可归入上方或排除。

[API · `medianTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.medianTest/)

### 双样本 KS 检验

比较两个独立组的分布。双侧 D 为两个经验累积分布函数的最大绝对差。单侧 `greater` 表示第一组累积比例较大，对应得分倾向较低。

两组样本量的乘积小于 10,000 时计算[精确概率](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/ks.test.html)，否则使用渐近近似。大量并列值可能影响近似精度。

[API · `twoSampleKS`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.twoSampleKS/)

### Mann–Whitney U 检验

比较两个独立组，U 按第一组 A 计算。两组人数均少于 50 时，按固定组大小下的秩和分布计算精确 p 值。其他情况采用带连续性校正的正态近似。

[API · `mannWhitney`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ranks.mannWhitney/)

### 符号检验

比较一列观测与固定值，或比较两列配对观测。仅纳入完整记录，零差值单独计数。检验和置信区间针对非零差值中的正号比例，假设比例为 0.5。所有差值为零时无法检验。

[API · `signTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.signTest/)

### Wilcoxon 符号秩检验

配对差值 A − B 保留 12 位有效数字，排除零差值后按绝对值取秩。V 为正差值的秩和。

非零差值少于 50 个时，根据所有正负号组合计算精确 p 值，否则采用带连续性校正的正态近似。与 [R 的 wilcox.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/wilcox.test.html) 对照时，差值舍入规则会影响零值和并列秩。

[API · `wilcoxon`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ranks.wilcoxon/)

### Kruskal–Wallis H 检验

比较三个及以上独立组。[Kruskal–Wallis 检验](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/kruskal.test.html)将各组观测合并排序，效应量为秩 ε²，两两比较采用 Mann–Whitney U 检验。

[API · `kruskalWallis`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ranks.kruskalWallis/)

### Friedman 检验

比较同一批被试的三次及以上测量，每次测量一列。[Friedman 检验](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/friedman.test.html)在每名被试内排序，仅纳入完整记录。效应量为 Kendall’s W，两两比较采用 Wilcoxon 符号秩检验。

若每列是一名评分者、每行是一个评分对象，用 [Kendall 和谐系数 W](reliability.md#kendall-和谐系数-w) 在每名评分者内对对象排序。

[API · `friedman`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ranks.friedman/)
