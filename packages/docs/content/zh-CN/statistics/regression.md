# 相关与回归分析

## 相关分析

相关矩阵至少需要两个数值变量。默认整行删除，所有变量对使用同一批完整记录。选择成对删除时，每对变量的有效样本量可能不同，偏相关还要求控制变量完整。

Pearson、Spearman 和 Kendall τ-b 的双侧 p 值默认不校正，可选 Holm、Bonferroni 或 Benjamini–Hochberg（BH）校正。置信区间对应单对变量。

### Pearson 相关检验

Pearson r 衡量线性关联，检验至少需要三条完整记录。默认双侧检验的原假设为总体相关系数等于零，至少四条且 |r| < 1 时提供 Fisher z 置信区间。[置换检验](tests.md#置换检验)打乱其中一列以检验独立性。[散点图](../plots.md#散点图)可显示曲线关系或影响较大的观测。

[API · `pearson`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.pearson/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationPairs/) · [API · `correlationPermutationTest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.correlationPermutationTest/)

### 点二列相关

点二列相关等于数值变量与按 0、1 编码的二分类变量之间的 Pearson 相关。例如，考试得分与是否参加辅导的相关为正，表示编码为 1 的组均分较高。反转编码会改变相关的符号。报告列出编码、人数及组均值，至少需要三对完整观测，四对起提供 Fisher z 置信区间。

[API · `pointBiserial`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.pointBiserial/)

### φ 系数

两个二分类变量各占一列，每行一个观测。φ 为正表示两个 1 同时出现的比例高于独立时的预期。反转其中一列的编码会改变符号。

报告给出 2 × 2 表、未经连续性校正的 Pearson χ² 和双侧 Fisher 精确检验。期望频数较小时可采用后者。汇总频数使用[交叉表](descriptives.md)。

[API · `phiCorrelation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.phiCorrelation/)

### Spearman 等级相关

Spearman ρ 衡量单调关联，按数值大小编秩，并列取平均秩。至少需要三条完整记录。无并列且样本量不超过 9 时，枚举秩的排列计算精确双侧 p 值，其他情况采用 t 近似。

[API · `spearman`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.spearman/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationPairs/)

### Kendall τ-b 等级相关

τ-b 根据一致对和不一致对的数量衡量排序关联，并校正并列。正值表示两列的排序倾向一致。无并列且完整记录少于 50 条时，采用精确双侧检验，其他情况采用并列校正的正态近似。参见 [R: cor.test](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/cor.test.html)。

[API · `kendall`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.kendall/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationPairs/)

### 偏相关矩阵

偏相关为各变量分别对同一组控制变量做线性回归后，残差之间的 Pearson 相关。至少需要两个待分析变量和一个数值控制变量。分类控制变量需先[转换为虚拟变量](../variables.md#虚拟编码)。控制变量完全共线或任一变量的残差无变异时，无法估计偏相关。

n 条完整记录、k 个控制变量对应的检验自由度为 n − k − 2。双侧 p 值默认采用 Holm 校正，也可选 Bonferroni、BH 或不校正。单对变量的 95% 置信区间采用 Fisher z 近似，自由度为 1 或 |r| = 1 时省略。

[API · `partialCorrelation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.partialCorrelation/) · [API · `correlationPairs`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationPairs/)

### 相关系数差异检验

对两个独立组的 Pearson 相关系数做 Fisher z 检验。输入两列数值和一列组别，每组至少四对完整观测，且 |r| < 1。报告中的相关系数差为第一组减第二组。

[API · `compareCorrelations`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.compareCorrelations/)

比较同一样本的两个 Pearson 相关系数时，只用所选变量均完整的记录，差值为第一个系数减去第二个。共享一个变量时用 [Williams t 检验](https://rdrr.io/cran/cocor/man/cocor.dep.groups.overlap.html)（至少 4 条），无共享变量时用 [Dunn–Clark z 检验](https://rdrr.io/cran/cocor/man/cocor.dep.groups.nonoverlap.html)（至少 5 条，大样本近似）。

[API · `compareDependentCorrelations`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.compareDependentCorrelations/)

## 回归与预测

### 一元线性回归

以普通最小二乘法估计 Y = b₀ + b₁X。X 和 Y 须为不同的数值列且均有变异，至少需要三条完整记录。报告中的回归方程比系数表保留更多精度，适合预测。完全拟合时仍提供方程和拟合优度，并标明无法可靠估计的显著性检验。

[API · `linearRegression`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.linearRegression/)

### 多元线性回归

k 个候选自变量至少需要 k + 2 条完整记录。各方法的区别在于自变量进入模型的方式。

- **标准回归**默认同时纳入所有自变量，系数表示控制其余自变量后的效应。
- **逐步回归**支持向前选择、向后剔除和双向选择，纳入与剔除的 p 值阈值均为 .05。
- **序列回归**按指定顺序逐个加入自变量。每步的 ΔR² 取决于此前已进入模型的变量。

最终模型报告系数区间、标准化系数、偏相关、半偏相关、容忍度和 VIF。残差图以拟合值为横轴、原始残差为纵轴。时间戳等数值较大的自变量可能在方程中以中心化形式出现，预测时需保留减去均值的运算。

[API · `linearRegression`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.linearRegression/) · [API · `stepwiseRegression`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.stepwiseRegression/)

### 分块回归

按块依次加入自变量，各块互不重复。所有步骤使用同一批完整观测，保留之前各块的自变量。例如，预测期末成绩时，第一块纳入前测成绩和年龄，第二块加入学习动机和投入度。第二步的 ΔR² 和增量 F 检验衡量后两者带来的额外解释量。

第一步与仅含截距的模型比较，之后各步与前一步比较。每步的增量 f² = ΔR² / (1 − 本步 R²)。其 95% 置信区间假定预测变量取值固定。

#### 多元和分块回归的稳健推断与影响点

最终模型提供 HC3 稳健标准误、置信区间和 Cook 距离。影响点序号按筛选后实际参与拟合的完整记录排列，跳过未纳入的行。

[API · `hierarchicalRegression`](https://psychpen.leaf.place/docs/zh-CN/api/functions/regression.hierarchicalRegression/)

### Logistic 回归

因变量为分类变量。预测变量可含多个数值变量和一个分类变量，后者默认以首个水平为参照。网页按完整记录确定水平，数值从小到大，文本按中文排序，其中的数字按数值大小排序。稀疏类别或完全分离可能导致估计不稳定。

- **二元**默认以排序后的第二个水平为目标事件。用 `logisticRegression` 指定 `levels` 时，将目标事件放在第二位。报告优势比及区间，并给出数值预测变量取均值、分类变量取参照水平时的事件概率。样本内分类以预测概率 ≥ .5 判为事件。
- **有序**适用于按递增数值编码的 3 至 20 个等级。累积 logit 比例优势模型的正系数表示更倾向于较高等级，阈值对应相邻等级的分界。
- **多项**适用于 3 至 20 个无序类别。以第一个有效类别为基准，报告其余各类别的相对风险比。整体似然比检验与仅含截距的模型比较。K 个类别、p 列预测变量（含虚拟变量，不含截距）对应的自由度为 (K − 1) × p。

[API · `logisticRegression`](https://psychpen.leaf.place/docs/zh-CN/api/functions/logistic.logisticRegression/)

### ROC 曲线分析

输入二分类结果、目标事件和预测得分，每类至少两条记录。默认高分表示阳性，也可指定低分为阳性。得分等于阈值时计为阳性。

计算 AUC 时，阳性与阴性得分相同的配对计为 0.5。报告给出 DeLong 标准误、近似 95% 置信区间，以及 Youden 指数（敏感度 + 特异度 − 1）最大处和指定阈值处的敏感度与特异度。样本内选出的阈值需用独立数据验证。

[API · `roc`](https://psychpen.leaf.place/docs/zh-CN/api/functions/logistic.roc/)
