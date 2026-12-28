[统计方法](statistics.md) · [使用手册](README.md) · [English](en/methods.md)

# 统计方法与练习参数

在数据页点击「打开示例数据」右侧的箭头，选择对应示例。下方列出方法编号和复现分析的参数。使用中文打开示例，列名与本页一致。

「统计练习」含 240 行模拟数据，覆盖三个年级、两个组别和三个时点。达标记 1，未达标记 0。动机和效能分别取对应四题的均分，每题 1 至 5 分。

## 描述与频数

### 描述统计

逐列统计选「被试内变量」，可选多个数值列。分组统计选「被试间变量」，指定一个数值列和一个分组列。选好所需统计量。

[统计练习](../public/practice.csv) · `DESCRIPTION` · `{"variables":["动机","效能","投入"],"statistic":["count","mean","std","min","max"]}`

### 频数与 χ² 拟合优度检验

选择分类变量，逐行数据留空频数列。可只看频数或按等比例、自定义权重做卡方拟合优度检验。

[统计练习](../public/practice.csv) · `FREQUENCY` · `{"variable":"年级","kind":"uniform"}`

### 交叉表与 χ² 独立性检验

选行变量和列变量。汇总数据需另选频数列。2 × 2 表自动输出双侧 Fisher 精确检验。

[统计练习](../public/practice.csv) · `CROSS_TAB` · `{"row":"组别","column":"再次达标"}`

### McNemar 配对检验

选择同一批对象的两列二分类观测，保持编码一致。

[统计练习](../public/practice.csv) · `MCNEMAR` · `{"variables":["首次达标","再次达标"]}`

## t 检验

### 单样本T检验

选择数值列，输入要比较的均值作为检验值，设置检验方向和显著性水平。至少需要两条有效记录。

[统计练习](../public/practice.csv) · `ONE_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":65,"variable":"前测"}`

### 独立样本T检验

选择数值列和分组列。筛选后须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平。

[统计练习](../public/practice.csv) · `TWO_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"后测","groupVar":"组别"}`

### 配对样本T检验

选择同一批被试的两列数值 A 和 B，检验差值 A − B。输入检验值，核对方向和显著性水平。至少需要两对完整记录。

[统计练习](../public/practice.csv) · `PEER_SAMPLE_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"variable1":"后测","variable2":"前测"}`

### 不等方差T检验 (Welch's T Test)

选择数值列和分组列，须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平。Welch 检验不要求两组方差相等。

[统计练习](../public/practice.csv) · `WELCH_T_TEST` · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"后测","groupVar":"组别"}`

## 方差分析

### 单因素方差分析

选择数值型因变量和至少有两个有效组别的分组变量。事后检验可留空或多选。样本量不等时使用 Tukey–Kramer。

[统计练习](../public/practice.csv) · `ONE_WAY_ANOVA` · `{"value":"后测","group":"年级","method":["Tukey"]}`

### Welch 单因素方差分析

选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。

[统计练习](../public/practice.csv) · `WELCH_ANOVA` · `{"value":"后测","group":"年级"}`

### 重复测量方差分析

按测量顺序选择至少两个配对数值列，可选事后检验。至少需要两行完整测量。

[统计练习](../public/practice.csv) · `PEER_ANOVA` · `{"value":["前测","中测","后测"]}`

### 两因素方差分析

选择一个因变量和两个组间因素，确保各组合有观测。查看主效应、交互效应和简单效应。

[统计练习](../public/practice.csv) · `TWO_WAY_ANOVA` · `{"value":"后测","factorA":"年级","factorB":"组别"}`

### 混合设计方差分析

选择组别列，再按时间顺序选择至少两列重复测量，每名被试占一行。

[统计练习](../public/practice.csv) · `MIXED_ANOVA` · `{"variables":["前测","中测","后测"],"group":"组别"}`

## 协方差与多元

### 协方差分析 (ANCOVA)

选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。

[统计练习](../public/practice.csv) · `ANCOVA` · `{"value":"后测","group":"组别","controls":["前测"]}`

### 多元方差分析 (MANOVA)

多个因变量联合检验，加入协变量时拟合 MANCOVA。

[统计练习](../public/practice.csv) · `MANOVA` · `{"variables":["后测","投入"],"group":"组别"}`

## 秩检验

### Mann–Whitney U 检验

选择一个数值列与一个有两组的分类变量，设定检验方向。

[统计练习](../public/practice.csv) · `MANN_WHITNEY` · `{"value":"后测","group":"组别"}`

### Wilcoxon 符号秩检验

按第一项减第二项的顺序选择两列配对数据，设定检验方向。

[统计练习](../public/practice.csv) · `WILCOXON` · `{"variables":["前测","后测"]}`

### Kruskal–Wallis H 检验

选择一个数值列和至少三组的分类变量，设置两两比较校正。

[统计练习](../public/practice.csv) · `KRUSKAL_WALLIS` · `{"value":"后测","group":"年级"}`

### Friedman 检验

按顺序选择同一批被试的至少三列测量，设置两两比较校正。

[统计练习](../public/practice.csv) · `FRIEDMAN` · `{"variables":["前测","中测","后测"]}`

## 前提检验

### Shapiro–Wilk 正态性检验

按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。

[统计练习](../public/practice.csv) · `SHAPIRO` · `{"variables":["前测","后测"]}`

### 单样本 KS 检验 (正态分布检验)

选择数值列，或按组检验一列。每列或每组至少需 5 个有效值且有变异。结果采用 Lilliefors 校正。

[统计练习](../public/practice.csv) · `KOLMOGOROV_SMIRNOV_TEST` · `{"variables":["前测","后测"]}`

### 峰度和偏度检验 (正态分布检验)

选择数值列，或按组检验一列。每列或每组至少需 4 个有效值且有变异。结果包括超额峰度、偏度及对应的 z 值和 p 值。

[统计练习](../public/practice.csv) · `KURTOSIS_SKEWNESS` · `{"variables":["前测","后测"]}`

### Levene 检验 (方差齐性检验)

选择至少两个数值列，或选择一个数值列和一个分组列。每列或每组至少需要两个有效值。选择均值或中位数作为中心，比较方差。

[统计练习](../public/practice.csv) · `LEVENE_TEST` · `{"dataVar":"后测","groupVar":"组别","center":"median"}`

## 相关分析

### Pearson 相关检验

选择至少两个数值列，设置显著性水平。相关矩阵使用所选列均有值的完整记录。检验至少需要三条完整记录，置信区间至少需要四条。

[统计练习](../public/practice.csv) · `PEARSON_CORRELATION_TEST` · `{"variables":["动机","效能","投入"],"alpha":0.05,"correction":"holm"}`

### Spearman 等级相关

选择至少两列按等级顺序编码的数值，查看相关矩阵和双侧检验。

[统计练习](../public/practice.csv) · `SPEARMAN` · `{"variables":["动机","效能","投入"],"correction":"holm"}`

### 偏相关矩阵

选择至少两个相关变量及一组独立的数值控制变量。

[统计练习](../public/practice.csv) · `PARTIAL_CORRELATION` · `{"variables":["动机","效能","投入"],"controls":["前测"]}`

### 相关系数差异检验

选择两个数值变量和一个两组分类变量，比较独立组的相关系数。

[统计练习](../public/practice.csv) · `CORRELATION_DIFFERENCE` · `{"x":"动机","y":"投入","group":"组别"}`

## 回归与预测

### Logistic 回归

选择分类结果和预测变量。二元可指定事件。有序结果按数字升序，多项以首个有效组为参照。

[统计练习](../public/practice.csv) · `LOGISTIC` · `{"y":"再次达标","x":["前测","动机"],"event":"1"}`

### ROC 曲线分析

选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。

[统计练习](../public/practice.csv) · `ROC` · `{"y":"再次达标","score":"中测","event":"1"}`

### 一元线性回归

选择不同的数值列作为自变量 X 和因变量 Y。至少需要三条完整记录，且 X 和 Y 都要有变异。

[统计练习](../public/practice.csv) · `ONE_LINEAR_REGRESSION` · `{"independent_var":"前测","dependent_var":"后测"}`

### 多元线性回归

选择自变量 X 和一个因变量 Y，选好回归方式。标准回归同时纳入所有自变量，序列回归按选择顺序逐个纳入，逐步回归可选向前、向后或双向。

[统计练习](../public/practice.csv) · `MULTI_LINEAR_REGRESSION` · `{"x":["前测","动机","效能"],"y":"后测","method":"standard"}`

### 分块回归

选择因变量，依次添加区块并指定每步新加入的变量。使用箭头调整区块顺序。

[统计练习](../public/practice.csv) · `BLOCK_REGRESSION` · `{"blocks":[["前测"],["动机","效能"]],"y":"后测"}`

## 中介与调节

### 简单中介效应检验

用三个不同的数值列分别指定自变量 X、中介变量 M 和因变量 Y。设置 Bootstrap 抽样次数（100 至 100000，默认 5000）。至少需要四条完整记录。

[统计练习](../public/practice.csv) · `SIMPLE_MEDIATOR_TEST` · `{"x":"支持","m":"动机","y":"投入","B":1000,"seed":2026}`

### 多重中介分析

选择 X、Y 和一个或多个中介变量，链式按选择顺序拟合。可加控制变量和分组变量。

[统计练习](../public/practice.csv) · `MULTIPLE_MEDIATION` · `{"x":"支持","mediators":["动机","效能"],"model":"parallel","y":"投入","B":1000,"seed":2026}`

### 调节效应分析

选择自变量、因变量和调节变量。分类调节可指定参照组，控制变量可选。交互项自动生成。连续 W 可以指定原始量尺探查点，并报告 Johnson–Neyman 区间。

[统计练习](../public/practice.csv) · `MODERATION` · `{"x":"动机","w":"支持","y":"投入","kind":"continuous"}`

### 有调节的中介分析

选择 X、M、Y 和连续或二分类 W。选择第一或第二阶段，设置探查点、Bootstrap 次数和随机种子，检查调节中介指数与区间。

[统计练习](../public/practice.csv) · `MODERATED_MEDIATION` · `{"x":"支持","m":"动机","y":"投入","w":"效能","stage":"first","B":1000,"seed":2026}`

## 多层与追踪

### 多层线性模型 (HLM)

指定二层 ID 和连续因变量即可拟合零模型。可增加组内和组间数值预测、二层分类变量、随机斜率与跨层交互。

[多层与追踪](../public/mixed.csv) · `MULTILEVEL_MODEL` · `{"cluster":"被试","within":["投入"],"y":"表现"}`

### 线性混合效应模型 (LMM)

长表中每行一次测量。指定被试 ID、数值时间与连续结果。可比较时间与组别交互、设置随机斜率和 AR(1) 残差。

[多层与追踪](../public/mixed.csv) · `LINEAR_MIXED_MODEL` · `{"subject":"被试","time":"时间","group":"组别","reference":"对照组","y":"表现"}`

## 评分一致性

### 组内相关系数 (ICC)

选择两列或更多数值评分记录，每行一名对象。

[统计练习](../public/practice.csv) · `ICC` · `{"variables":["评分甲","评分乙"]}`

### Cohen’s Kappa

选择两个分类评分列，加权需有序数值编码。

[统计练习](../public/practice.csv) · `KAPPA` · `{"variables":["分类甲","分类乙"]}`

## 信度分析

### 量表项目分析

一次选择一个分量表，指定计分上下限和未处理的反向题。

[统计练习](../public/practice.csv) · `ITEM_ANALYSIS` · `{"variables":["动机1","动机2","动机3","动机4"],"lower":1,"upper":5}`

### 重测或复本信度

选择同一批被试的两次测验得分列或两份复本得分列。可按组分析，每组至少需要两对完整记录。

[统计练习](../public/practice.csv) · `CORR_RELIABILITY` · `{"variables":["前测","后测"]}`

### 分半信度

两半各选相同数量的题目，题目互不重复。可按组估计修正后的分半信度。

[统计练习](../public/practice.csv) · `HALF_RELIABILITY` · `{"variablesA":["动机1","动机3"],"variablesB":["动机2","动机4"]}`

### 同质性信度

选择至少两道题的得分列，可按组分析。默认只计算 Alpha。如需 Omega，先在「Omega 系数」中选「计算」，按需指定因子数。单维量表可指定 1 个因子。

[统计练习](../public/practice.csv) · `HOMO_RELIABILITY` · `{"variables":["动机1","动机2","动机3","动机4"]}`

## 因素与结构

### 探索性因素分析 (EFA)

选择同一量表的数值题目、题目类型、提取方法和旋转方法。因子数留空使用平行分析，可增加候选模型。

[统计练习](../public/practice.csv) · `EFA` · `{"variables":["动机1","动机2","动机3","动机4","效能1","效能2","效能3","效能4"],"factors":2,"seed":2026}`

### 验证性因素分析 (CFA)

为每个因子命名并指定所属题目，选择估计方法和缺失处理。可查看 CR、AVE、HTMT，比较单因子或做多组测量等价性。强等价模型可比较潜均值。

[统计练习](../public/practice.csv) · `CFA` · `{"factors":[{"name":"F1","items":["动机1","动机2","动机3","动机4"]},{"name":"F2","items":["效能1","效能2","效能3","效能4"]}]}`

### 路径与结构方程模型 (SEM)

用因变量和预测变量列表指定各条回归方程。可先创建潜变量及其指标，或直接拟合观测变量模型。支持残差相关、间接效应、组间路径差异及 ML 重抽样。

[统计练习](../public/practice.csv) · `STRUCTURAL_EQUATION_MODEL` · `{"equations":[{"outcome":"动机","predictors":["支持"]},{"outcome":"投入","predictors":["动机","支持"]}]}`

### 潜在剖面分析 (LPA)

选择至少两项连续指标，比较不同类别数的高斯混合模型。查看类别规模、后验概率、似然重复命中次数和剖面图。

[潜在剖面](../public/profiles.csv) · `LATENT_PROFILE` · `{"variables":["动机","效能"]}`
