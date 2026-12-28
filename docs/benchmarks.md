[项目首页](../README.zh-CN.md) · [API](api.md) · [English](en/benchmarks.md)

# 统计性能与数值一致性

在 21 个公开数据集的 **72 组测试**中，PsychPen 预热后全部用时最短。相对 R 和 webR，中位加速倍数分别为 **19.2 倍**和 **110 倍**。

与 R 对照的 454 项结果中，**372 项（81.94%）相差不超过 10⁻⁸**。**仅 17 项相差超过 10⁻⁶**，14 项为 R 默认设置的精度问题导致，如[下图](#数值一致性)所示。

[逐轮耗时](package-benchmarks.csv) · [R 对照](package-accuracy.csv) · [数据与模型](#数据与模型) · [复核方法](#复核方法)

## 计算速度

下图选取 PsychPen 预热后耗时最长的 8 组分析。每组单独设定刻度，柱子越短，计算越快。柱尾标出单次耗时的中位数和相对 PsychPen 的耗时倍数。

[![PsychPen、R 和 webR 的耗时与相对倍数](../readme/performance.svg)](../readme/performance.svg)

## 数值一致性

绝对差超过 10⁻⁶ 的 17 项结果中，随机斜率模型和有序 Logistic 回归各占 6 项，验证性因子分析占 3 项，多项 Logistic 回归占 2 项。

图中按与 R 默认结果的绝对差从大到小排列。各项保留原统计量的单位，排序时使用未舍入的差值。横轴采用对数刻度，柱子从 10⁻⁶ 起。

> \*：对于随机斜率模型的 6 项结果，以 REML 解析解为准，PsychPen 这 6 项的绝对误差均小于 R 默认设置下的误差。将 R 包 `nlme` 的初始 EM 迭代次数从 25 次增至 100 次后，PsychPen 与 R 的结果绝对差均小于 10⁻¹²。
>
> \*\*：对于 bfi 有序 Logistic 回归的 5 个阈值和 N1 系数，以及 NeuroCog 多项 Logistic 回归的 2 个截距，以 70 位十进制精度独立求得的数值解为准，PsychPen 这 8 项的绝对误差均小于 10⁻¹⁴。将 R 的 `MASS::polr` 和 `nnet::multinom` 默认结果作为初值，再用牛顿法迭代 3 次后，PsychPen 与精修结果的绝对差分别小于 10⁻¹⁴ 和 10⁻¹³。

[![PsychPen 与 R 绝对差超过 10⁻⁶ 的 17 项结果，按差值降序排列](../readme/agreement.svg)](../readme/agreement.svg)

### 验证性因子分析

标准化载荷反映题目与因子的关系，χ² 反映模型与数据的偏离程度。下表的载荷差取每个模型中标准化载荷相差最多的一题。

| CFA · 数据集     |     N | PsychPen χ² |       R χ² |          Δχ² |      载荷差 |         ΔSE |
| ---------------- | ----: | ----------: | ---------: | -----------: | ----------: | ----------: |
| ML · HS1939      |   301 |   85.305522 |  85.305522 | 1.79 × 10⁻¹⁰ | 3.44 × 10⁻⁷ |  1.3 × 10⁻⁷ |
| MLR · HS1939     |   301 |   87.131594 |  87.131603 |  9.52 × 10⁻⁶ | 3.44 × 10⁻⁷ | 2.59 × 10⁻⁷ |
| MLR + FIML · bfi | 2,800 |  322.671337 | 322.671308 |  2.91 × 10⁻⁵ | 7.13 × 10⁻⁸ | 3.05 × 10⁻⁹ |
| WLSMV · bfi      | 2,694 |  547.768009 | 547.768013 |  3.83 × 10⁻⁶ | 2.06 × 10⁻⁹ |           — |

ΔSE 是各题非标准化载荷的标准误之差，取绝对值最大的一项。有序题模型对潜在反应的定标不同，表中只比较标准化载荷和 χ²。

[逐项结果](package-accuracy.csv)保留了 14 项只列原值的结果。HS1939 的两个模型中，PsychPen 估计题目截距，R 的 lavaan 默认省略[均值结构](https://lavaan.ugent.be/tutorial/means.html)，影响 SRMR、AIC 和 BIC。另 8 项是有序题的非标准化载荷及其标准误。

[扩展对照](package-cfa.csv)涵盖 35 组模型，包含上表 4 组。260 个标准化载荷最多相差 **1.04 × 10⁻⁵**，χ² 最多相差 **0.00119**，均出现在 bfi 的 15 题三因子模型中。各模型的样本量和自由度完全一致。

### 混合模型

在 sleepstudy 的随机斜率模型中，PsychPen 和 R 估计的随机截距方差分别为 612.08994 和 612.07951 毫秒²，相差 0.0104 毫秒²，约占 R 估计值的 0.0017%。两边的对数似然相差 1.32 × 10⁻⁹。

18 名被试的测量时间点完全相同，可以直接求出该模型的 REML 解析解。随机截距方差的解析值约为 612.089938662525 毫秒²。PsychPen 的结果与解析值一致到小数点后 12 位。将 R 的初始 EM 迭代次数增至 100 次（`lmeControl(niterEM = 100)`）后，R 也达到相同精度。此时 6 项结果中，PsychPen 与 R 的绝对差最大为 3.41 × 10⁻¹³ 毫秒²，出现在残差方差上。图中仍采用 R 的默认结果。

### 有序 Logistic 回归

在 bfi 的 2,694 份完整记录中，用 N1 和 N2 预测 N5 的 6 个评分等级。独立复核时，直接从各等级概率构建对数似然的得分方程，用 70 位十进制精度求解。在图中这 6 项上，PsychPen 与参考解的最大绝对差为 2.61 × 10⁻¹⁵，R 默认结果与参考解的最大绝对差为 1.13 × 10⁻⁵。

将 R 的 `MASS::polr` 收敛容差设为 `reltol = 1e-12` 后，PsychPen 与 R 这 6 项的最大绝对差降至 1.07 × 10⁻⁷。另以 `MASS::polr` 的默认结果为初值，用牛顿法迭代 3 次，精修结果与 PsychPen 的最大绝对差为 2.33 × 10⁻¹⁵。图中保留 R 的默认结果。

### 多项 Logistic 回归

在 NeuroCog 的 242 条记录中，以对照组为参照，用加工速度和年龄预测组别。以 70 位十进制精度独立求解得分方程，得到两个截距的参考值。

| 截距             | PsychPen 绝对误差 | R 默认设置下的绝对误差 |
| ---------------- | ----------------: | ---------------------: |
| 精神分裂症组     |      7.59 × 10⁻¹⁶ |            7.02 × 10⁻⁶ |
| 分裂情感性障碍组 |      1.05 × 10⁻¹⁵ |            3.73 × 10⁻⁶ |

将 `nnet::multinom` 的收敛容差设为 `reltol = 1e-12` 后，两个截距与 PsychPen 的最大绝对差降至 2.00 × 10⁻⁷。另从默认结果出发，用牛顿法迭代 3 次，最大绝对差降至 2.66 × 10⁻¹⁴。

### 单因子 EFA 和 McDonald’s ω

在 bfi 的 2,694 份完整记录中，N1–N5 的 5 个载荷和 ω 与独立参考解的绝对差均小于 2 × 10⁻¹⁶。复核从原始答题数据计算相关矩阵，全程使用 70 位十进制精度。最大似然法（ML）同时估计载荷和独特性。最小残差法（MINRES）最小化非对角残差平方和，再用共同度计算 ω。

| 统计量                             | PsychPen 绝对误差 | R 默认设置下的绝对误差 |
| ---------------------------------- | ----------------: | ---------------------: |
| EFA 的 ML 载荷（5 项中的最大误差） |      1.53 × 10⁻¹⁶ |            7.67 × 10⁻⁷ |
| McDonald’s ω                       |      2.35 × 10⁻¹⁷ |            8.85 × 10⁻⁸ |

R 端用 `stats::factanal` 拟合 ML 模型，用 `stats::optim` 的 L-BFGS-B 算法拟合 MINRES 模型，均保留默认收敛设置。PsychPen 对单因子内点解尝试一步牛顿校正，在这 5 题上约需 0.8 微秒。平行分析不做校正。

## 全部结果

N 为有效样本量。速度倍数为 R 或 webR 的耗时除以 PsychPen 耗时。ΔR 取每组中 PsychPen 与 R 相差最多的一项，零表示核对的数值完全相同。

每项差值保留原统计量的单位。[逐项结果](package-accuracy.csv)可查到对应的统计量和两边的原值。

| 方法 · 数据集                    |      N | 相对 R | 相对 webR |           ΔR |
| -------------------------------- | -----: | -----: | --------: | -----------: |
| 描述统计 · Vocab                 | 30,351 |  41.8× |      110× | 2.98 × 10⁻¹⁴ |
| 箱线图 · VerbAgg                 |    316 |  26.1× |      171× |            0 |
| 正态 Q–Q 图 · VerbAgg            |    316 |  13.4× |     72.1× |    4 × 10⁻¹⁵ |
| 一维 K-means · Vocab             | 30,351 |  5.96× |     31.8× |            0 |
| 拟合优度 · NeuroCog              |    242 |    22× |      110× | 1.42 × 10⁻¹⁴ |
| 独立性检验 · NeuroCog            |    242 |  58.1× |      311× |    5 × 10⁻¹⁶ |
| Fisher 精确检验 · VerbAgg        |    316 |   296× |     1930× | 2.22 × 10⁻¹⁶ |
| McNemar 检验 · schizophrenia2    |     38 |   342× |     1740× | 3.39 × 10⁻²⁰ |
| 单样本 t 检验 · sat.act          |    687 |  14.3× |      114× | 2.84 × 10⁻¹⁴ |
| 独立样本 t 检验 · NeuroCog       |    242 |  19.5× |      123× | 3.02 × 10⁻¹⁴ |
| 配对 t 检验 · VocabGrowth        |     64 |  22.5× |      140× | 2.22 × 10⁻¹⁶ |
| Welch t 检验 · NeuroCog          |    242 |  21.9× |      153× | 3.02 × 10⁻¹⁴ |
| Mann–Whitney U · NeuroCog        |    242 |  60.3× |      214× | 1.03 × 10⁻¹⁶ |
| Wilcoxon 符号秩 · WordMemory     |     10 |  30.7× |      176× |            0 |
| Kruskal–Wallis · NeuroCog        |    242 |  36.9× |      139× | 1.35 × 10⁻¹³ |
| Friedman 检验 · VocabGrowth      |     64 |   980× |     5720× | 1.43 × 10⁻³⁵ |
| 配对 t 检验样本量 · VocabGrowth  |     64 |  21.7× |      108× | 1.12 × 10⁻¹³ |
| Shapiro–Wilk · sat.act           |    687 |  4.41× |     19.6× | 4.85 × 10⁻²⁷ |
| Lilliefors · sat.act             |    687 |   5.6× |     28.9× | 3.11 × 10⁻¹⁵ |
| 偏度与峰度 · sat.act             |    687 |  7.05× |     56.8× | 1.02 × 10⁻¹³ |
| Levene 检验 · NeuroCog           |    242 |  13.7× |     76.8× | 6.11 × 10⁻¹⁶ |
| 单因素方差分析 · NeuroCog        |    242 |  16.8× |      111× | 1.35 × 10⁻¹³ |
| Welch 方差分析 · NeuroCog        |    242 |  88.1× |      546× | 1.42 × 10⁻¹³ |
| 重复测量方差分析 · VocabGrowth   |     64 |   295× |      993× | 1.56 × 10⁻¹³ |
| 双因素方差分析 · NeuroCog        |    242 |  32.9× |      167× | 1.49 × 10⁻¹³ |
| 双因素方差分析 · MockJury        |    114 |  49.2× |      262× | 4.02 × 10⁻¹⁴ |
| 混合设计方差分析 · anorexia      |     72 |  90.2× |      495× | 3.91 × 10⁻¹⁴ |
| 协方差分析 · anorexia            |     72 |  37.3× |      197× | 2.66 × 10⁻¹⁵ |
| 多元方差分析 · NeuroCog          |    242 |  17.7× |     87.1× | 3.38 × 10⁻¹⁴ |
| 多元方差分析 · AddHealth         |  4,344 |  2.72× |     8.08× | 5.04 × 10⁻¹³ |
| Tukey 事后比较 · Friendly        |     30 |  5.11× |     15.5× | 2.27 × 10⁻¹³ |
| Games–Howell 事后比较 · Friendly |     30 |  3.49× |     6.23× | 5.43 × 10⁻¹¹ |
| Holm 与 BH 校正 · Friendly       |     30 |  48.4× |      338× | 6.94 × 10⁻¹⁶ |
| Pearson 相关 · sat.act           |    687 |    19× |      149× | 3.55 × 10⁻¹⁵ |
| Pearson 相关 · Vocab             | 30,351 |  4.39× |     72.2× |  5.3 × 10⁻¹² |
| Spearman 相关 · sat.act          |    687 |  5.86× |     30.7× | 1.11 × 10⁻⁸⁴ |
| Spearman 相关 · Vocab            | 30,351 |  14.9× |     32.7× | 5.55 × 10⁻¹⁷ |
| 偏相关 · sat.act                 |    687 |  7.24× |     36.9× | 7.11 × 10⁻¹⁵ |
| 独立相关系数比较 · sat.act       |    687 |  11.9× |      109× | 4.73 × 10⁻¹⁴ |
| 一元回归 · Vocab                 | 30,351 |  22.5× |     70.8× | 1.36 × 10⁻¹² |
| 多元线性回归 · sat.act           |    687 |  7.54× |       36× | 1.78 × 10⁻¹⁵ |
| 二次趋势 · StressAnxiety         |    166 |  29.4× |      147× | 4.44 × 10⁻¹⁶ |
| 向前选择 · sat.act               |    687 |  11.6× |     57.1× | 7.11 × 10⁻¹⁵ |
| 分层回归 · sat.act               |    687 |  17.5× |     87.5× | 1.14 × 10⁻¹³ |
| 二元 Logistic · NeuroCog         |    242 |  9.59× |     38.9× | 1.42 × 10⁻¹² |
| 有序 Logistic · bfi              |  2,694 |  14.4× |     47.8× |  1.13 × 10⁻⁵ |
| 多项 Logistic · NeuroCog         |    242 |  3.69× |     8.92× |  7.02 × 10⁻⁶ |
| ROC 曲线 · NeuroCog              |    242 |  21.5× |      168× | 2.22 × 10⁻¹⁵ |
| 随机截距模型 · MathAchieve       |  7,185 |  26.3× |     58.1× | 7.28 × 10⁻¹² |
| 随机斜率模型 · sleepstudy        |    180 |  56.5× |      207× |       0.0104 |
| 简单中介 · NeuroCog              |    242 |  35.5× |      186× | 5.55 × 10⁻¹⁶ |
| 平行中介 · NeuroCog              |    242 |  6.59× |     24.4× | 8.33 × 10⁻¹⁷ |
| 调节分析 · NeuroCog              |    242 |  4.76× |     24.6× | 1.94 × 10⁻¹⁵ |
| 调节中介 · Garcia                |    129 |   6.4× |     24.8× | 2.22 × 10⁻¹⁵ |
| 组内相关系数 · VocabGrowth       |     64 |   127× |      365× | 1.11 × 10⁻¹⁶ |
| 组内相关系数 · sleep_disorder_df |     82 |   150× |      380× | 5.55 × 10⁻¹⁶ |
| Cohen’s κ · schizophrenia2       |     38 |  56.3× |      336× | 5.55 × 10⁻¹⁷ |
| 加权 κ · SexualFun               |     91 |  36.5× |      167× | 2.22 × 10⁻¹⁶ |
| 项目分析 · bfi                   |  2,694 |  2.79× |     84.4× | 1.33 × 10⁻¹⁴ |
| 反向计分与项目分析 · small.msq   |    197 |   7.3× |     64.8× | 2.22 × 10⁻¹⁵ |
| 重测相关 · VocabGrowth           |     64 |  20.6× |      189× | 2.22 × 10⁻¹⁶ |
| 分半信度 · bfi                   |  2,694 |  2.58× |     79.8× | 2.66 × 10⁻¹⁵ |
| Cronbach’s α · bfi               |  2,694 |  1.58× |     71.1× | 1.89 × 10⁻¹⁵ |
| 二分类题 Cronbach’s α · ADHD_df  |    355 |  2.84× |      138× |            0 |
| McDonald’s ω · bfi               |  2,694 |  2.67× |     42.9× |  8.85 × 10⁻⁸ |
| 探索性因子分析 · bfi             |  2,694 |   2.2× |     15.7× |  7.67 × 10⁻⁷ |
| 验证性因子分析（ML） · HS1939    |    301 |  28.4× |      112× |  6.29 × 10⁻⁷ |
| 验证性因子分析（MLR） · HS1939   |    301 |    16× |     60.1× |  9.52 × 10⁻⁶ |
| 缺失数据 CFA（FIML） · bfi       |  2,800 |    36× |      142× |  2.91 × 10⁻⁵ |
| 有序题 CFA（WLSMV） · bfi        |  2,694 |  26.1× |     83.2× |  3.83 × 10⁻⁶ |
| 路径分析 · NeuroCog              |    242 |   261× |     1020× | 8.88 × 10⁻¹⁶ |
| 潜在剖面分析 · NeuroCog          |    242 |  7.24× |     33.8× |  4.83 × 10⁻⁸ |

## 数据与模型

三方按相同的行序读取同一份双精度数据。除全信息最大似然法（FIML）外，按所选变量保留完整记录。配对测量按被试编号对齐。

### 人格与能力

- [psych · bfi](https://vincentarelbundock.github.io/Rdatasets/doc/psych/bfi.html) 取 SAPA 项目中的 IPIP 神经质题 N1–N5。2,800 人中 106 人漏答部分题目。FIML 使用全部记录，其余分析使用 2,694 条完整记录。分半信度比较 N1 + N3 与 N2 + N4。有序 Logistic 回归用 N1、N2 预测 N5。
- [psych · sat.act](https://vincentarelbundock.github.io/Rdatasets/doc/psych/sat.act.html) 保留 700 人中 ACT、SAT 语文和数学、年龄与性别均完整的 687 人。以 20 为 ACT 检验值。偏相关控制年龄和 ACT。回归用两项 SAT 成绩和年龄预测 ACT，分层回归先纳入年龄，向前选择另考虑性别，进入标准为 p < .05。
- [carData · Vocab](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Vocab.html) 使用美国综合社会调查的教育年限和词汇成绩。词汇成绩另分为三组，与 Ckmeans.1d.dp 核对各组人数和中心。
- [heplots · VocabGrowth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/VocabGrowth.html) 使用 64 名学生八至十一年级的词汇成绩。配对检验、重测相关和样本量估计取前两次测量。双侧检验取 α = .05，目标检验力为 .80。
- [lavaan · HolzingerSwineford1939](https://lavaan.ugent.be/tutorial/cfa.html) 在表中简写为 HS1939。301 名学生的 9 项测验按 x1–x3、x4–x6、x7–x9 分为视觉、言语和速度三个相关因素。

### 实验与追踪

- [carData · Friendly](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Friendly.html) 比较三种呈现条件下正确回忆的词数。事后比较用 Tukey HSD 和 Games–Howell，另对三次 Welch 检验做 Holm 和 BH 校正。
- [heplots · MockJury](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/MockJury.html) 用双因素方差分析比较不同外貌条件和案件类型下的建议刑期。
- [Stat2Data · WordMemory](https://vincentarelbundock.github.io/Rdatasets/doc/Stat2Data/WordMemory.html) 取 10 名被试对常见和罕见抽象词的回忆率，剔除一对零差值后做精确 Wilcoxon 符号秩检验。
- [lme4 · VerbAgg](https://vincentarelbundock.github.io/Rdatasets/doc/lme4/VerbAgg.html) 每人只取 S1WantCurse 一题。按性别和二分类作答做 Fisher 精确检验，特质愤怒得分用于箱线图和正态 Q–Q 图。
- [psych · Garcia](https://vincentarelbundock.github.io/Rdatasets/doc/psych/Garcia.html) 用是否抗议（prot2）预测反应恰当性评分（respappr），再预测好感度（liking）。性别歧视知觉（sexism）调节第一段路径。
- [betareg · StressAnxiety](https://vincentarelbundock.github.io/Rdatasets/doc/betareg/StressAnxiety.html) 在数据集提供的变换尺度上，用压力及其平方预测焦虑。
- [lme4 · sleepstudy](https://lme4.github.io/lme4/reference/sleepstudy.html) 使用 18 名被试各 10 天的反应时，共 180 条记录。天数为固定效应，允许随机截距和随机斜率相关。
- [nlme · MathAchieve](https://vincentarelbundock.github.io/Rdatasets/doc/nlme/MathAchieve.html) 用 160 所学校中 7,185 名学生的社会经济地位预测数学成绩，学校有随机截距。两个混合模型都用 REML 拟合零模型和目标模型。

### 认知与临床研究

- [heplots · AddHealth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/AddHealth.html) 比较七至十二年级学生情绪低落和难以放松的频率，多元检验取 Pillai 迹。
- [heplots · NeuroCog](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/NeuroCog.html) 按诊断组比较加工速度。两组检验和 ROC 曲线将两个患者组合并，对照组编码为 1。Logistic 回归以速度和年龄为预测变量。中介及路径分析依次使用速度、注意和记忆，言语成绩作为第二个中介或调节变量。潜在剖面分析使用这四个标准化指标，拟合两类等方差、类内协方差为零的模型，各用 5 个起点。
- [MASS · anorexia](https://vincentarelbundock.github.io/Rdatasets/doc/MASS/anorexia.html) 比较三个治疗组的前后测体重。协方差分析以基线体重为协变量。
- [HSAUR · schizophrenia2](https://vincentarelbundock.github.io/Rdatasets/doc/HSAUR/schizophrenia2.html) 取 44 人中基线和第 10 个月均记录思维障碍状态的 38 人，核对 McNemar 检验和 Cohen’s κ。

### 计分与信度

- [psych · small.msq](https://vincentarelbundock.github.io/Rdatasets/doc/psych/small.msq.html) 取 6 道情绪题，将 calm、relaxed 和 at.ease 反向计分。区分度比较总分最高和最低的各 27%，切点并列者平分权重。
- [NeuroDataSets · ADHD_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/ADHD_df.html) 用 355 名儿童的 18 道二分类题计算 Cronbach’s α。
- [NeuroDataSets · sleep_disorder_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/sleep_disorder_df.html) 用人工、自动和半自动三种方式测得的入睡潜伏期，核对 6 种组内相关系数（ICC）。
- [vcd · SexualFun](https://vincentarelbundock.github.io/Rdatasets/doc/vcd/SexualFun.html) 用 91 对夫妻的四级作答频数表计算线性和二次加权 κ。N 为配对数。

## 复核方法

### 计时

Apple M3，macOS 27.3.1，arm64。PsychPen 和 webR 0.6.1 在 Node.js 26.15.1 中运行。R 4.6.2 使用 lavaan 0.7-4，webR 的 R 4.6.0 使用 lavaan 0.7-3。两端均用 nlme 3.1-171、nortest 1.0-4、MASS 7.3-66、nnet 7.3-21 和 Ckmeans.1d.dp 4.3.6。

每个引擎单独记录首次调用，再逐步增加调用次数，直到一轮预热至少用时 25 毫秒。随后按相同次数测 7 轮，每轮用总耗时除以调用次数。每组分别用 R 和 webR 的耗时中位数除以 PsychPen 的耗时中位数，再对 72 组比值取中位数。

首次调用可能复用先前加载的函数。webR 的时钟精度约为 1 毫秒，短时计算请参考多轮结果。

计时包括拟合和提取结果，排除启动、加载包、读文件、预先分组和制表、向 webR 传输数据及生成报告。函数附带的诊断和返回内容有别。R 与 webR 运行同一份 [R 脚本](../tests/packageBenchmark.R)。webR 只参与计时。

### 统计设置

检验默认双侧，区间为 95%。配对 t 检验的功效计入两侧拒绝域。双因素方差分析采用和为零的对比与 III 型检验。平行中介和调节中介按行有放回抽样 100 次，种子为 2026，用于核对重抽样序列与区间端点。简单中介和路径分析不重抽样。

图表中的 ICC 按方差分析计算，McDonald’s ω 用单因子最小残差法估计。混合模型与 R 的 nlme 对照。[独立复核](../tests/benchmarks/reliability.mjs)使用 psych 和 lme4，另查 ICC 的置信区间。

探索性因素分析固定一个因素，使用最大似然法，不旋转。平行分析比较 10 组正态参照样本的第 95 百分位，种子为 2026。CFA 采用相同的题目、因素结构和估计方法，其他选项保留各自的默认设置。MLR 和 WLSMV 比较校正后的 χ²、CFI、TLI 和 RMSEA。χ² 的 p 值用 R 的 `pchisq` 直接取右尾。

### 数据与代码

20 份 CSV 来自[固定版本的 Rdatasets](https://github.com/vincentarelbundock/Rdatasets/tree/1dcc2bf5f955cc1224a3e1307256e1fe86b68dae/csv)，HS1939 来自 lavaan。[数据清单](../tests/benchmarks/data.mjs)核验 SHA-256 和行数。

[扩展 CFA](../tests/benchmarks/cfa.R)使用 bfi 的五个人格维度、HS1939 的认知测验、small.msq 的情绪题和 ADHD_df 的行为题。各模型按所选题目筛选样本，单独核对载荷、χ²、CFI、TLI 和 RMSEA。扩展结果不计入速度和一致性汇总。

[变量筛选](../tests/benchmarks/data.R) · [逐项计算](../tests/benchmarks/cases.mjs) · [复核标准](../tests/benchmarks/methods.mjs)

安装上述 R 包和 jsonlite 后，在仓库根目录运行以下命令，用 PsychPen 和 R 复算并核对表中数值。脚本默认联网下载数据，也可将 `PSYCHPEN_DATA` 指向原始 CSV 所在目录。

```sh
pnpm install --frozen-lockfile
pnpm run build:lib
node tests/packageBenchmark.mjs --check
```

以下命令将 webR 装入临时目录，重新计时并生成中英文图表和表格。

```sh
(
  set -e
  tools=$(mktemp -d)
  trap 'rm -rf "$tools"' EXIT
  npm install --prefix "$tools" webr@0.6.1
  export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
  NODE_PATH="$tools/node_modules" node tests/packageBenchmark.mjs
  node tests/benchmarks/report.mjs
  vp fmt docs/benchmarks.md docs/en/benchmarks.md
)
```

### 边界测试

[本地构建数据](../tests/numericalEdges.test.ts)专测极小尾概率、并列切点和量尺平移等情况。[混合模型测试](../tests/mixed.test.ts)另查缺测时点与零方差边界。这些结果不计入上述统计和图表。
