[项目首页](../../README.zh-CN.md) · [English](../api.md) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen) · [性能对照](benchmarks.md)

# PsychPen 统计库参数与返回值

用 `npm install psychpen` 安装。支持 Node.js 20 及以上版本和支持 ES2023 的浏览器。主入口为 `psychpen`，子模块路径为 `psychpen/<模块名>`。

## 输入和返回值

- 数值变量每列用一个 `number[]`。多个预测变量按列组成二维数组，同一位置对应同一条观测。独立样本比较时各组长度可以不同。
- 传入有限数值。含缺失的配对数据先按行剔除。CFA 和 SEM 接收记录数组，默认按整行剔除缺失，连续变量使用 ML 或 MLR 时可设 `missing: 'fiml'`。
- 数组、预测变量和题目索引从 0 开始。分组标签使用字符串或数值。Logistic 默认按升序编码，通过 `levels` 指定顺序。
- t 检验默认假设均值或均值差 `mu` 为 0，显著性水平 `alpha` 为 .05，检验方向 `alternative` 为 `'two.sided'`。单侧方向为 `'less'` 或 `'greater'`。结果使用未舍入数值，区间按下限、上限排列。
- 参数名后的 `?` 表示可选。异步方法返回 Promise。计算量大的同步模型可在 Worker 中运行，避免阻塞网页操作。
- `setMessageLanguage` 设置当前线程的提示语言，支持 `en`（默认）和 `zh`。

## 方法

| 模块            | 函数                           | 参数                                       | 输入与结果                                                                                                                                |
| --------------- | ------------------------------ | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `descriptive`   | `describe`                     | `values`                                   | 样本量、四分位数、均值和样本标准差。                                                                                                      |
| `descriptive`   | `kmeans1d`                     | `values`、`k`                              | 从 3.25.0 起可用。按原顺序返回一维聚类组号，最低组为 0，相同值归入同一组。                                                                |
| `categorical`   | `frequencies`                  | `values`、`weights?`                       | 按首次出现顺序返回 Map。频数用非负整数。                                                                                                  |
| `categorical`   | `goodnessOfFit`                | `observed`、`weights?`                     | χ² 拟合优度检验，默认各类别期望比例相同。                                                                                                 |
| `categorical`   | `chiSquare`                    | `observed`                                 | 独立性检验。2 × 2 表还返回 φ 和 Fisher 双侧 p 值。                                                                                        |
| `categorical`   | `mcnemar`                      | `b`、`c`                                   | 传入两个方向的不一致对数。两者均为零时返回 null。                                                                                         |
| `tests`         | `oneSampleTTest`               | `x`、`options?`                            | 用 mu 指定假设均值，默认 0。                                                                                                              |
| `tests`         | `independentTTest`             | `x`、`y`、`options?`                       | 等方差独立样本检验，差值为 x 组均值减 y 组均值。                                                                                          |
| `tests`         | `pairedTTest`                  | `x`、`y`、`options?`                       | 检验 x − y 的均值，两列按被试对齐。                                                                                                       |
| `tests`         | `welchTTest`                   | `x`、`y`、`options?`                       | 异方差两组比较，采用 Welch–Satterthwaite 自由度。                                                                                         |
| `tests`         | `shapiroWilk`                  | `x`                                        | Shapiro–Wilk 正态性检验，接受 3 至 5,000 个数值。                                                                                         |
| `tests`         | `kolmogorovSmirnov`            | `x`、`alpha?`                              | 带 Lilliefors 校正的正态性检验。                                                                                                          |
| `tests`         | `kurtosisTest`、`skewnessTest` | `x`                                        | 峰度与偏度的标准化检验。                                                                                                                  |
| `tests`         | `levene`                       | `values`、`groups`、`center?`              | 方差齐性检验。组内中心可选 mean 或 median。                                                                                               |
| `anova`         | `oneWayAnova`                  | `values`、`groups`                         | 单因素方差分析，每条观测有一个数值和一个组别。                                                                                            |
| `anova`         | `welchAnova`                   | `samples`                                  | 异方差方差分析，按组传入样本。用 `compare` 做 Games–Howell 比较。                                                                         |
| `anova`         | `repeatedMeasuresAnova`        | `samples`                                  | 每列一个条件，返回配对比较，三个及以上条件同时返回球形性结果。                                                                            |
| `anova`         | `twoWayAnova`（异步）          | `values`、`factorA`、`factorB`             | main 为两个主效应和交互作用，simple 为简单效应。                                                                                          |
| `anova`         | `mixedAnova`（异步）           | `samples`、`group`                         | 混合设计。一个被试间因素和一个被试内因素。                                                                                                |
| `anova`         | `ancova`（异步）               | `y`、`groups`、`controls`                  | 协方差分析，返回校正后的组均值和检验。                                                                                                    |
| `anova`         | `manova`（异步）               | `outcomes`、`groups`、`controls?`          | mult 为多元检验，uni 为单变量检验。添加协变量可做 MANCOVA。                                                                               |
| `ranks`         | `mannWhitney`、`wilcoxon`      | `x`、`y`、`alternative?`                   | 前者检验独立样本，后者检验配对差。第三个参数可指定检验方向。                                                                              |
| `ranks`         | `kruskalWallis`、`friedman`    | `samples`                                  | Kruskal–Wallis 按独立组传入样本，Friedman 按条件传入配对列。                                                                              |
| `correlation`   | `pearson`                      | `x`、`y`、`alpha?`                         | 返回 Pearson 相关系数 `r` 和双侧 `p`，Fisher 区间至少需要四对数据。                                                                       |
| `correlation`   | `spearman`                     | `x`、`y`                                   | 返回 Spearman 相关系数 `rho` 和双侧 `p`，并列值取平均秩。                                                                                 |
| `correlation`   | `partialCorrelation`           | `x`、`y`、`controls`                       | 控制一列或多列后的偏相关。                                                                                                                |
| `correlation`   | `compareCorrelations`          | `first`、`second`                          | 两组各传入一对配对列。用 Fisher z 比较独立组相关系数，第一组减第二组。                                                                    |
| `regression`    | `linearRegression`             | `x`、`y`                                   | `x` 可以是一列或多列自变量。系数按截距、自变量顺序排列。`calc` 给出预测，`diagnostics` 返回 HC3 标准误和影响诊断。                        |
| `regression`    | `hierarchicalRegression`       | `blocks`、`y`                              | 按顺序纳入自变量区块。models 为各步模型，r2Changes 为 R² 增量。                                                                           |
| `regression`    | `stepwiseRegression`           | `predictors`、`y`、`method?`、`threshold?` | 可选 forward、backward、both。默认双向，阈值 .05。                                                                                        |
| `logistic`      | `logisticRegression`（异步）   | `x`、`y`、`options?`                       | 二元模型将第二个水平视为事件。通过 kind 和 levels 指定有序或多项模型。                                                                    |
| `logistic`      | `roc`                          | `scores`、`events`、`options?`             | 事件编码 1，对照编码 0。返回 AUC、DeLong 标准误和约登指数对应的阈值。                                                                     |
| `mediation`     | `mediation`                    | `x`、`m`、`y`、`options?`                  | 返回直接、间接和总效应。指定 bootstrap 可计算百分位区间。                                                                                 |
| `mediation`     | `multipleMediation`            | `x`、`mediators`、`y`、`options?`          | 默认平行中介，serial 设为 true 可做链式中介，用 group 比较组间效应。                                                                      |
| `regression`    | `moderation`                   | `x`、`w`、`y`、`options?`                  | 返回简单斜率，连续调节变量同时返回 Johnson–Neyman 区间。                                                                                  |
| `mediation`     | `moderatedMediation`           | `x`、`m`、`y`、`w`、`options?`             | 用 stage 指定 first 或 second，返回有调节的中介指数和条件间接效应。                                                                       |
| `mixed`         | `linearMixedModel`             | `y`、`group`、`options?`                   | 按 `group` 建立随机截距。`fixed` 指定固定效应列，`randomSlope` 为随机斜率列索引，`ar1Time` 为时间列。返回固定效应、方差成分和零模型 ICC。 |
| `reliability`   | `icc`                          | `ratings`                                  | 依次返回模型 1、2、3 的单次值和平均值。                                                                                                   |
| `reliability`   | `kappa`                        | `counts`、`weight?`                        | 列联表两轴使用相同类别顺序。                                                                                                              |
| `reliability`   | `itemAnalysis`                 | `data`、`options`                          | 用 `lower`、`upper` 指定量表上下界。可选项 `reverse` 为从 0 开始的反向题索引。                                                            |
| `reliability`   | `testRetest`                   | `x`、`y`                                   | 重测信度。                                                                                                                                |
| `reliability`   | `splitHalf`                    | `x`、`y`                                   | 经 Spearman–Brown 校正的分半信度。                                                                                                        |
| `reliability`   | `cronbachAlpha`                | `items`                                    | Cronbach’s α。                                                                                                                            |
| `factors`       | `omegaTotal`                   | `items`、`factors?`                        | value 为总 ω，keys 为题目方向。                                                                                                           |
| `factors`       | `efa`                          | `items`、`options?`                        | 每题一列。指定 factors 或使用平行分析。载荷矩阵的行是题目，列是因子。                                                                     |
| `sem`           | `cfa`                          | `rows`、`options`                          | 返回拟合指标、载荷和测量质量。添加 group 可检验测量等价性。                                                                               |
| `sem`           | `sem`                          | `rows`、`options`                          | 每条方程用因变量名指向预测变量名列表。省略 factors 即为观测变量路径分析。                                                                 |
| `profiles`      | `latentProfiles`               | `data`、`options?`                         | 每行后验概率按输出类别顺序排列。membership 从 1 开始。                                                                                    |
| `power`         | `power`（异步）                | `options`                                  | 求样本量、检验力或灵敏度。独立样本和方差分析的 n 为每组人数。                                                                             |
| `distributions` | `adjustPValues`                | `values`、`method?`、`family?`             | 可选 bonferroni、holm、BH 或 none。                                                                                                       |

## 绘图统计量

统计包返回未舍入的数值，可在 Node.js 或浏览器使用。查看[绘图指南](plots.md)。

| 函数                                | 参数                          | 返回值与用法                                                                                                                                                                                                            |
| ----------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meanSummary`                       | `sample`                      | 样本量、均值和样本标准差。                                                                                                                                                                                              |
| `meanError`                         | `n`、`sd`、`kind`             | 误差棒半宽。`'ci'` 用双侧 95% t 区间，`'se'` 用一个标准误，正数表示标准差倍数。指定 0、样本少于 2 人或无标准差时半宽为 `undefined`。                                                                                    |
| `boxSummary`                        | `values`                      | `box` 依次为下须、Q1、中位数、Q3、上须，`outliers` 为须外的值。                                                                                                                                                         |
| `histogram`                         | `values`、`options?`          | 返回各箱的 `lower`、`upper`、`count`、`density`。自动分箱用 Freedman–Diaconis 规则，四分位距为零时用 Sturges，常数列只给一箱。手动设置 `bins` 或 `width`，最多 200 箱。                                                 |
| `densityCurve`                      | `sample`、`bandwidth?`        | 高斯核密度，返回带宽和坐标。默认带宽用样本标准差与四分位距估计。常数列须指定正带宽。                                                                                                                                    |
| `quantilePairs`                     | `a`、`b`、`count`、`scale`    | 返回 4 至 1,000 对分位点和四分位参考线。一个样本可设为 `null` 代表标准正态。`scale` 指定是否按样本标准差标准化。                                                                                                        |
| `likertSummary`                     | `values`、`first?`、`levels?` | 各等级的得分、频数、比例和居中后的左右端点。默认 1 至 5 分，支持 2 至 9 个连续整数等级。                                                                                                                                |
| `fitTrend`                          | `x`、`y`、`method?`           | 可选 `linear`（默认）、`logarithmic`、`exponential`、`polynomial`（二次）。返回系数、数值原点 `x0` 和 `y0` 及预测函数。指数曲线以 Y 加权拟合 log Y。仅线性拟合且 n > 2 时，`interval` 给出均值响应的逐点 95% 置信区间。 |
| `LinearRegressionOne`.slopeInterval | `alpha?`                      | 从 `psychpen/regression` 导入。返回斜率的双侧 t 区间，默认 α = .05。完全拟合时为 `undefined`。                                                                                                                          |

## 模型选项

CFA 和 SEM 用 `factors` 指定各因子及其指标列。单组 CFA 以每个因子的首题定标。WLSMV 在单组 CFA 中采用 Delta 参数化，在多组 CFA 中采用 Theta 参数化和潜变量方差定标。

单组 CFA 使用 ML 或 MLR 并整行剔除缺失值时，默认只拟合协方差。设 `meanStructure: true` 可同时估计题目截距。多组 ML、MLR 和使用 FIML 的 CFA 均保留均值结构。WLSMV 使用阈值，请省略该选项。

CFA 和 SEM 默认使用 MLR。WLSMV 用于有序指标。SEM 路径重抽样使用 ML，次数为 100 至 10,000，设为 0 关闭。结果中 `paths` 对应回归路径，`effects` 包含间接和总效应。Bootstrap 区间按 `kind` 和 `nodes` 标识对应的路径或效应。

## 检验力与样本量

`power` 用 `kind` 指定研究设计，`alpha` 指定显著性水平，`mode` 选择计算目标。返回值包括样本量 `n`、检验力 `power`、效应量 `effect` 和预计招募人数 `recruit`。

| 模式          | 输入参数           | 结果                       |
| ------------- | ------------------ | -------------------------- |
| `size`        | `effect`、`target` | 满足目标检验力的最小样本量 |
| `power`       | `effect`、`number` | 指定样本量下的检验力       |
| `sensitivity` | `target`、`number` | 最小可检出效应量           |
