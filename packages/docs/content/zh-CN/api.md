[项目首页](../../../../README.zh-CN.md) · [English](../api.md) · [快速开始（统计库）](README.md#统计库) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen) · [性能对照](benchmarks.md)

# PsychPen API 参考

## 统计方法

### 描述统计与频数

| 函数                   | 用法                                                                                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `describe`             | 汇总一列数据，得到样本量、均值、样本标准差和四分位数。                                                                      |
| `extendedDescriptives` | 按 `percentiles`（0–100）求分位数，按 `scores` 求百分等级。另给出均值标准误与 t 区间、IQR、CV、未缩放 MAD、偏度及超额峰度。 |
| `bootstrap`            | 对自定义统计量计算双侧置信区间。支持百分位法（默认）、基本法和 BCa 法，返回原样本估计值、标准误、偏差和区间端点。           |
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

### 相关分析

| 函数                    | 用法                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pearson`               | 至少传入三对数据，得到 Pearson 相关系数 `r` 和双侧 p 值。Fisher 置信区间至少需要四对数据。                                       |
| `PearsonCorrTest.pairs` | 从 `psychpen/correlation` 导入 `PearsonCorrTest`。传入各列完整数据，按列索引 `i < j` 依次返回每对变量的检验结果。索引从 0 开始。 |
| `pointBiserial`         | 传入数值列和 0/1 列，返回 Pearson 相关检验及按 0、1 排列的人数和均值。                                                           |
| `phiCorrelation`        | 传入两列 0/1 数据，返回有向 φ、列联表、Pearson χ² 和双侧 Fisher 精确检验。                                                       |
| `spearman`              | 计算 Spearman 秩相关系数 `rho` 和双侧 p 值。并列值取平均秩。                                                                     |
| `kendallW`              | 每名评分者传入一列，行按对象对齐，返回 W、平均秩和校正并列值的 Friedman 检验。                                                   |
| `kendall`               | 用至少两对观测计算 Kendall τ-b。无并列且少于 50 对时返回精确双侧 p 值。                                                          |
| `partialCorrelation`    | 计算控制一个或多个变量后的偏相关。每个控制变量占一列。                                                                           |
| `compareCorrelations`   | 用 Fisher z 变换比较两个独立组的相关系数。每组传入两列配对数据，差值为第一组的 r 减去第二组的 r。                                |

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

| 函数                     | 用法                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `efa`                    | 每题一列。用 `factors` 指定因子数，省略时由平行分析确定。载荷矩阵 `loadings` 的行是题目，列是因子。      |
| `tuckerCongruence`       | 按相同题序传入两组载荷矩阵，匹配因子顺序与方向后比较 Tucker 一致性系数。                                 |
| `cfa`                    | 查看模型拟合、因子载荷和测量质量。传入 `group` 可检验组间测量等价性。                                    |
| `sem`                    | 为每个因变量列出预测变量。只用观测变量做路径分析时，省略 `factors`。                                     |
| `longitudinalInvariance` | 用联合模型检验同一批被试在不同时间的测量等价性。                                                         |
| `secondOrderInvariance`  | 分层检验题目与一阶因子的跨组等价性，比较二阶潜均值。                                                     |
| `fitMimic`               | 用观测协变量预测各因子，检验协变量对指定题目的直接效应，考察一致性 DIF。                                 |
| `fitLatentInteraction`   | 用配对乘积指标估计简单斜率和条件间接效应。                                                               |
| `measurementModel`       | 将一阶、二阶、双因子、方法因子或 MTMM 设定展开为可拟合或比较的 `SemModel`。                              |
| `fitMeasurement`         | 拟合测量模型，查看总分和分量表的信度、因子测量质量及适用的效度指标。                                     |
| `fitEsem`                | 联合拟合探索性测量模型和可选的结果变量回归，估计旋转后的载荷、路径与标准误。                             |
| `fitSem`                 | 用 `SemModel` 设定单组模型和参数约束，查看估计值、派生效应、Wald 检验与模型诊断。                        |
| `compareSem`             | 用同一份数据拟合竞争模型。`models` 给出各模型结果，`comparisons` 给出指标变化与适用的差异检验。          |
| `latentProfiles`         | 每个指标一列。`membership` 中的类别从 1 编号，`posterior` 每行按类别顺序列出一名被试归入各类的后验概率。 |

`cfa` 和 `sem` 接收由记录组成的数组，每人一条记录。用 `factors` 列出每个因子对应的题目。两个函数默认采用 MLR 估计，剔除所用变量中有缺失的记录。连续变量采用 ML 或 MLR 时，设 `missing: 'fiml'` 可利用记录中已有的数据。

- 单组 CFA 用每个因子的首题定标。采用 ML 或 MLR 并整行删除缺失记录时，默认只拟合协方差，设 `meanStructure: true` 可同时估计题目截距。多组 ML、MLR 和使用 FIML 的模型都包含均值结构。
- 选择 `estimator: 'WLSMV'` 时，模型估计题目阈值，请省略 `meanStructure`。单组 CFA 采用 Delta 参数化，多组 CFA 采用 Theta 参数化，初始模型将各因子的方差固定为 1。WLSMV 采用整行删除。SEM 可含有序测量指标、有序结果变量或两者。
- 在 SEM 结果中，从 `paths` 读取回归路径，从 `effects` 读取间接效应和总效应。要计算 Bootstrap 置信区间，请使用 ML，并把 `bootstrap` 设为 100 至 10,000 之间的整数。默认值为 0，表示不重抽样。用 `kind` 和 `nodes` 匹配各条路径或效应的区间。

#### 探索量表结构

下例的 `rows` 使用 HS1939 中 `x1` 至 `x6` 均完整的记录。两组题各以另一因子上的载荷接近零为目标。设 `rotation: 'target'` 时须指定因子数 k，每列至少给出 k − 1 个独立目标，用 `null` 表示不设目标。省略旋转方式时默认使用 Oblimin。

```js
import { efa } from 'psychpen/factors'

function explore(rows) {
  const items = ['x1', 'x2', 'x3', 'x4', 'x5', 'x6'].map((key) => rows.map((r) => r[key]))
  return efa(items, {
    factors: 2,
    rotation: 'target',
    target: [
      [null, 0],
      [null, 0],
      [null, 0],
      [0, null],
      [0, null],
      [0, null],
    ],
    retention: ['map', 'ekc', 'vss'],
    scores: 'regression',
    bootstrap: 500,
    seed: 2026,
  })
}
```

- 全部为有序题时设 `ordinal: true`。混合题型改用 `ordinalItems`，例如 `[0, 3]` 表示第一、四题为有序题，其余为连续题。两种情况都可设 `parallel: 'permutation'` 保留各题分布并重新估计相关。查看 `correlationMatrix` 和 `parallel.valid`。
- `retention` 分别报告 MAP、EKC 和 VSS 的建议数。用 `vssMax` 限制 VSS 比较范围。各题 `diagnostics` 的主次因子编号从 1 开始。复杂度为 (Σλ²)² / Σλ⁴，`gap` 为两项最大载荷的绝对值之差，`crossLoading` 阈值默认 0.30。`scores.weights` 每行对应一道题，`scores.values` 每行对应一名被试。也可用 `scores: 'bartlett'`。
- `bootstrap` 可设为 10 至 10,000 次，`confidence` 默认为 0.95。核对 `admissible`、`valid` 和 `failures` 后，读取 `lower`、`upper`、各因子平均一致性 `congruence` 和各题主因子稳定比例 `primary`。另传数值参考载荷 `reference` 可得到与 `tuckerCongruence(reference, result.loadings)` 相同的比较结果。返回的 `order` 从 0 起编号，`aligned` 为按参考顺序调整列序和方向后的载荷。

#### 测量模型与信效度

`fitMeasurement` 和 `fitEsem` 使用单组完整记录，默认 MLR，也可用 ML 输入样本矩。下例将 HS1939 的个体记录传给 `analyze`。一阶 CFA 的 500 次抽样中有 497 次有效。第一组题的标准化组合信度为 0.626，95% 百分位区间为 [0.552, 0.695]。

```js
import { compareSem, fitEsem, fitMeasurement, measurementModel } from 'psychpen/sem'

function analyze(rows) {
  const factors = {
    visual: ['x1', 'x2', 'x3'],
    text: ['x4', 'x5', 'x6'],
    speed: ['x7', 'x8', 'x9'],
  }
  const cfa = fitMeasurement(rows, {
    kind: 'cfa',
    factors,
    estimator: 'ML',
    bootstrap: 500,
    seed: 2026,
  })
  const higher = measurementModel({ kind: 'secondOrder', factors, estimator: 'ML' })
  const comparison = compareSem(rows, [cfa.model, higher])
  const esem = fitEsem(rows, {
    items: Object.values(factors).flat().slice(0, 8),
    factors: 3,
    outcome: 'x9',
    estimator: 'ML',
  })
  return { validity: cfa.validity, comparison, esem }
}
```

- `fitMeasurement` 返回展开后的 `model`、拟合结果 `fit` 和 `validity`。若 `fit.diagnostics.identified` 或 `fit.diagnostics.proper` 为假，`validity` 为 `undefined`。可在设定中加入 `residuals: [['x1', 'x2']]` 估计相应的残差协方差。全部为有序题时可用 `estimator: 'WLSMV'`。
- `validity.total` 和 `validity.factors` 中，`cr` 用标准化题目求和，`rawCr` 用连续题的原始单位。WLSMV 只提供潜在反应的结果。一阶和二阶 CFA 的一阶题组还可查看 `ave` 和 `validity.htmt`。原始记录可设 `bootstrap` 为 100 至 10,000 次，至少 90% 有效时从 `crCI`、`aveCI` 和各 HTMT 的 `ci` 读取适用的 95% 区间。
- `kind: 'bifactor'` 的 `factors` 只列特定因子，`general` 指定一般因子名，默认为 G。查看 `validity.general` 的 `omegaH`、`ecv`、`puc`、各题 `iecv` 及分量表的 `omegaHS`。因子测量质量包括 `fd` 及适用时的 `h`。
- `fitEsem` 使用连续指标，可用 `outcome` 指定一个连续结果，诊断矩阵将其排在末尾。默认用 Varimax。设 `rotation: 'biquartimin'` 拟合双因子 ESEM，`factors` 须计入一般因子。两种方法均为正交旋转，`parameters` 返回原始单位下的载荷与路径。

展开二阶模型后，`factors` 中的 `G: []` 表示 G 不直接测量题目。用 `scaling: 'variance'` 定标，并在 `terms` 中为至少三个一阶因子各指定一条回归，例如 `{ lhs: 'visual', op: '~', rhs: 'G' }`。

下例按特质和方法分别分配同一组题目。每种方法都测量三个特质，方法之间可相关。若使用独立方法因子，改用 `kind: 'method'`，此时 `methods` 也可以只列受方法影响的部分题目。

```js
const mtmm = measurementModel({
  kind: 'mtmm',
  factors: { A: ['a1', 'a2', 'a3'], B: ['b1', 'b2', 'b3'], C: ['c1', 'c2', 'c3'] },
  methods: { self: ['a1', 'b1', 'c1'], parent: ['a2', 'b2', 'c2'], teacher: ['a3', 'b3', 'c3'] },
})
```

#### 测量等价性与差异项目功能

把 HS1939 的记录传给 `checkItems`。第一个模型允许 x6 的截距因学校而异，保留 x4、x5 为锚题。第二个检验二阶结构的校际等价性。第三个检验控制文字因子水平后，x1 能否预测 x5。

```js
import { cfa, secondOrderInvariance, fitMimic } from 'psychpen/sem'

function checkItems(rows) {
  const text = ['x4', 'x5', 'x6']
  const groups = { group: 'school', referenceGroup: 'Pasteur', estimator: 'ML' }
  const partial = cfa(rows, {
    ...groups,
    factors: { text },
    invariance: 'scalar',
    release: [{ group: 'Grant-White', item: 'x6', parameter: 'intercept' }],
  })
  const higher = secondOrderInvariance(rows, {
    ...groups,
    factors: { visual: ['x1', 'x2', 'x3'], text, speed: ['x7', 'x8', 'x9'] },
  })
  const mimic = fitMimic(rows, {
    estimator: 'ML',
    factors: { text },
    causes: ['x1'],
    dif: [{ item: 'x5', cause: 'x1' }],
  })
  return { partial, higher, mimic }
}
```

- 用字符串 `referenceGroup` 指定参照组，默认取排序后的首组。在 `release` 中按非参照组和题名释放载荷 `loading`、截距 `intercept` 或残差方差 `residual`。有序题 CFA 可用 `parameter: 'threshold', threshold: 2` 释放第二个阈值，省略序号释放全部阈值。各组每个因子至少保留两道锚题。
- `pairwiseMeans` 中，`estimate` 为 `group` 减去 `against` 的潜均值差，`level` 标明强等价或部分强等价。`standardized.estimate` 为该差值除以参照组因子标准差 `referenceSD`。
- `secondOrderInvariance` 使用完整记录。连续题用 ML 或 MLR，有序题用 WLSMV。`release` 的 `item` 也可以是一阶因子名，只有题目能释放阈值。解读 `pairwiseMeans` 前先核对 `invariance`。HS1939 中约束一阶因子截距相等后，拟合变差（Δχ²(2) = 40.50，p < .001），二阶潜均值比较须谨慎。
- `fitMimic` 使用完整记录。`effects` 给出因子回归，`anchors` 列出各协变量没有直接预测的锚题。`dif` 包含 Holm 校正的 p 值。可计算时，`difference` 联合检验指定的直接效应是否均为零。

重复测量时，每名被试占一行，使用完整记录。每个因子至少三题，按题序配对。连续题选 ML 或 MLR，有序题选 WLSMV。下例将 a1 和 b1 配对，并释放后测 b3 的截距。用 `steps` 查看相邻层级比较，用 `pairwiseMeans` 查看潜均值变化。

```js
import { longitudinalInvariance } from 'psychpen/sem'

function change(rows) {
  return longitudinalInvariance(rows, {
    waves: { pre: { F: ['a1', 'a2', 'a3'] }, post: { F: ['b1', 'b2', 'b3'] } },
    reference: 'pre',
    release: [{ item: 'b3', parameter: 'intercept' }],
  })
}
```

#### 路径约束与间接效应

用 HS1939 数据，仅约束直接路径 x1 → x9 在学校间相等，分别比较每所学校内两条间接路径的效应。

```js
import { sem } from 'psychpen/sem'

function compareRoutes(rows) {
  return sem(rows, {
    group: 'school',
    equations: { x4: ['x1'], x5: ['x1'], x9: ['x4', 'x5', 'x1'] },
    equalPaths: [[['x1', 'x9']]],
    indirectContrasts: [{ first: ['x1', 'x4', 'x9'], second: ['x1', 'x5', 'x9'] }],
  })
}
```

- `equalPaths` 的每个子数组约束至少两个非标准化系数相等。`[起点, 终点]` 表示所有组，`[起点, 终点, 组名]` 指定一组。每个系数只能出现一次。主结果来自约束模型，`likelihoodRatio` 联合比较所有约束与自由模型。`pathTests` 从自由模型计算每组约束的 Wald 检验及各项相对首项的差值。
- `contrasts` 对起点和终点相同的间接路径计算 `first` 减去 `second` 的效应差。跨组比较请同时指定 `firstGroup` 和 `secondGroup`。在 `paths`、`effects` 和 `contrasts` 中，`standardized`、`standardizedSE`、`standardizedCI` 给出完全标准化估计、Delta 法标准误及区间。使用 ML 重抽样时，`bootstrap.contrasts` 另给非标准化效应差的区间。
- 二分类或有序观测结果可用 `sem(rows, { estimator: 'WLSMV', equations: { y: ['x'] }, orderedOutcomes: ['y'], group: 'g' })`。单组时省略 `group`。斜率的单位为类别背后的连续潜在反应单位。

#### 潜变量调节

下例检验 W 对 X → m 的调节。输入两组题目、m 和 y 的连续数据，使用完整记录和 MLR（默认）或 ML。调节变量的取值以中心化后的标记题为单位。从 `probes` 查看简单斜率和条件间接效应，从 `index` 查看 W 每增加一个单位，间接效应改变多少。

```js
import { fitLatentInteraction } from 'psychpen/sem'

function probe(rows) {
  return fitLatentInteraction(rows, {
    factors: { X: ['x1', 'x2', 'x3'], W: ['w1', 'w2', 'w3'] },
    predictor: 'X',
    moderator: 'W',
    mediator: 'm',
    outcome: 'y',
    stage: 'first',
    values: [-1, 0, 1],
  })
}
```

只检验调节效应时省略 `mediator` 和 `stage`。要检验 W 对 M → y 的调节，在 `factors` 中加入潜变量 M 并设 `mediator: 'M', stage: 'second'`。构成乘积的两个因子题数须相同且各至少三题。

#### 自定义模型

`fitSem(data, model)` 和 `compareSem(data, models)` 接收每人一条的数据记录，采用整行删除，默认用 MLR。如有协方差矩阵，请选择 ML，传入变量名 `variables`、协方差矩阵 `covariance` 和样本量 `n`。默认协方差以 `n − 1` 为分母，若已除以 `n`，请设 `divisor: 'n'`。拟合均值结构时，按相同的变量顺序传入 `means`。

下例的间接效应估计为 0.30，总效应为 0.40。Wald 检验考察直接路径是否为零。第二个模型将这条路径固定为零，用于似然比检验。

```js
import { compareSem, fitSem } from 'psychpen/sem'

const data = {
  variables: ['x', 'm', 'y'],
  covariance: [
    [4, 2, 1.6],
    [2, 4, 2.6],
    [1.6, 2.6, 4],
  ],
  n: 201,
}
const paths = [
  { lhs: 'm', op: '~', rhs: 'x', label: 'a' },
  { lhs: 'y', op: '~', rhs: 'm', label: 'b' },
]
const direct = { lhs: 'y', op: '~', rhs: 'x' }
const full = {
  name: 'M1',
  estimator: 'ML',
  terms: [...paths, { ...direct, label: 'c' }],
  defined: { indirect: 'a*b', total: 'a*b+c' },
  wald: ['c'],
}
const reduced = {
  name: 'M2',
  estimator: 'ML',
  terms: [...paths, { ...direct, fixed: 0 }],
}
const result = fitSem(data, full)
console.log(result.defined, result.wald)
console.log(compareSem(data, [full, reduced]).comparisons)
```

若要在拟合时约束直接效应等于间接效应，使用 `fitSem(data, { ...full, constraints: { c: 'a*b' } })`。ML 和 MLR 支持用自由参数标签写无循环依赖的表达式。被约束的参数需省略 `start`。拟合后，`constraints` 中的 c 和 `defined` 中的间接效应都为 0.226。只在 `defined` 中写公式不会改变模型拟合。

表达式可引用自由参数的标签和已定义的派生参数，可用数字、括号和 `+`、`-`、`*`、`/`。`defined` 返回估计值、Delta 法标准误和 95% 置信区间。`wald` 联合检验所列各式是否均为零。按 `result.variables` 的顺序读取 `diagnostics.implied`、`diagnostics.residuals` 和 `diagnostics.standardizedResiduals` 的行与列。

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
