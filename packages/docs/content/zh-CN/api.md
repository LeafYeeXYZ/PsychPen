[项目首页](../../../../README.zh-CN.md) · [English](../api.md) · [快速开始（统计库）](README.md#统计库) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen) · [性能对照](benchmarks.md)

# PsychPen API 参考

## 方法

### 描述统计与频数

| 函数                   | 用法                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `describe`             | 汇总一列数据，得到样本量、均值、样本标准差和四分位数。                                                                      |
| `extendedDescriptives` | 按 `percentiles`（0–100）求分位数，按 `scores` 求百分等级。另给出均值标准误与 t 区间、IQR、CV、未缩放 MAD、偏度及超额峰度。 |
| `kmeans1d`             | 把一列数据分成 `k` 组，相同的值归入同一组。各组按均值升序编号，最小组号为 0。返回的组号与原数据逐项对应。                   |
| `frequencies`          | 按类别首次出现的顺序返回频数表（`Map`）。若指定权重，请用非负整数表示频数。                                                 |
| `goodnessOfFit`        | 用 Pearson χ² 检验各类别的实际频数是否符合预期比例。默认各类别比例相同，也可用正权重指定比例。                              |
| `binomialTest`         | 传入目标事件次数、总次数和假设比例（默认 0.5）。返回观测比例、精确 p 值和 Clopper–Pearson 区间。                            |
| `twoProportionTest`    | 传入两组事件次数和两组总次数。比例差按第一组减第二组，默认做连续性校正。                                                    |
| `chiSquare`            | 检验列联表中两个变量是否独立。对于 2 × 2 表，`association` 还包含 φ 系数和 Fisher 精确检验的双侧 p 值。                     |
| `mcnemar`              | 比较配对的二分类结果。分别统计由 0 变为 1 和由 1 变为 0 的次数。两者均为零时返回 `null`。                                   |

### 正态性与方差齐性

| 函数                | 用法                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `shapiroWilk`       | 用 Shapiro–Wilk 检验正态性。需要 3 至 5,000 个观测值，且不能全部相同。                      |
| `kolmogorovSmirnov` | 用 Lilliefors 校正的 Kolmogorov–Smirnov 检验判断样本是否来自正态总体。至少需要 5 个观测值。 |
| `skewnessTest`      | 用双侧 z 检验判断偏度是否为零。                                                             |
| `kurtosisTest`      | 用双侧 z 检验判断超额峰度是否为零。                                                         |
| `levene`            | 检验各组方差是否相等。默认用组均值（`'mean'`）计算绝对偏差，也可改用中位数（`'median'`）。  |

### 均值比较与秩检验

t 检验和 Z 检验用 `mu` 指定假设的均值或均值差，默认值为 0。显著性水平 `alpha` 默认为 0.05。`alternative` 默认为双侧（`'two.sided'`）。单侧检验可选 `'less'`（小于）或 `'greater'`（大于）。

| 函数                | 用法                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `oneSampleZTest`    | 输入样本和已知总体标准差，选项 `mu` 指定假设均值。                                             |
| `independentZTest`  | 输入两个样本和各自已知的总体标准差，`mu` 指定假设均值差。                                      |
| `varianceTest`      | 传入正态样本和假设方差，返回 χ²、p 值和方差区间。                                              |
| `varianceRatioTest` | 比较两个独立正态样本的方差。ratio 默认为 1，第一组作分子。                                     |
| `medianTest`        | 每组一个数组。并列值处理可选 `'below'`、`'above'` 或 `'omit'`。                                |
| `cochranQ`          | 每个条件传入一列 0/1 数据，行按被试对齐。                                                      |
| `twoSampleKS`       | 比较两个独立样本的经验分布，返回 D、p 值和精确计算标记。                                       |
| `oneSampleTTest`    | 检验总体均值是否等于 `mu`。                                                                    |
| `independentTTest`  | 假设两独立组方差相等，比较两组均值。差值为 `x` 组均值减去 `y` 组均值。                         |
| `welchTTest`        | 比较两个独立样本的均值，无需假设方差相等。自由度按 Welch–Satterthwaite 公式计算。              |
| `pairedTTest`       | 检验配对差值 `x − y` 的均值。两列中的被试顺序须一致。                                          |
| `mannWhitney`       | 用第一组的 U 统计量比较两个独立样本。第三个参数可指定检验方向。                                |
| `signTest`          | 将一列与常数（默认 0）或配对列比较。返回正号数、负号数和相等数。全部相等时，`test` 为 `null`。 |
| `wilcoxon`          | 对配对差值 `x − y` 做符号秩检验，忽略零差值。第三个参数可指定检验方向。                        |
| `kruskalWallis`     | 比较多个独立组的秩次，每组传入一个数组。                                                       |
| `friedman`          | 在每名被试内排序，比较不同条件。每个条件传入一列数据。                                         |

```ts
import { binomialTest, signTest, twoProportionTest, kendall, extendedDescriptives } from 'psychpen'
import {
  oneSampleZTest,
  independentZTest,
  varianceTest,
  varianceRatioTest,
  medianTest,
  cochranQ,
  twoSampleKS,
} from 'psychpen'

const a = [4, 6, 8],
  b = [3, 5, 6]
oneSampleZTest(a, 2, { mu: 5 })
independentZTest(a, b, 2, 3)
varianceTest(a, 4)
varianceRatioTest(a, b)
medianTest([a, b], 'below')
cochranQ([
  [1, 0, 1],
  [0, 1, 1],
  [1, 0, 0],
])
twoSampleKS(a, b)

const summary = extendedDescriptives([1, 2, 2, 5], { percentiles: [10, 90], scores: [2] })
const association = kendall([1, 2, 2, 4], [1, 3, 2, 4])
const rates = twoProportionTest([18, 11], [24, 25])
const passRate = binomialTest(18, 24, 0.6, 'greater')
const change = signTest([8, 5, 7, 9], [6, 5, 8, 7])
```

### 方差分析与协方差分析

| 函数                                     | 用法                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `oneWayAnova`                            | 用单因素方差分析比较组均值。每条观测提供一个数值和一个组别标签。                                  |
| `welchAnova`                             | 方差不齐时，每组传入一个数组。调用结果中的 `compare(i, j)` 做 Games–Howell 两两比较。             |
| `repeatedMeasuresAnova`                  | 每个条件一列，按被试对齐。结果包含两两配对比较，三个及以上条件还提供球形性检验。                  |
| `twoWayAnova`（异步）                    | 查看两个因素的主效应和交互作用（`main`），以及各水平下的简单效应（`simple`）。                    |
| `factorialAnova`（异步）                 | 传入因变量和以因素名为键的分组列对象。`main` 返回全部 III 型检验。                                |
| `factorialRepeatedMeasuresAnova`（异步） | 传入 `within`、`samples` 和可选的 `between`。最后一个组内因素变化最快，测量列按同一被试顺序排列。 |
| `mixedAnova`（异步）                     | 分析一个被试间因素和一个被试内因素。每个测量时点一列，每名被试一个组别标签。                      |
| `ancova`（异步）                         | 传入协变量列，得到校正后的各组均值和组间差异检验结果。                                            |
| `manova`（异步）                         | 对多个因变量做联合检验（`mult`）和逐个检验（`uni`）。加入协变量列可做多元协方差分析。             |

```ts
import { factorialAnova, factorialRepeatedMeasuresAnova } from 'psychpen/anova'

const groups = await factorialAnova(scores, { grade, teaching, group })
const mixed = await factorialRepeatedMeasuresAnova(
  {
    within: [
      { name: 'valence', levels: ['positive', 'negative'] },
      { name: 'time', levels: ['pre', 'post'] },
    ],
    samples: [positivePre, positivePost, negativePre, negativePost],
    between: { group },
  },
  {
    marginal: ['group', 'time'],
    simple: { test: ['time'], by: ['group', 'valence'] },
    correction: 'holm',
  },
)
```

### 相关分析

| 函数                  | 用法                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| `pearson`             | 至少传入三对数据，得到 Pearson 相关系数 `r` 和双侧 p 值。Fisher 置信区间至少需要四对数据。        |
| `pointBiserial`       | 传入数值列和 0/1 列，返回 Pearson 相关检验及按 0、1 排列的人数和均值。                            |
| `phiCorrelation`      | 传入两列 0/1 数据，返回有向 φ、列联表、Pearson χ² 和双侧 Fisher 精确检验。                        |
| `spearman`            | 计算 Spearman 秩相关系数 `rho` 和双侧 p 值。并列值取平均秩。                                      |
| `kendallW`            | 每名评分者传入一列，行按对象对齐，返回 W、平均秩和校正并列值的 Friedman 检验。                    |
| `kendall`             | 用至少两对观测计算 Kendall τ-b。无并列且少于 50 对时返回精确双侧 p 值。                           |
| `partialCorrelation`  | 计算控制一个或多个变量后的偏相关。每个控制变量占一列。                                            |
| `compareCorrelations` | 用 Fisher z 变换比较两个独立组的相关系数。每组传入两列配对数据，差值为第一组的 r 减去第二组的 r。 |

```ts
import { pointBiserial, phiCorrelation, kendallW } from 'psychpen/correlation'

const attended = [0, 1, 1, 0]
pointBiserial([65, 81, 74, 58], attended)
phiCorrelation(attended, [1, 1, 1, 0])
kendallW([
  [6, 9, 8, 7],
  [7, 10, 9, 7],
  [5, 9, 7, 6],
])
```

### 回归与混合模型

| 函数                         | 用法                                                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `linearRegression`           | 每个自变量传入一个数组，各列观测顺序须一致。系数中第一项为截距，其余按自变量顺序排列。用 `calc` 预测，用 `diagnostics` 查看 HC3 标准误和影响诊断。                        |
| `hierarchicalRegression`     | 按顺序分批加入自变量。`models` 保存每一步的模型，`r2Changes` 给出每一步的 R² 增量。                                                                                       |
| `stepwiseRegression`         | 默认双向筛选自变量（`'both'`），也可前向选择（`'forward'`）或后向剔除（`'backward'`）。p 值阈值默认为 .05。                                                               |
| `logisticRegression`（异步） | 默认拟合二元模型，第二个类别为事件。用 `kind` 选择有序（`'ordinal'`）或多项（`'multinomial'`）模型，类别默认按升序排列，可用 `levels` 指定顺序。                          |
| `roc`                        | 事件编码为 1，对照编码为 0。结果包括 AUC 及其 DeLong 标准误，以及约登指数最大的阈值。                                                                                     |
| `linearMixedModel`           | 为 `group` 中的每个组拟合随机截距。用 `randomSlope` 指定随机斜率在 `fixed` 中的列索引，用 `ar1Time` 指定 AR(1) 模型的观测时点。结果包括固定效应、方差成分和零模型的 ICC。 |

### 中介与调节

| 函数                 | 用法                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `mediation`          | 估计直接效应、间接效应和总效应。用 `bootstrap` 指定重抽样次数，计算百分位置信区间。                                   |
| `multipleMediation`  | 默认拟合平行中介模型。设为 `serial: true` 可分析链式中介，传入 `group` 可比较组间效应。                               |
| `moderation`         | 估计调节变量在不同取值下的简单斜率。调节变量连续时，还可得到 Johnson–Neyman 显著区间。                                |
| `moderatedMediation` | 用 `stage` 指定调节发生在 X 到 M（默认 `'first'`）还是 M 到 Y（`'second'`）。结果包括条件间接效应和有调节的中介指数。 |

### 信度与一致性

| 函数            | 用法                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------- |
| `itemAnalysis`  | 每题一列，用 `lower` 和 `upper` 指定计分上下限。在 `reverse` 中列出反向题的索引，从 0 开始。 |
| `cronbachAlpha` | 先完成反向计分，再按题传入各列得分，计算未标准化的 Cronbach’s α。                            |
| `omegaTotal`    | 估计总 ω（`value`），并给出每道题的计分方向（`keys`）。                                      |
| `testRetest`    | 用同一批被试两次测量得分的相关系数估计重测信度。                                             |
| `splitHalf`     | 对两半测验得分的相关系数做 Spearman–Brown 校正，得到分半信度。                               |
| `icc`           | 每名评分者一列。先给出单次评分的三个 ICC，再给出平均评分的三个 ICC，均按模型 1 至 3 排列。   |
| `kappa`         | 用列联表计算两名评分者的一致性。行和列须按相同顺序排列评分等级。                             |

### 因素分析、结构方程与潜在剖面

| 函数             | 用法                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `efa`            | 每题一列。用 `factors` 指定因子数，省略时由平行分析确定。载荷矩阵 `loadings` 的行是题目，列是因子。      |
| `cfa`            | 查看模型拟合、因子载荷和测量质量。传入 `group` 可检验组间测量等价性。                                    |
| `sem`            | 为每个因变量列出预测变量。只用观测变量做路径分析时，省略 `factors`。                                     |
| `latentProfiles` | 每个指标一列。`membership` 中的类别从 1 编号，`posterior` 每行按类别顺序列出一名被试归入各类的后验概率。 |

### 检验力与多重检验

| 函数            | 用法                                                                                |
| --------------- | ----------------------------------------------------------------------------------- |
| `adjustPValues` | 多重检验可用 `'bonferroni'`、`'holm'` 或 `'BH'` 校正 p 值。默认 `'none'` 保留原值。 |
| `power`（异步） | 按[研究设计和计算目标](#检验力与样本量)估算样本量、检验力或最小可检出效应量。       |

## 绘图统计量

[绘图指南](plots.md)介绍了如何在网页中绘制这些图。

| 函数                                | 用法                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meanSummary`                       | 计算样本量、均值和样本标准差。只有一个观测值时，`sd` 为 `undefined`。                                                                                                                                                                                                                       |
| `meanError`                         | 计算均值误差棒的半宽。用 `'ci'` 表示双侧 95% t 置信区间，`'se'` 表示一个标准误，正数表示标准差的倍数。倍数为 0、观测不足两个或未提供标准差时返回 `undefined`。                                                                                                                              |
| `boxSummary`                        | 数组 `box` 依次给出下须、第一四分位数、中位数、第三四分位数和上须。`outliers` 列出须外的值。                                                                                                                                                                                                |
| `histogram`                         | 每箱给出下界（`lower`）、上界（`upper`）、频数（`count`）和密度（`density`）。可指定箱数 `bins` 或箱宽 `width`，最多 200 箱。默认按 Freedman–Diaconis 规则分箱，四分位距为零时改用 Sturges 规则。所有值相同时只分一箱。                                                                     |
| `densityCurve`                      | 计算高斯核密度曲线的带宽和坐标。默认用样本标准差和四分位距估计带宽。所有值相同时须指定正带宽。                                                                                                                                                                                              |
| `quantilePairs`                     | 为 Q–Q 图生成 4 至 1,000 对分位点和通过上下四分位点的参考线。将一个样本设为 `null` 可与标准正态分布比较。用 `scale` 控制是否标准化样本。                                                                                                                                                    |
| `likertSummary`                     | 计算每个等级的分值、频数、比例和居中后条形的左右端点。可设 2 至 9 个连续整数等级，默认为 1 至 5 分。                                                                                                                                                                                        |
| `fitTrend`                          | 默认拟合直线（`'linear'`），也可拟合二次曲线（`'polynomial'`）、对数曲线（`'logarithmic'`）或指数曲线（`'exponential'`，以 Y 为权重拟合 log Y）。结果包括系数、坐标原点 `x0` 和 `y0` 及预测函数 `predict`。仅在线性拟合且至少有三个观测值时，`interval` 才给出平均响应的逐点 95% 置信区间。 |
| `LinearRegressionOne.slopeInterval` | 从 `psychpen/regression` 导入这个类。该方法计算斜率的双侧 t 置信区间，默认 α = .05。完全拟合时返回 `undefined`。                                                                                                                                                                            |

## CFA 和 SEM 的模型选项

`cfa` 和 `sem` 接收由记录组成的数组，每人一条记录。用 `factors` 列出每个因子对应的题目。两个函数默认采用 MLR 估计，剔除所用变量中有缺失的记录。连续变量采用 ML 或 MLR 时，设 `missing: 'fiml'` 可利用记录中已有的数据。

- 单组 CFA 用每个因子的首题定标。采用 ML 或 MLR 并整行删除缺失记录时，默认只拟合协方差，设 `meanStructure: true` 可同时估计题目截距。多组 ML、MLR 和使用 FIML 的模型都包含均值结构。
- 选择 `estimator: 'WLSMV'` 时，模型估计题目阈值，请省略 `meanStructure`。单组 CFA 采用 Delta 参数化，多组 CFA 采用 Theta 参数化，初始模型将各因子的方差固定为 1。SEM 使用 WLSMV 时只支持含潜变量的单组模型，缺失值按整行删除。
- 在 SEM 结果中，从 `paths` 读取回归路径，从 `effects` 读取间接效应和总效应。要计算 Bootstrap 置信区间，请使用 ML，并把 `bootstrap` 设为 100 至 10,000 之间的整数。默认值为 0，表示不重抽样。用 `kind` 和 `nodes` 匹配各条路径或效应的区间。

## 检验力与样本量

`power` 的三种模式都需要指定研究设计 `kind` 和显著性水平 `alpha`。

| 要计算的量                | `mode`          | 还需提供                              |
| ------------------------- | --------------- | ------------------------------------- |
| 最小样本量 `n`            | `'size'`        | 效应量 `effect` 和目标检验力 `target` |
| 检验力 `power`            | `'power'`       | 效应量 `effect` 和样本量 `number`     |
| 最小可检出效应量 `effect` | `'sensitivity'` | 目标检验力 `target` 和样本量 `number` |

独立样本 t 检验和方差分析的样本量 `number`、`n` 和招募人数 `recruit` 均按每组计算。估算样本量时，`loss` 表示预计流失率，按百分数填写。

## 提示语言

提示信息默认为英文。用 [`setMessageLanguage`](https://psychpen.leaf.place/docs/zh-CN/api/functions/locale.setMessageLanguage/) 切换语言时，需在每个 Worker 中单独设置。
