[统计方法](statistics.md) · [使用手册](README.md)

# 统计方法与练习参数

在数据页打开「选择示例数据」，按下列数据集和变量练习。统计练习是 240 行模拟数据，包含三个年级、两个组别、三个测量时间点和两组自评题。练习仅用来了解操作，不能作为真实研究证据。达标以 1 表示，0 表示未达标。量表题的取值为 1 至 5，动机和效能分别是对应四题的均分。

下列 48 项按菜单顺序排列。各项给出使用场景、数据形态、计算方式、分析记录中的稳定编号和助手工具参数。参数中的变量名与示例表头对应。自助法次数供练习，正式研究要根据估计精度决定。涉及 webR 的计算见[数据保存与隐私](data.md#数据保存和隐私)。

## 描述与频数

### 描述统计

均值、标准差、分位数等。每列一个数值变量，也可按组描述。TypeScript。

`DESCRIPTION` · [统计练习](../public/practice.csv) · `{"variables":["动机","效能","投入"],"statistic":["count","mean","std","min","max"]}`

### 频数与 χ² 拟合优度检验

类别占比与预期分布。单个分类变量，原始数据或汇总频数。TypeScript。

`FREQUENCY` · [统计练习](../public/practice.csv) · `{"variable":"年级","kind":"uniform"}`

### 交叉表与 χ² 独立性检验

列联表、Fisher 精确检验与效应量。两列分类变量，可另选频数列。TypeScript。

`CROSS_TAB` · [统计练习](../public/practice.csv) · `{"row":"组别","column":"再次达标"}`

### McNemar 配对检验

两次二分类测量的变化。每人一行，两列二分类结果。webR · stats。

`MCNEMAR` · [统计练习](../public/practice.csv) · `{"variables":["首次达标","再次达标"]}`

## t 检验

### 单样本T检验

将样本均值与指定值比较。一列数值和一个检验值。TypeScript。

`ONE_SAMPLE_T_TEST` · [统计练习](../public/practice.csv) · `{"alpha":0.05,"alternative":"two.sided","expect":65,"variable":"前测"}`

### 独立样本T检验

比较两个独立组的均值。两独立组，一列数值与一列组别。TypeScript。

`TWO_SAMPLE_T_TEST` · [统计练习](../public/practice.csv) · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"后测","groupVar":"组别"}`

### 配对样本T检验

比较同一批被试的两次测量。两次测量并列，每人一行。TypeScript。

`PEER_SAMPLE_T_TEST` · [统计练习](../public/practice.csv) · `{"alpha":0.05,"alternative":"two.sided","expect":0,"variable1":"后测","variable2":"前测"}`

### 不等方差T检验 (Welch's T Test)

比较方差不等的两个独立组。两独立组，一列数值与一列组别。TypeScript。

`WELCH_T_TEST` · [统计练习](../public/practice.csv) · `{"alpha":0.05,"alternative":"two.sided","expect":0,"dataVar":"后测","groupVar":"组别"}`

## 方差分析

### 单因素方差分析

一个组间因素，比较多组均值。一个组间因素，一列数值结果。TypeScript。

`ONE_WAY_ANOVA` · [统计练习](../public/practice.csv) · `{"value":"后测","group":"年级","method":["Tukey"]}`

### Welch 单因素方差分析

独立组方差不齐，Games–Howell 比较。一个组间因素，一列数值结果。webR · stats。

`WELCH_ANOVA` · [统计练习](../public/practice.csv) · `{"value":"后测","group":"年级"}`

### 重复测量方差分析

同一批被试的多次测量。宽表，每人一行，测量按顺序分列。TypeScript，三次及以上测量另用 webR · stats。

`PEER_ANOVA` · [统计练习](../public/practice.csv) · `{"value":["前测","中测","后测"]}`

### 两因素方差分析

两个组间因素与交互作用。两列组间因素，一列数值结果。webR · stats。

`TWO_WAY_ANOVA` · [统计练习](../public/practice.csv) · `{"value":"后测","factorA":"年级","factorB":"组别"}`

### 混合设计方差分析

组别 × 时间，比较各组变化。宽表，一列组别与多次测量。webR · stats。

`MIXED_ANOVA` · [统计练习](../public/practice.csv) · `{"variables":["前测","中测","后测"],"group":"组别"}`

## 协方差与多元

### 协方差分析 (ANCOVA)

控制前测等协变量后比较均值。分组、连续结果与数值协变量。webR · stats。

`ANCOVA` · [统计练习](../public/practice.csv) · `{"value":"后测","group":"组别","controls":["前测"]}`

### 多元方差分析 (MANOVA)

比较多个因变量，可加协变量。一列分组与多个连续结果。webR · stats。

`MANOVA` · [统计练习](../public/practice.csv) · `{"variables":["后测","投入"],"group":"组别"}`

## 秩检验

### Mann–Whitney U 检验

两个独立样本的秩和检验。两独立组与一列有序数值。webR · stats。

`MANN_WHITNEY` · [统计练习](../public/practice.csv) · `{"value":"后测","group":"组别"}`

### Wilcoxon 符号秩检验

两个配对样本的差值。同一对象的两列数值。webR · stats。

`WILCOXON` · [统计练习](../public/practice.csv) · `{"variables":["前测","后测"]}`

### Kruskal–Wallis H 检验

三个及以上独立样本。至少三组与一列有序数值。webR · stats。

`KRUSKAL_WALLIS` · [统计练习](../public/practice.csv) · `{"value":"后测","group":"年级"}`

### Friedman 检验

三次及以上配对测量。同一对象的三列或更多次测量。webR · stats。

`FRIEDMAN` · [统计练习](../public/practice.csv) · `{"variables":["前测","中测","后测"]}`

## 前提检验

### Shapiro–Wilk 正态性检验

按列或按组检验正态性。按列或按组，每组 3 至 5000 个有效数值。webR · stats。

`SHAPIRO` · [统计练习](../public/practice.csv) · `{"variables":["前测","后测"]}`

### 单样本 KS 检验 (正态分布检验)

使用 Lilliefors 校正。按列或按组，至少五个有效数值。TypeScript。

`KOLMOGOROV_SMIRNOV_TEST` · [统计练习](../public/practice.csv) · `{"variables":["前测","后测"]}`

### 峰度和偏度检验 (正态分布检验)

检验分布的峰度与偏度。按列或按组，至少四个有效数值。TypeScript。

`KURTOSIS_SKEWNESS` · [统计练习](../public/practice.csv) · `{"variables":["前测","后测"]}`

### Levene 检验 (方差齐性检验)

按均值或中位数比较方差。独立组的数值与组别，或多列独立样本。TypeScript。

`LEVENE_TEST` · [统计练习](../public/practice.csv) · `{"dataVar":"后测","groupVar":"组别","center":"median"}`

## 相关分析

### Pearson 相关检验

数值变量间的线性关联。同一批对象的多列数值。TypeScript。

`PEARSON_CORRELATION_TEST` · [统计练习](../public/practice.csv) · `{"variables":["动机","效能","投入"],"alpha":0.05,"correction":"holm"}`

### Spearman 等级相关

按秩计算单调关联。同一批对象的多列有序数值。TypeScript。

`SPEARMAN` · [统计练习](../public/practice.csv) · `{"variables":["动机","效能","投入"],"correction":"holm"}`

### 偏相关矩阵

控制相同协变量后的 Pearson 相关。多列数值与独立的控制变量。webR · stats。

`PARTIAL_CORRELATION` · [统计练习](../public/practice.csv) · `{"variables":["动机","效能","投入"],"controls":["前测"]}`

### 相关系数差异检验

比较两独立组的 Pearson 相关。两列数值与两组分类变量。TypeScript。

`CORRELATION_DIFFERENCE` · [统计练习](../public/practice.csv) · `{"x":"动机","y":"投入","group":"组别"}`

## 回归与预测

### Logistic 回归

二元、有序或多项分类结果。分类因变量和预测变量。webR · stats，有序和多项另用 MASS 和 nnet。

`LOGISTIC` · [统计练习](../public/practice.csv) · `{"y":"再次达标","x":["前测","动机"],"event":"1"}`

### ROC 曲线分析

AUC、敏感度、特异度与阈值。二分类结果与连续分数。TypeScript。

`ROC` · [统计练习](../public/practice.csv) · `{"y":"再次达标","score":"中测","event":"1"}`

### 一元线性回归

用一个自变量预测结果。两列数值，区分预测和结果。TypeScript。

`ONE_LINEAR_REGRESSION` · [统计练习](../public/practice.csv) · `{"independent_var":"前测","dependent_var":"后测"}`

### 多元线性回归

同时、逐个或逐步纳入自变量。多列数值预测一个连续结果。TypeScript。

`MULTI_LINEAR_REGRESSION` · [统计练习](../public/practice.csv) · `{"x":["前测","动机","效能"],"y":"后测","method":"standard"}`

### 分块回归

按块纳入自变量，比较 ΔR²。按理论顺序分块，多列预测同一结果。TypeScript。

`BLOCK_REGRESSION` · [统计练习](../public/practice.csv) · `{"blocks":[["前测"],["动机","效能"]],"y":"后测"}`

## 中介与调节

### 简单中介效应检验

一个中介变量，Bootstrap 区间。三个不同数值变量 X、M、Y。TypeScript · Worker。

`SIMPLE_MEDIATOR_TEST` · [统计练习](../public/practice.csv) · `{"x":"支持","m":"动机","y":"投入","B":1000,"seed":2026}`

### 多重中介分析

并行、链式、协变量与组间差异。数值型 X、多个中介与 Y。webR · lavaan。

`MULTIPLE_MEDIATION` · [统计练习](../public/practice.csv) · `{"x":"支持","mediators":["动机","效能"],"model":"parallel","y":"投入","B":1000,"seed":2026}`

### 调节效应分析

交互图、简单斜率和显著区间。数值型 X、Y，连续或二分类 W。TypeScript。

`MODERATION` · [统计练习](../public/practice.csv) · `{"x":"动机","w":"支持","y":"投入","kind":"continuous"}`

### 有调节的中介分析

条件间接效应与调节中介指数。数值型 X、M、Y，连续或二分类 W。webR · stats。

`MODERATED_MEDIATION` · [统计练习](../public/practice.csv) · `{"x":"支持","m":"动机","y":"投入","w":"效能","stage":"first","B":1000,"seed":2026}`

## 多层与追踪

### 多层线性模型 (HLM)

学生、班级等二层嵌套数据。每行一个一级观测，另列二级单位 ID。webR · nlme。

`MULTILEVEL_MODEL` · [多层与追踪](../public/mixed.csv) · `{"cluster":"被试","within":["投入"],"y":"表现"}`

### 线性混合效应模型 (LMM)

比较长表中不同组的变化轨迹。长表，每行一次测量，含 ID、时间和结果。webR · nlme。

`LINEAR_MIXED_MODEL` · [多层与追踪](../public/mixed.csv) · `{"subject":"被试","time":"时间","group":"组别","reference":"对照组","y":"表现"}`

## 评分一致性

### 组内相关系数 (ICC)

连续评分的绝对一致性与相对一致性。每行一名对象，每位评分者一列数值。webR · psych。

`ICC` · [统计练习](../public/practice.csv) · `{"variables":["评分甲","评分乙"]}`

### Cohen’s Kappa

两位评分者的分类一致性。每行一名对象，两列分类评分。TypeScript。

`KAPPA` · [统计练习](../public/practice.csv) · `{"variables":["分类甲","分类乙"]}`

## 信度分析

### 量表项目分析

题总相关、删除后 α 与区分度。同一分量表每题一列，统一计分范围。TypeScript。

`ITEM_ANALYSIS` · [统计练习](../public/practice.csv) · `{"variables":["动机1","动机2","动机3","动机4"],"lower":1,"upper":5}`

### 重测或复本信度

比较两次测验或两份复本。同一批对象的两列测验分数。TypeScript。

`CORR_RELIABILITY` · [统计练习](../public/practice.csv) · `{"variables":["前测","后测"]}`

### 分半信度

比较两半题目的得分。同一量表等长且不重叠的两组题目。TypeScript。

`HALF_RELIABILITY` · [统计练习](../public/practice.csv) · `{"variablesA":["动机1","动机3"],"variablesB":["动机2","动机4"]}`

### 同质性信度

内部一致性，α 与 ω 系数。同一分量表，每题一列。TypeScript，ω 另用 webR · psych。

`HOMO_RELIABILITY` · [统计练习](../public/practice.csv) · `{"variables":["动机1","动机2","动机3","动机4"]}`

## 因素与结构

### 探索性因素分析 (EFA)

KMO、平行分析、旋转与载荷。同一批对象的至少三列题项。webR · psych。

`EFA` · [统计练习](../public/practice.csv) · `{"variables":["动机1","动机2","动机3","动机4","效能1","效能2","效能3","效能4"],"factors":2,"seed":2026}`

### 验证性因素分析 (CFA)

测量等价性、组合信度与潜均值。按理论因子指定题项，每题一列。webR · lavaan，多组有序题另用 semTools。

`CFA` · [统计练习](../public/practice.csv) · `{"factors":[{"name":"F1","items":["动机1","动机2","动机3","动机4"]},{"name":"F2","items":["效能1","效能2","效能3","效能4"]}]}`

### 路径与结构方程模型 (SEM)

观测或潜变量路径与多组比较。每行一个对象，按方程指定预测和结果。webR · lavaan。

`STRUCTURAL_EQUATION_MODEL` · [统计练习](../public/practice.csv) · `{"equations":[{"outcome":"动机","predictors":["支持"]},{"outcome":"投入","predictors":["动机","支持"]}]}`

### 潜在剖面分析 (LPA)

从多个连续指标识别不同剖面。每人一行，至少两列连续指标。TypeScript · Worker。

`LATENT_PROFILE` · [潜在剖面](../public/profiles.csv) · `{"variables":["动机","效能"]}`
