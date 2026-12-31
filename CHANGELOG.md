# Changelog

## 3.32.0

- Explore scales with mixed continuous and ordinal items, compare factor counts, rotate toward a target and check loading stability with bootstrap intervals. Reanalyzing sparse ordinal data with different category counts may give different correlations because empty cells now retain their observed counts.
- Fit and compare custom structural equation models with `fitSem` and `compareSem`. Specify equality constraints, define derived effects and inspect residuals, modification indices, score tests and Wald tests.
- Fit second-order, bifactor, method factor, multitrait–multimethod and exploratory structural equation models. Assess reliability and validity, test partial and longitudinal measurement invariance, and compare latent means.
- Test differential item functioning with MIMIC models, compare indirect effects and estimate latent interactions. The web app supports bilingual reports, saved analyses and exports for these models.

- 探索性因子分析支持混合连续题与有序题、比较因子数、目标旋转和载荷稳定性检验。对于类别数不同的稀疏有序题，交叉表中的空单元格保留原始频数，重新分析时相关系数可能变化。
- 用 `fitSem` 和 `compareSem` 拟合与比较自定义结构方程模型，设置相等约束、定义派生效应，查看残差、修正指数、得分检验和 Wald 检验。
- 支持二阶因子、双因子、方法因子、多特质多方法模型和探索性结构方程模型，可评估信效度、检验部分测量等价性与纵向测量等价性，并比较潜均值。
- 用 MIMIC 模型检验差异项目功能，比较间接效应，估计潜变量交互效应。网页支持这些模型的双语报告、分析记录与导出。

[API](https://psychpen.leaf.place/docs/api/) · [中文 API](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen/v/3.32.0)

## 3.31.0

- Large analyses now use WebAssembly SIMD for more matrix operations in factor analysis, regression, ANOVA, mixed models and structural equation modeling. EFA, ordinal models and SEM bootstrap can use up to eight threads.
- Use `PearsonCorrTest.pairs()` from `psychpen/correlation` to test all pairs of variables that share the same complete observations.
- The [benchmarks](https://psychpen.leaf.place/docs/benchmarks/) now group 96 tests by R runtime. For the 32 longest tests in R, PsychPen’s median speedup was 40.1× over R and 133× over webR.

- 因子分析、回归、方差分析、混合模型和结构方程模型中的更多矩阵运算支持 WebAssembly SIMD 加速。探索性因子分析、有序变量模型和结构方程模型的 Bootstrap 最多可使用 8 个线程。
- 使用 `psychpen/correlation` 中的 `PearsonCorrTest.pairs()` 可对共用同一批完整观测的变量进行两两 Pearson 相关检验。
- [性能报告](https://psychpen.leaf.place/docs/zh-CN/benchmarks/)按 R 的耗时将 96 组测试分为三档。在 R 耗时最长的 32 组测试中，PsychPen 相对 R 和 webR 的中位加速分别为 40.1 倍和 133 倍。

[API](https://psychpen.leaf.place/docs/api/) · [中文 API](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen/v/3.31.0)

## 3.30.0

- The web app and library now support exact binomial and sign tests, two-proportion tests, Z and variance tests, the median test, Cochran’s Q and the two-sample Kolmogorov–Smirnov test. New association measures include Kendall’s τ-b and W, point-biserial correlation and φ.
- Use `bootstrap` to compute percentile, basic or BCa confidence intervals for custom statistics.
- WLSMV, latent profile analysis and bootstrap calculations now use WebAssembly where available. Bootstrap and latent profile analysis can use up to eight threads.
- **Breaking changes.** Replace `acceleratedOrdinal` with `latentModel` and `acceleratedProfiles` with `estimateProfiles`. Copy input columns before calling `estimateProfiles` if you need the original values. Submodules no longer export `sphere`, `ss`, `ssDiff`, `sp`, `noncentralPower`, `mediationBootstrap` or `latentColumns`.

- 网页和统计包新增精确二项检验、符号检验、两比例检验、Z 检验、方差检验、中位数检验、Cochran Q 检验和双样本 Kolmogorov–Smirnov 检验。关联分析新增 Kendall τ-b、Kendall 和谐系数 W、点二列相关和 φ 系数。
- `bootstrap` 支持为自定义统计量计算百分位法、基本法和偏差校正加速法（BCa）置信区间。
- WLSMV、潜在剖面分析和 Bootstrap 在环境支持时自动使用 WebAssembly 加速。潜在剖面分析和 Bootstrap 最多可使用 8 个线程。
- **不兼容变更。** 请将 `acceleratedOrdinal` 换为 `latentModel`，将 `acceleratedProfiles` 换为 `estimateProfiles`。如需保留原始数据，请先复制各输入列再调用 `estimateProfiles`。子模块不再导出 `sphere`、`ss`、`ssDiff`、`sp`、`noncentralPower`、`mediationBootstrap` 和 `latentColumns`。

[API](https://psychpen.leaf.place/docs/api/) · [中文 API](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen/v/3.30.0)

## 3.29.0

- Fit factorial ANOVA, repeated-measures and mixed designs in the web app or with `factorialAnova` and `factorialRepeatedMeasuresAnova`. Results include Type III tests for main effects and interactions, with sphericity corrections for repeated measures.
- Improved WLSMV accuracy for models with both ordinal and continuous variables. In the bfi mixed SEM, the relative error in the adjusted χ² fell from 6.62 × 10⁻⁸ to 1.93 × 10⁻¹³.
- Search for datasets by name and find all ANOVA methods in one menu.

- 网页和统计包新增多因素方差分析、多因素重复测量与混合设计分析。主效应和交互作用采用 III 型检验，重复测量提供球形性校正。
- 提高了有序变量与连续变量混合建模时的 WLSMV 计算精度。bfi 混合结构方程模型的校正 χ² 相对误差从 6.62 × 10⁻⁸ 降至 1.93 × 10⁻¹³。
- 数据集支持按名称搜索，所有方差分析方法集中在同一菜单中。

[API](https://psychpen.leaf.place/docs/api/) · [中文 API](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen/v/3.29.0)

## 3.28.1

The API reference and editor tooltips now explain parameters, return values and edge cases in English and Simplified Chinese. Updated examples show how to retrieve p-values and confidence intervals. Statistical results are unchanged.

The [English guide](https://psychpen.leaf.place/docs/) is now the default. The [Simplified Chinese guide](https://psychpen.leaf.place/docs/zh-CN/) has moved to `/docs/zh-CN/`.

API 参考和编辑器提示现以中英文说明参数、返回值和边界情况，示例展示了如何获取 p 值和置信区间。统计结果不变。

文档默认显示英文，[简体中文手册](https://psychpen.leaf.place/docs/zh-CN/)迁至 `/docs/zh-CN/`。

[API](https://psychpen.leaf.place/docs/api/) · [中文 API](https://psychpen.leaf.place/docs/zh-CN/api/) · [npm](https://www.npmjs.com/package/psychpen/v/3.28.1)

## 3.28.0

- Large multilevel and longitudinal models now process the design matrix in blocks. The app estimates memory needs from the sample size and model dimensions.
- PsychPen met its accuracy targets for all 2,130 results across 79 tests on 22 public datasets. All 190 BIG5 results passed checks against independent high-precision references.

[Benchmarks](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.28.0)

大型多层模型和追踪模型改为分块处理设计矩阵。网页根据样本量和模型维度估算所需内存。

PsychPen 在 22 个公开数据集的 79 组测试中，2,130 项结果全部达标。BIG5 新增的 190 项结果均通过独立高精度参考值验证。

[性能与数值精度](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [BIG5 逐项结果](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.28.0/docs/big5-precision.csv)

## 3.27.1

- PsychPen met its accuracy targets for all 1,940 results across 77 tests on 21 public datasets. The error limit for all continuous statistics is now 10⁻¹². Six structural equation models cover 202 results, including latent mediation, serial mediation and tests of equal paths across groups.
- This release improves numerical precision in multifactor EFA, mixed models, CFA, SEM and latent profile analysis. The 90% confidence intervals for RMSEA under MLR and WLSMV now follow lavaan’s conventions.

[Benchmarks](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.27.1)

PsychPen 在 21 个公开数据集的 77 组测试中，1,940 项结果全部达标。所有连续统计量的误差上限统一为 10⁻¹²。结构方程模型共核验 6 组、202 项，涵盖潜变量中介、串联中介和跨组路径相等检验。

本版提高了多因子 EFA、混合模型、CFA、SEM 和潜在剖面分析的计算精度。MLR 和 WLSMV 的 RMSEA 90% 置信区间计算方式与 lavaan 一致。

[性能与数值精度](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [各组结果](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.27.1/docs/package-pass-rates.csv)

## 3.27.0

- Single-group CFA with ML or MLR and listwise deletion now fits covariances only, matching lavaan’s default. This changes SRMR, AIC and BIC. Set `meanStructure: true` to reproduce earlier results. Multigroup CFA with continuous indicators and FIML retain item intercepts.
- Single-group ordinal CFA now uses Delta, the lavaan default. Refitting a WLSMV model can change unstandardized loadings, their standard errors and Wald tests. Standardized loadings and model fit remain equivalent for regular solutions. Multigroup ordinal CFA continues to use Theta.
- PsychPen met the accuracy targets for all 468 results across 21 public datasets. This release improves single-factor EFA, McDonald’s ω, binary logistic regression and the probabilities and critical values used by Tukey HSD and Games–Howell.

[Benchmarks](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.27.0)

单组 CFA 使用 ML 或 MLR 并整行剔除缺失值时，默认只拟合协方差，与 lavaan 一致。SRMR、AIC 和 BIC 会随之变化。要复现旧版结果，可设 `meanStructure: true`。连续指标的多组 CFA 和 FIML 仍估计题目截距。

单组有序 CFA 改用 lavaan 默认的 Delta 参数化。用 WLSMV 复算旧模型时，非标准化载荷、标准误和 Wald 检验结果可能变化。模型正常收敛且解合理时，标准化载荷与拟合指标保持一致。多组有序 CFA 仍采用 Theta 参数化。

21 个公开数据集的 468 项结果全部达到精度标准。本版提高了单因子 EFA、麦克唐纳 ω、二元 Logistic 回归以及 Tukey HSD 和 Games–Howell 检验中概率与临界值的计算精度。

[性能与数值精度](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [逐项对照](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.27.0/docs/package-precision.csv)

## 3.26.2

- Ordinal and multinomial logistic regression now refine the final Newton step when it improves precision. Across 98 test models, the largest absolute coefficient or threshold difference from independently refined estimates fell from 1.62 × 10⁻¹² to 4.26 × 10⁻¹⁴.
- The agreement chart highlights the 17 results that differ from R by more than 10⁻⁶. Hatching marks the 14 where PsychPen was closer to an independent reference.

[Benchmarks](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.26.2)

有序和多项 Logistic 回归在收敛时按需补做一次牛顿迭代。在 98 组测试模型中，系数和阈值与独立精修结果的最大绝对差从 1.62 × 10⁻¹² 降至 4.26 × 10⁻¹⁴。

一致性图列出与 R 默认结果相差超过 10⁻⁶ 的 17 项结果，其中 14 项的 PsychPen 估计值更接近独立参考解，图中以浅灰斜纹标出。

[性能与数值一致性](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [逐项对照](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.26.2/docs/package-accuracy.csv)

## 3.26.1

- Mixed models estimate random intercept and slope variances more precisely, including models with AR(1) residuals and unevenly spaced visits.
- Latent profile analysis refines class proportions, means and variances after the log likelihood stabilizes, improving the precision of posterior probabilities and entropy.

[Benchmarks](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.26.1)

混合模型的随机截距和随机斜率方差估计更精确，也适用于随访间隔不等、残差呈 AR(1) 相关的模型。

潜在剖面分析在对数似然稳定后继续校准类别比例、均值和方差，提高后验概率和相对熵的计算精度。

[性能与数值一致性](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [逐项对照](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.26.1/docs/package-accuracy.csv)

## 3.26.0

- On an Apple M3, PsychPen was fastest after warm-up in all 72 tests across 21 public datasets. Median speedups were **19.2× over R** and **110× over webR**.
- Of 454 results, 347 were within 10⁻⁹ of R. Across 35 confirmatory factor models, standardized loadings differed from lavaan by at most 1.04 × 10⁻⁵.
- Item analysis now splits ties proportionally at group cutoffs. Changing the order of responses no longer changes item discrimination. The library also handles extreme probabilities and changes of scale more accurately.

[Benchmarks and numerical agreement](https://psychpen.leaf.place/docs/benchmarks/) · [npm](https://www.npmjs.com/package/psychpen/v/3.26.0)

在 Apple M3 上预热后，PsychPen 在 21 个公开数据集的 72 组测试中全部用时最短。相对 R 和 webR，中位加速倍数分别为 **19.2 倍**和 **110 倍**。

与 R 对照的 454 项结果中，347 项相差不超过 10⁻⁹。35 组验证性因子分析中，标准化载荷与 lavaan 最多相差 1.04 × 10⁻⁵。

项目分析按比例分配分组切点上的并列分数，调整答卷顺序不再影响区分度。极小概率和量尺变换下的计算更准确。

[性能与数值一致性](https://psychpen.leaf.place/docs/zh-CN/benchmarks/) · [逐项对照](https://github.com/LeafYeeXYZ/PsychPen/blob/v3.26.0/docs/package-accuracy.csv)

## 3.25.0

- Use `kmeans1d(values, k)` from `psychpen` or `psychpen/descriptive` to split one variable into groups with the smallest within-group sum of squares. The web app labels groups from 0 in ascending order. Recomputing an older K-means variable can change its groups or labels.
- The [documentation](https://psychpen.leaf.place/docs/) now includes comparisons with R and webR and a searchable [API reference](https://psychpen.leaf.place/docs/api/).
- Analysis forms now focus the first invalid field. Report previews and Word exports share one Markdown parser.

网页中的 K-means 离散化和统计库的 `kmeans1d(values, k)` 都选择组内平方和最小的分组，按数值从低到高编号，从 0 开始。重新计算旧的 K-means 离散变量时，分组或组号可能改变。

[文档](https://psychpen.leaf.place/docs/zh-CN/)提供与 R 和 webR 的性能对照，以及可搜索的 [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/)。提交分析表单时会定位到首个错误。报告预览和 Word 导出共用同一个 Markdown parser。

## 3.24.0

- Choose from [18 plot types](https://psychpen.leaf.place/docs/plots/), including histograms, paired plots, rainclouds, correlation heatmaps and forest plots. Set the print width and export SVG or PNG at 300 or 600 dpi. Grouped heatmaps and scatterplot matrices replace the 3D views.
- Add figures to Word and Markdown reports. Changing the data or settings blocks stale downloads. Regression results include coefficient plots with 95% confidence intervals.
- Use the [figure statistics API](https://psychpen.leaf.place/docs/api/modules/descriptive/) for bins, densities, quantiles, trend lines and intervals. The library has no runtime dependencies.

[绘图](https://psychpen.leaf.place/docs/zh-CN/plots/)支持 18 种统计图，新增直方图、配对连线图、雨云图、相关热图、森林图等。分组热图和散点图矩阵替代三维图。

按毫米设置图宽，保存 SVG 或 300、600 dpi 的 PNG。图形可与统计表一起导出 Word 或 Markdown。改动变量或版式后，须重新生成或撤销更改才能保存。线性回归可查看带 95% 置信区间的系数图。

[绘图统计量](https://psychpen.leaf.place/docs/zh-CN/api/modules/descriptive/) · [数值与浏览器验证](packages/docs/content/zh-CN/verification.md#3240-绘图验证) · [首页耗时](packages/docs/content/figures-landing.csv)

## 3.23.0

- Install [psychpen](https://www.npmjs.com/package/psychpen) with `npm install psychpen`. The typed, dependency-free ES modules cover all 48 statistical methods and power analysis. The web app shares the same source.
- On 240 simulated observations, median warm CFA time was 1.70 ms in PsychPen, 113.75 ms in R and 373.00 ms in webR. The largest absolute difference across 95 unrounded values was below 8.04 × 10⁻⁷.
- [API reference](https://psychpen.leaf.place/docs/api/) · [Benchmarks and numerical agreement](https://psychpen.leaf.place/docs/benchmarks/) · [Web app](https://psychpen.leaf.place)

通过 `npm install psychpen` 安装与网页版共用源码的 TypeScript 统计库。支持 48 种统计方法和检验力计算，提供完整类型声明，运行时零依赖。

240 行模拟数据的 CFA 预热后耗时中位数为 PsychPen 1.70 ms、原生 R 113.75 ms、webR 373.00 ms。对照 95 个未舍入数值，最大绝对差小于 8.04 × 10⁻⁷。首页 JS/CSS gzip 增加 16 B，[首次布局](packages/docs/content/package-landing.csv)中位数保持 37.1 ms。

[中文 API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [性能与数值对照](https://psychpen.leaf.place/docs/zh-CN/benchmarks/)

## 3.22.0

- Switch between English and Chinese beside the theme button. Analyses, plots, tools and exports use the selected language. Saved reports and source data retain their original text.
- Compact navigation keeps the active label visible. Disabled tabs have a distinct background. Reports focus on the current analysis.
- [User guide](https://psychpen.leaf.place/docs/) · [Timing data](packages/docs/content/language-benchmarks.csv)

中英文切换覆盖界面、统计报告、绘图、工具和导出。原始数据和历史报告保留原文。窄屏仅显示当前页文字，禁用项用底色区分。精简报告和手册，统一英文引用。

[中文手册](https://psychpen.leaf.place/docs/zh-CN/) · [验证记录](packages/docs/content/zh-CN/verification.md#3220-双语界面与报告)

## 3.21.0

- 完成验证性因素分析和结构方程模型迁移，覆盖 ML、MLR、FIML、有序指标 WLSMV、多组测量等价性与路径重抽样。48 个统计入口和检验力工具均在浏览器内完成计算，移除 webR 与运行时下载的 R 包
- 报告保留估计方法、样本、缺失处理、结果与必要提示，移除实现语言和引擎说明。CFA 与 SEM 报告省去单组中重复的组别列和 WLSMV 中不适用的信息准则。已归档的报告保留原文。统一报告编排的下拉框和退出键行为，使用模拟数据更新手册配图
- 240 行连续 CFA 首次报告从 1,746.3 ms 降至 10.3 ms，两组有序 CFA 从 14,907.9 ms 降至 74.3 ms，潜变量 SEM 从 1,965.8 ms 降至 12.6 ms。独立使用 CFA 或 SEM 时，本站 gzip 资源均减少 99.82%。第三阶段累计减少静态文件 48.61 MB（87.72%），首页 JS/CSS gzip 减少 3,471 B，全部 JS/CSS gzip 增加 4,708 B。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值验证](packages/docs/content/zh-CN/verification.md#验证性因素分析与结构方程)

## 3.20.0

- 用 TypeScript 在按需创建的 Worker 中运行探索性因素分析、总 Omega、多层线性模型和线性混合效应模型，46/48 个统计入口可完全脱离 webR。短量表自动减少默认因子数。混合模型按实际随访间距处理 AR(1)，不再为每个被试构造稠密相关矩阵
- 默认示例换成 300 行模拟数据，去掉博客来源链接。首页移除大图，标题和网站图标共用单色线条笔尖。简单中介示意图复用 Mermaid，统一量表计分、变量核对与追踪设置中的下拉框
- 240 行有序 EFA 首次报告从 4,757.9 ms 降到 50.3 ms，Omega 从 1,732.6 ms 降到 7.6 ms。169 行 HLM 和 LMM 首次均在 9 ms 内。四项单独使用的本站 gzip 资源减少约 99.89%，首页减少 1,339 B，全部 JS/CSS 增加 13,541 B。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值验证](packages/docs/content/zh-CN/verification.md#探索性因素分析总-omega-和-icc)

## 3.19.0

- 完成第二阶段。三种 Logistic 模型以及检验力与样本量的全部六种设计均使用 TypeScript。移除这两条计算路径的 R 脚本与 MASS、nnet 直接依赖。统计入口中 42/48（87.5%）可完全脱离 webR，另有独立的检验力工具
- 修正多项 Logistic 整体似然比检验的自由度，扣除仅截距模型的参数。已保存的报告保留原值，按原参数复算可获得修正结果。用 R 核对有序和多项模型 98 个设计、4,808 个原值，以及 4,158 组非中心分布概率和 192 组样本量设计
- 240 行有序与多项回归首次报告从 1,338.7–1,355.9 ms 降至 3.5–3.6 ms，五种检验力任务从 584.9–589.5 ms 降至 1.0–1.9 ms。单独调用时本站 gzip 资源分别减少 99.91% 和 99.94%。首页 gzip 减少 13 B，全部 JS/CSS 增加 2,015 B
- 对照[主线程与 Worker](packages/docs/content/worker-benchmarks.csv)的总耗时、回调等待与取消，保留三个中介入口和潜在剖面分析按次创建的 Worker。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)与[数值验证](packages/docs/content/zh-CN/verification.md#有序与多项-logistic)

## 3.18.0

- 二元 Logistic 改用 TypeScript，保留事件与分类参照组、优势比、区间、预测概率和分类表。有序与多项模式仍用 webR，完全原生入口维持 41/48
- 与 R 核对 134 个模型的 3,706 项拟合及预测结果。分类阈值处平局归为事件，避免浮点舍入翻转整组预测，增加对准完全分离的检查
- 240 行首次报告从约 778 ms 降至 2.1–2.6 ms，12,000 行复算耗时减少 90.4%–92.1%。单独使用所需的本站 gzip 资源从 13,387,222 B 降至 9,657 B，首页增加 28 B，全部 JS/CSS 增加 1,290 B。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值验证](packages/docs/content/zh-CN/verification.md#二元-logistic)

## 3.17.0

- 多重中介和有调节的中介改用 TypeScript Worker，支持并行与链式、组间差异、控制变量、模型 7 与 14。无需下载 lavaan 即可完成这两类分析，41/48 个统计入口可完全脱离 webR
- 沿用 R 的种子和整行抽样顺序。对照 787,476 个抽样行号及 96 个模型的 14,808 个数值，剔除及补抽次数一致
- 240 行重抽样 1,000 次，首次报告由 944.7–2,187.3 ms 降至 13.3–19.9 ms。单独调用的本站 gzip 资源减少 99.89%–99.92%，首页减少 13 B，全部 JS/CSS 增加 1,226 B。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值验证](packages/docs/content/zh-CN/verification.md#中介模型)

## 3.16.0

- 两因素方差分析、混合设计方差分析、ANCOVA、MANOVA 和 MANCOVA 改用 TypeScript。保留 III 型平方和、球形性校正、简单效应与交互图、调整均值、条件比较、四项多元检验及单变量后续检验。可完全脱离 webR 的统计入口从 35/48 增至 39/48（81.3%）
- 按单元格拟合两因素交互项，按组内残差估计共同斜率。完全拟合时避免将数值误差当作可检验的残差。球形性检验或部分多元近似 F 无法估计时给出提示
- 240 行练习首次生成报告从 596.7–630.7 ms 降至 1.2–2.2 ms，12,000 行复算耗时减少 93.0%–96.9%。单独调用的 gzip 资源降至 12,486–12,709 B（减少 99.91%），首页减少 4 B，全部 JS/CSS 增加 1,573 B
- 与 R 独立核对 358 个设计、65,590 个数值。两版 48 份练习报告、11 份结构化表格和 9 组绘图参数一致。详见[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值验证](packages/docs/content/zh-CN/verification.md)

## 3.15.0

- Mann–Whitney U、Wilcoxon 符号秩、Kruskal–Wallis H 和 Friedman 改用 TypeScript。保留单双侧、并列秩、配对零差、精确分布、正态近似、效应量和三种多重比较校正
- 48 个统计入口中，所有选项均无需 webR 的增至 35 个（72.9%），第一阶段比 3.12.0 增加 10 个。另有「工具」中的 Pearson 相关检验力
- 240 行练习首次生成四种秩检验报告分别耗时 0.8–1.7 ms，旧版为 634.9–791.9 ms。12,000 行重复计算耗时减少 95.3%–99.8%
- 单独运行任一秩检验，方法模块与首次计算共需的 gzip 响应体从 13,386,352 B 降到 11,136 B。首页 gzip 不变，全部 JS/CSS gzip 增加 1,059 B。附[逐轮数据](packages/docs/content/native-benchmarks.csv)和[数值对照](packages/docs/content/zh-CN/verification.md)

## 3.14.0

- Shapiro–Wilk 正态性检验、六种组内相关系数 ICC 与重复测量方差分析的球形性检验、GG 和 HF 校正、配对 Holm 比较全部改用 TypeScript。可完全脱离 webR 的统计入口由 28 项增至 31 项，共 48 项
- 评分与重复测量共用逐人累加的方差分解，ICC 不再下载 psych。对照两版 48 份练习，报告数值、结构化表格和绘图参数一致
- 本机 240 行练习首次计算从 586.3–1,524.8 ms 降至 1.0–1.6 ms，单次冷启动省下约 13.38–13.73 MB 本站 gzip 资源。ICC 另省去包索引和扩展包的 6 次请求。12,000 行重复测量再次计算耗时减少 95.4%
- 首页 gzip 减少 5 B，全部 JS/CSS gzip 增加 1,011 B。详见[数值复核](packages/docs/content/zh-CN/verification.md)

## 3.13.0

- McNemar 配对检验、偏相关矩阵、Welch 单因素方差分析及 Games–Howell 两两比较改用 TypeScript。全部选项均无需启动 webR 的统计入口从 25 项增至 28 项，共 48 项
- 「工具」中的 Pearson 相关可直接计算样本量、最小可检出效应和检验力，修复相关绝对值表头导致报告表格无法显示的问题
- Tukey 和 Games–Howell 共用原生学生化极差分布，移除 jstat-esm 依赖。提高 t 分布临界值精度，部分回归区间及 Johnson–Neyman 边界末位可能变化。修复多重比较中无法检验的项目干扰其他 p 值校正的问题
- 本机生产构建对测中，四项计算首次生成报告从 583.0–595.9 ms 降至 0.5–4.0 ms，每次独立冷启动约少传 13.38 MB（gzip）。12,000 行偏相关矩阵重复计算耗时减少 94.6%
- 全部 JS/CSS 的 gzip 体积减少 440 B，首页增加 25 B，其他分析仍按需加载 webR。详见[数值对照](packages/docs/content/zh-CN/verification.md)

## 3.12.0

- 修复深色模式下三维图的坐标轴文字对比度，切换主题时同步更新。按图表类型加载组件，退出三维图时主动释放支持回收的 WebGL 上下文
- 二维图、三维图与报告插图共用保存按钮，异步编码 PNG 并释放临时画布。新增导出图片解码和图层检查
- 精简统计报告渲染，保留表格、上下标和显著性标记。移除两项报告公式依赖，助手仍可显示数学公式
- 简化回归和 Bootstrap 计算，删除重复排序、通用矩阵接口与未使用的计算入口。性能对照补充回归和简单中介的数据
- SAV 直接从原文件读取数值并生成数据行，减少大表内存副本。修复未指定测量尺度时一律显示“称名”的问题，补充跨块中文、长变量名、标签和缺失码测试
- 工作区用同一次事务读取数据、处理步骤与记录，修改量表时减少重复运算。大表操作显示进度后尽快继续，取消时清理等待中的回调

## 3.11.0

- 首页按需加载工作区，统一表头和表格的显示时机，减少入口文件和重复打包的表格解析代码
- 合并数据整理步骤，复用数值列排序缓冲区和 Pearson 各列摘要。连续切换筛选条件仅更新处理步骤，恢复时沿用种子，兼容旧数据
- 表格读写均在独立线程中运行，导出可取消，成功、异常、取消与离开页面时释放资源。清除或更换数据后，初始状态不再保留旧数据
- 增加性能对照及复测方法，在浏览器逐一检查四种导出格式及后台任务回收

## 3.10.0

- 统计与绘图支持展开结果、Esc 返回设置，宽表滚动时保留首列，补齐组合绘图控件的无障碍名称
- 统计结果可直接编排，手机分别查看图表、编辑和预览。分析记录可按方法和变量组合查找，勾选与批量操作限于匹配项
- 统计菜单增加最近使用，绘图与统计可按 / 搜索，通用变量选择框支持按变量标签、角色和测量尺度搜索

## 3.9.0

- 在分析记录里勾选结果、排列图表、调整精度与显著性、添加注释，核对筛选和样本差异后导出可编辑 Word 或 Markdown
- 描述统计、相关、回归和中介等 11 个入口保留未取整表格，支持复制到电子表格、区间分列与跨页表头，其他方法和旧记录沿用原显示精度
- AI 解读可定位本轮实际计算报告和表格行，提示无法定位的引用及历史结果
- 统一 48 个统计入口的用途、别名、依赖和示例，加入 240 行模拟练习数据与逐项验证

## 3.8.0

- 新增变量核对、量表计分与模板。可确认 SAV 值标签、缺失编码和区间，逐行核对反向、有效题数、越界、直线作答和作答时长。
- 支持按被试与时点检查重复、各波流失和组别变化，转换宽长表并保留源行号。内置 12 行合成问卷和[操作教程](https://psychpen.leaf.place/docs/zh-CN/variables/#追踪与宽长转换)。
- 分析记录可对照两份报告，复算计分与转换步骤。潜在剖面后验概率可选择唯一标识在本地核对和导出。
- 分析记录移至结果栏顶部，统一提示、说明和标签的段末标点。移除词云图、分词线程与相关依赖，保留 11 种图表。

## 3.7.0

- 为 48 个统计入口增加本机分析记录。可回看手动与助手报告、恢复参数、查看数据修订和模型设置、比较前后样本数，并依次复算或取消。
- 支持预览、导出和重新导入 JSON 步骤。按原表摘要核对数据，重放缺失处理、插值、子变量、计算列及筛选。随机抽样和简单中介 Bootstrap 可以指定种子。
- 增加助手发送预览，支持限制可见变量、隐藏筛选及关闭工具读取。分析记录不保存逐行后验概率。

## 3.6.1

- 超过 1 MiB 的文件改由独立线程解析，可在读取时取消。纯描述和筛选复用源行，减少重复存储和内存副本。
- 统一表单校验聚焦、选择器键盘反馈与触屏操作区域。
- 新增可重复的浏览器资源回收检查、会话异常与重试测试和独立 R 数值复核脚本。真实 R 测试会输出所用版本。

## 3.6.0

### 多层、追踪和潜在剖面

- 新增多层线性模型（HLM）。支持零模型 ICC、组内与组间效应分解、随机斜率和跨层交互。
- 新增线性混合效应模型（LMM）。支持追踪长表、线性或分类时间、组别与时间交互、AR(1) 残差和预测轨迹图。
- 新增潜在剖面分析（LPA）。比较 1 至 8 类连续高斯混合模型，报告信息准则、相对熵、起点稳定性和分类不确定性，支持下载逐行后验概率。
- 首页增加两份模拟数据。AI 助手可以调用三个新模型，并在用户确认后打开指定示例。逐行后验文件仅在当前统计页提供。

### 界面与加载反馈

- 统一分析、绘图、变量处理和检验力规划的表单、操作栏、图标与明暗主题。变量处理可预览所选列的当前设置、有效记录和缺失数。
- 启动、导入、工作区切换、计算、绘图和 AI 回复加入统一的动态进度提示，适配减少动态效果偏好。手机上提交后自动显示计算区域。
- 修复快速改变图表容器尺寸时可能出现的重复布局，改善宽表和窄屏助手设置的显示。

### 资源管理

- Omega 与其他 R 方法共用可取消的会话管理。最多保留一个空闲实例，闲置 60 秒或更换数据集时释放。
- 简单中介、潜在剖面和词云分词在独立 Worker 中运行。完成、出错、取消和离开页面时清理任务与监听。测试文件串行运行，降低同时启动多个 R 环境带来的内存峰值。

## 3.5.0

### 新功能

- 新增有调节的中介分析。支持第一阶段和第二阶段调节、连续和二分类调节变量，报告条件间接效应、调节中介指数与 Bootstrap 区间。
- 新增路径与结构方程模型。可用下拉框定义测量模型和结构方程，比较多组路径，查看间接效应、总效应和解释量。
- 连续调节支持指定探查点和 Johnson–Neyman 显著区间。CFA 增加 CR、AVE、HTMT 和强等价模型的潜均值比较。
- 修正 CFA 与 SEM 在部分校正拟合统计量下 RMSEA 区间上限异常为零的问题。

### AI 助手

- 移除硅基流动预设。Ollama、DeepSeek、阿里云百炼和 OpenAI 分别预填 `qwen4:latest`、`deepseek-flash`、`qwen4-max` 和 `gpt-6.3-astra`。升级保留已有配置。
- 官方 OpenAI 的 GPT-6 系列使用 Responses API，支持流式回复和连续调用统计工具。其余接口沿用 Chat Completions。

## 3.4.0

### 新功能

- 新增 12 个统计入口和一项无需导入数据的检验力工具。支持事前样本量、灵敏度分析和预期检验力，按流失率换算招募人数。
- 支持 Welch 方差分析与 Games–Howell、ANCOVA、MANOVA 和 MANCOVA，新增偏相关矩阵、两独立组相关比较、Shapiro–Wilk 和 McNemar 检验。
- 支持二元、有序及多项 Logistic 回归和 ROC 曲线。新增项目分析、六类 ICC、Cohen’s κ 与加权 κ。

### 改进

- 重复测量增加球形性检验、GG 和 HF 校正、Holm 配对比较。单因素方差分析的 Tukey 比较支持组间人数不同。
- 相关矩阵可校正多重比较，2×2 交叉表增加优势比与区间，多元及分块回归增加 HC3 稳健推断与 Cook 距离。
- AI 助手、方法搜索、报告与使用手册同步更新。

## 3.3.0

### Features

- 新增 14 个统计入口，支持频数与 χ² 拟合优度、交叉表与 χ² 独立性、Spearman 相关、四种秩检验、两因素与混合设计方差分析、分块回归、调节效应、多重中介、EFA 和 CFA。2×2 交叉表同时给出 Fisher 精确检验。
- 支持平行分析、碎石图、多组测量等价性、回归诊断、简单斜率和交互图。多重中介可指定并行或链式路径、控制变量与分组，比较组间效应差。
- AI 助手支持全部 31 个统计入口。可在统计页继续调整参数，分别下载 Markdown 报告与 PNG 图表。

### Improvements

- 绘图和统计改为按类别浏览，支持用途提示、跨分类搜索、中英文别名和键盘导航。
- 简单中介在直接与间接效应反向或总效应不稳定时提示谨慎解释中介比例。
- 使用手册按任务拆分到 [docs](https://psychpen.leaf.place/docs/zh-CN/)，新增[统计方法和计算引擎对照表](https://psychpen.leaf.place/docs/zh-CN/statistics/)。项目首页末尾只保留最新版引用。

## 3.2.0

### Features

- AI助手支持在对话中渲染 Mermaid 图。讲解统计量和分析流程时，助手会主动使用 LaTeX 公式和流程图。复制回答时保留原始 Markdown。

### Improvements

- 聊天输入栏仅用文字显示上下文占用和缓存命中率。没有实测输入量时标注估算值，接口未提供缓存统计时省略命中率。
- 改进中文 Markdown 排版、流式回复和代码高亮。宽表、长公式和代码块可以单独横向滚动。

### Bug Fixes

- 修复聊天有序列表的编号被裁切、滚动条未贴紧抽屉右缘的问题。
- 修复夜间模式下助手和统计页的报告白底白字问题。手动切换主题时，代码高亮和原生滚动条也会随之更新。

## 3.1.0

### Features

- AI助手贯通数据、变量、绘图、统计和工具五个工作区，支持 17 种统计分析和 12 种图表。可以读取当前报告和绘图参数，接着调整图表或导出结果。
- 对话输入预计达到 40 万 tokens 时，助手会调用当前模型一次，压缩较早的对话，目标约 20 万 tokens。原文和完整报告仍可查看。用量面板分别显示输入、缓存命中率和压缩消耗。

### Improvements

- AI助手与手动操作共用统计、绘图和变量处理逻辑。加载示例、修改数据及导出文件前逐项确认，支持停止和重新编辑问题。
- 固定系统提示和工具定义，仅在新消息中补充工作区变化。模型压缩失败时自动改用本地摘录。

### Bug Fixes

- 数据或筛选条件改变后标明历史结果，避免过期的分析报告覆盖用户刚完成的操作。
- 修复回归完全拟合时的显著性判断、极小斜率的方程显示和分组图表排序问题。

## 3.0.0

### Features

- 将 psychlib 和 psychsheet 的统计与表格处理功能整合到 PsychPen，重构数据、变量、绘图、统计和工具五个工作区。
- AI助手支持一元线性回归。服务配置统一放在助手窗口，新增本机 Ollama 预设，示例模型为 `qwen4:35b-a3b`。

### Improvements

- 数据表和变量表铺满工作区。桌面端将行列数、数据操作和方法选择放入顶栏，统一按钮样式，方法选择框支持键盘和触控操作。
- 首页用虚线边框标出文件拖放区域，更新示例数据来源链接。
- 迁移至 Cloudflare Workers。推送到 `main` 后自动执行代码检查、测试、构建和部署。

### Bug Fixes

- 修复拖动表格横向滚动条时的延迟和统计结果的样式问题。

## [2.10.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.9.0...v2.10.0) (2025-11-23)

### Features

- 实时显示R语言模块的加载进度 ([1699e88](https://github.com/LeafYeeXYZ/PsychPen/commit/1699e887b94f9809b44006047d516f0a0e475b5d))

### Bug Fixes

- 将 ant-design 升级至 6.0 并修复一系列样式错误 ([7676548](https://github.com/LeafYeeXYZ/PsychPen/commit/7676548d50a077e8576385c8b2331b5d2329ad0d))
- 将 ant-design-x 升级至 2.0 并修复配置冲突 ([220a88c](https://github.com/LeafYeeXYZ/PsychPen/commit/220a88c6f839bfd2cd982f9725fe55e34ce6a680))
- 修复主页数据显示的格式问题 ([dbd4a4b](https://github.com/LeafYeeXYZ/PsychPen/commit/dbd4a4b8e56d599617dcfed395a896e778d1ca26))

### Improvements

- 改进代码分块以加快加载 ([ebd1471](https://github.com/LeafYeeXYZ/PsychPen/commit/ebd1471137c0f3baa531f7b45eda5200ea6dc928))
- 减少加载消息的视觉干扰 ([12ce29d](https://github.com/LeafYeeXYZ/PsychPen/commit/12ce29dfad8b4b722b8970bfebd932447c0910a5))
- 优化简单中介分析的结果说明 ([9362b5a](https://github.com/LeafYeeXYZ/PsychPen/commit/9362b5ae792f37cdff4648ab1ee563e9b735dfc4))
- 优化简单中介分析的结果说明 ([314ad60](https://github.com/LeafYeeXYZ/PsychPen/commit/314ad6094499ad43932e27e7f2e57f848bd0c15c))
- 优化简单中介分析的结果说明 ([b8e1416](https://github.com/LeafYeeXYZ/PsychPen/commit/b8e14164cd445858db26dda139ffcadf6c7ee950))
- 优化同质性信度检验的分组显示 ([7e77170](https://github.com/LeafYeeXYZ/PsychPen/commit/7e77170831b53c6ea35c5676422c74db70510949))
- 优化webR加载时的错误处理 ([18e0eb5](https://github.com/LeafYeeXYZ/PsychPen/commit/18e0eb5b1aedbb3b042b81e9460bd54b41de8088))
- 预加载部分R包, 优化使用体验 ([344841b](https://github.com/LeafYeeXYZ/PsychPen/commit/344841b6a0454ab068d2d7f42c6efa568194bfbe))

## [2.9.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.8.0...v2.9.0) (2025-08-14)

### Features

- 改变词云图分词方式，支持更大的文本量 ([5133733](https://github.com/LeafYeeXYZ/PsychPen/commit/51337336e3c0d773826fb5dba01b3045079b25bf))
- 计算Omega系数现在可以在本地进行 ([a18b42b](https://github.com/LeafYeeXYZ/PsychPen/commit/a18b42bb3b41056a2060e05199b1ad6c731c475c))
- 新增堆叠折线图 ([2ac7f29](https://github.com/LeafYeeXYZ/PsychPen/commit/2ac7f2987c28c88c5c0e1ca0c94e8a01cc68fea1))
- 优化方差分析事后检验的显示方式 ([3d0ba72](https://github.com/LeafYeeXYZ/PsychPen/commit/3d0ba72af42fe7dc51b7d142540e780835a7e1f3))
- 允许设置折线图的Y轴范围 ([907351c](https://github.com/LeafYeeXYZ/PsychPen/commit/907351c83204eee90da349a63ca616d40febf23c))

### Bug Fixes

- 修复复杂表达式在执行过程中的潜在问题 ([28e7698](https://github.com/LeafYeeXYZ/PsychPen/commit/28e7698edd19a1e77743c67a63719f93cfeb5cf2))
- 修改特定数值的P值可能显示异常的问题 ([7dec2a7](https://github.com/LeafYeeXYZ/PsychPen/commit/7dec2a7fff2430b8553a246a89738568ec764d3d))

### Improvements

- 引导AI助手优先使用单样本KS检验进行正态分布检验 ([17fa8b7](https://github.com/LeafYeeXYZ/PsychPen/commit/17fa8b75d38764bd65d03adfc8c0f48f67190f91))
- 优化数据界面显示 ([82f0e1b](https://github.com/LeafYeeXYZ/PsychPen/commit/82f0e1b5f02fe4562b5c677e9200b01e5d8b0ca0))
- 优化值嵌入逻辑 ([877fa22](https://github.com/LeafYeeXYZ/PsychPen/commit/877fa2270ff81654ef211260d924e00d0b0cb597))
- 优化Bonferroni事后检验的P值显示 ([d13e00e](https://github.com/LeafYeeXYZ/PsychPen/commit/d13e00e3f9eb1387dec77700b1c7342eb042d4c6))

## [2.8.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.7.0...v2.8.0) (2025-07-06)

### Features

- 不再将统计结果直接包含在AI助手上下文, 而是由AI主动调取 ([f98eb35](https://github.com/LeafYeeXYZ/PsychPen/commit/f98eb354bddf9d334416ca77e7cba7955656c982))
- 过滤器会同时显示可用和排除数据条数 ([85e3cb3](https://github.com/LeafYeeXYZ/PsychPen/commit/85e3cb370d867da9a68e769924dbcf25de24b677))
- 将具体页面的操作方法在跳转后再给到AI助手, 降低Token消耗 ([2ade96c](https://github.com/LeafYeeXYZ/PsychPen/commit/2ade96cc4d3cb5a41546545c52ec9bc453cc36c7))
- 修改默认推荐AI模型 ([e18e063](https://github.com/LeafYeeXYZ/PsychPen/commit/e18e063774deac5c1d5ea4664e8b3f4e84bcd1ab))
- 自定义导出支持Markdown格式 ([0aab910](https://github.com/LeafYeeXYZ/PsychPen/commit/0aab910abdf1cbcba874a5ef5eae03a9ed3e1161))
- AI助手现在可以直接操作三种正态分布和方差齐性检验 ([a12006f](https://github.com/LeafYeeXYZ/PsychPen/commit/a12006f117e8e29a169f0198d640ae43adfda4bd))

### Bug Fixes

- 新增多条Biome规则，修复循环引用等问题 ([388909e](https://github.com/LeafYeeXYZ/PsychPen/commit/388909ec52de6e669d48e1a14b8d824ad0351e68))
- 修复多元线性回归t值显示异常的问题 ([d8ac989](https://github.com/LeafYeeXYZ/PsychPen/commit/d8ac989ecec78fa29bd9d6749cb596eff3140fde))
- 修复计算变量结果无法为缺失值的问题 ([6bd6be7](https://github.com/LeafYeeXYZ/PsychPen/commit/6bd6be7967dbf4566eddd66c2740901733cdab04))
- 修复夜间模式下加载界面的样式异常 ([1943952](https://github.com/LeafYeeXYZ/PsychPen/commit/1943952216511059474d57312f9c254d40f4dca9))
- 修复夜间模式下加载界面的样式异常 ([078a35d](https://github.com/LeafYeeXYZ/PsychPen/commit/078a35d262995fc1414fc98c0cd5eb778a44499b))
- 修复一处推荐模型与描述不一致的问题 ([89ea54a](https://github.com/LeafYeeXYZ/PsychPen/commit/89ea54a96e935f0a13a2bb4e3f1176681482b1dc))
- 修复KS检验和峰度偏度检验混淆的问题 ([43ffd8f](https://github.com/LeafYeeXYZ/PsychPen/commit/43ffd8fb01879d40267194eadf19c036e9ed7206))

### Improvements

- 词云图现在无需开启分词也可以使用过滤器 ([87a0ade](https://github.com/LeafYeeXYZ/PsychPen/commit/87a0adef5e8ddd2a2b4a9bb002c9112e9083c088))
- 精简输入给AI助手的文档, 降低推理成本 ([388d33a](https://github.com/LeafYeeXYZ/PsychPen/commit/388d33af8eb1b530d0185afb03e7695caeda34fc))
- 优化加载动画 ([09c355b](https://github.com/LeafYeeXYZ/PsychPen/commit/09c355be8a85cf06a174f0b603956b99cc6ac7c5))
- 优化提示词 ([ec6b3bc](https://github.com/LeafYeeXYZ/PsychPen/commit/ec6b3bc0a24ce4f297d7fbbd1579a2d7b61232d6))
- 优化AI设置界面的描述 ([4e4f71a](https://github.com/LeafYeeXYZ/PsychPen/commit/4e4f71a24b0d529854fe4830be2cb0bc8f9822bf))
- 优化AI助手输出公式效果 ([ae5396b](https://github.com/LeafYeeXYZ/PsychPen/commit/ae5396b6e46c69f95a53a9ad41e373e8784db861))
- 优化AI助手输出公式效果 ([e5f6933](https://github.com/LeafYeeXYZ/PsychPen/commit/e5f69331ba8fd86b356138bb439f157b6918f7af))
- 优化AI助手输出公式效果 ([70300da](https://github.com/LeafYeeXYZ/PsychPen/commit/70300da807a523b4664c0b600769dfbff120a385))
- 优化AI助手输出公式效果 (真) ([2fb3b5f](https://github.com/LeafYeeXYZ/PsychPen/commit/2fb3b5f134e2a3687fa1562af6d92be9b6c382bd))
- 优化AI助手行内公式显示 ([d691c2b](https://github.com/LeafYeeXYZ/PsychPen/commit/d691c2b318482a213be25b55072406efb74bddc2))
- 优化T分布动态分布的用户体验 ([4df4f2e](https://github.com/LeafYeeXYZ/PsychPen/commit/4df4f2e131efc6c72febd080d9b47ffd5e5964c2))
- SEO优化 ([d64712e](https://github.com/LeafYeeXYZ/PsychPen/commit/d64712ecddba5177f43b4883d57082ce66a036a2))
- SEO优化 ([21843a6](https://github.com/LeafYeeXYZ/PsychPen/commit/21843a6d2e943fb2a940e3148a730f7f62a790c0))

## [2.7.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.6.0...v2.7.0) (2025-05-05)

### Features

- 改用zod进行运行时类型检查 ([7f7e7bf](https://github.com/LeafYeeXYZ/PsychPen/commit/7f7e7bf118a267228e69ebf0969081af225b2f5a))
- 适配推理模型 ([5679f3a](https://github.com/LeafYeeXYZ/PsychPen/commit/5679f3ade73e2751cb9bc87df33789fbdd9afc35))
- 新增主流平台的AI辅助设置一键填写 ([c50ce9d](https://github.com/LeafYeeXYZ/PsychPen/commit/c50ce9d3502ca27cca63e665f979924a236ff45a))
- AI助手支持使用自定义代码生成自定义数据并导出 ([7ae6204](https://github.com/LeafYeeXYZ/PsychPen/commit/7ae6204d562afbe1b005a0bc1ad76c0cf714ccc4))

### Bug Fixes

- 修复自定义导出组建的一处描述错误 ([2d13e94](https://github.com/LeafYeeXYZ/PsychPen/commit/2d13e9485af24f41c197895a40663a41e5da7b06))

### Improvements

- 抽象函数调用参数检查, 提供更详细的错误信息 ([77c54da](https://github.com/LeafYeeXYZ/PsychPen/commit/77c54da196b8984e23fd527e75e7c67989aa29a9))
- 精简输入给AI助手的文档, 降低推理成本 ([1acf944](https://github.com/LeafYeeXYZ/PsychPen/commit/1acf944547026398b3410587caa24f5534d698c9))
- 使用 new Function 代替 eval 以提升性能和安全性 ([dfcb34d](https://github.com/LeafYeeXYZ/PsychPen/commit/dfcb34d35045b810ae7c2e432f24ec964d8afcd6))
- 优化统计结果的显示格式 ([40d2df8](https://github.com/LeafYeeXYZ/PsychPen/commit/40d2df86a5d84aa1b2de632c97324b44784d2288))

## [2.6.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.5.0...v2.6.0) (2025-04-26)

### Features

- 提供更详细的AI助手设置指引 ([6f5effa](https://github.com/LeafYeeXYZ/PsychPen/commit/6f5effa2eaaa9358d2f07f9195d0731e0224b069))
- 优化表达式显示, 并将检查小括号匹配情况 ([755abf1](https://github.com/LeafYeeXYZ/PsychPen/commit/755abf19a5c147a07873bc9aa403283302c1d53e))
- AI助手现在可以获取到过滤器信息 ([932690e](https://github.com/LeafYeeXYZ/PsychPen/commit/932690e39f42bead1a39211664b9295ee5fee75c))
- AI助手现在可以直接操作简单中介效应分析, 并在聊天界面显示结果 ([95d70c0](https://github.com/LeafYeeXYZ/PsychPen/commit/95d70c08521302f6a039ffa2a8d2db63c50ce05c))
- AI助手现在可以直接操作四种T检验 ([638e959](https://github.com/LeafYeeXYZ/PsychPen/commit/638e95983be125d60aa8c7172854d5ef37061625))

### Bug Fixes

- 修复部分图表的点大小设置宽度问题 ([03964e4](https://github.com/LeafYeeXYZ/PsychPen/commit/03964e49fc7d493c0e969340d76237dfac98d28d))

### Improvements

- 更新表格组件, 降低打包体积 ([0829dac](https://github.com/LeafYeeXYZ/PsychPen/commit/0829dace765d632548d81e1661d3c00368529836))
- 减少函数调用组件的Effect ([5e963e1](https://github.com/LeafYeeXYZ/PsychPen/commit/5e963e1a8ca0514895e75b2d1d50923f314ee195))
- 使用Ant Design兼容包恢复按钮波纹效果 ([56d69e6](https://github.com/LeafYeeXYZ/PsychPen/commit/56d69e6bdb628a2c8fcb5d3fc8af0ad81f2edd90))
- 提升设置组件的稳定性 ([110a267](https://github.com/LeafYeeXYZ/PsychPen/commit/110a267bdc9487c45e9f00d536eedd56ea809813))
- 优化输入给AI助手的文档, 降低推理成本 ([922ca98](https://github.com/LeafYeeXYZ/PsychPen/commit/922ca98aae592e40cb5d8534dac72aaeb904b54e))

## [2.5.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.4.0...v2.5.0) (2025-04-06)

### Features

- 统计参数添加斜体效果 ([1c3f68a](https://github.com/LeafYeeXYZ/PsychPen/commit/1c3f68a20fd86b7fa160832274ea16917d6ef4aa))
- 现在可以在AI助手回答完成前取消本次请求 ([4c181ba](https://github.com/LeafYeeXYZ/PsychPen/commit/4c181ba06bd0556f9df49451ffccb0f5d456a067))
- 现在统计结果的数字默认显示为APA格式 ([7f88f88](https://github.com/LeafYeeXYZ/PsychPen/commit/7f88f881eeaf5de3cd3e4f672a68061960d2fc50))
- 允许删除和复制AI助手的消息 ([2519a42](https://github.com/LeafYeeXYZ/PsychPen/commit/2519a4251aae721cfa43cdb9937737a0bc3546e3))
- AI助手在没有消息时新增示例提示词 ([7d0fc77](https://github.com/LeafYeeXYZ/PsychPen/commit/7d0fc77a42ff852feb67a22aa111f55b90e10e8a))

### Bug Fixes

- 修复未将数据格式升级同步到本地存储的问题 ([4d8bfd3](https://github.com/LeafYeeXYZ/PsychPen/commit/4d8bfd38a8704c4b3b37bb18f9eef30ead8cb307))
- 修复在有变量被过滤时计算变量失败的问题 ([8637103](https://github.com/LeafYeeXYZ/PsychPen/commit/8637103af7366f64d4ac2d233f585758bd2c9ec3))

### Refactoring

- 重构数据管理类型判断系统, 提升类型安全性 ([2c66606](https://github.com/LeafYeeXYZ/PsychPen/commit/2c6660653359b72275f473e723a4849e10282232))

### Improvements

- 移除不必要的类型转换, 提高计算性能 ([d5885a2](https://github.com/LeafYeeXYZ/PsychPen/commit/d5885a276674ddb61fa5be59af8317083533c600))
- 优化数据类型转换和判断逻辑 ([62a87ee](https://github.com/LeafYeeXYZ/PsychPen/commit/62a87ee66155455db412ad312fe98e3854b88ad3))

## [2.4.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.3.0...v2.4.0) (2025-04-02)

### Features

- 导入数据界面新增使用手册链接 ([8b5327e](https://github.com/LeafYeeXYZ/PsychPen/commit/8b5327e0a8f09e806de0de0a0facf28af905a4ec))
- 统计分析界面新增导出结果按钮 ([6a96822](https://github.com/LeafYeeXYZ/PsychPen/commit/6a968222229ef81e29261aaa948a1fc59a15f036))
- AI助手现在可以看到变量的q1和q3 ([6b2f059](https://github.com/LeafYeeXYZ/PsychPen/commit/6b2f059e3ace8df403ee3f8bcc90865e07f4fd51))

### Bug Fixes

- 现在过滤表达式错误后将直接抛出错误而不是过滤掉数据 ([cf16648](https://github.com/LeafYeeXYZ/PsychPen/commit/cf16648e672fd7f7bdb0691fe1a24e2b43b9ca96))
- 现在过滤表达式中的变量值可以为缺失值 ([4a3fb74](https://github.com/LeafYeeXYZ/PsychPen/commit/4a3fb74b1203203b67bdbfcfdde2704fead2e7ea))
- 修复暗色模式下部分颜色错误 ([99406a6](https://github.com/LeafYeeXYZ/PsychPen/commit/99406a60fadf58912ec161247fbca71c6f8ea79b))
- 修复AI助手应用过滤变量之后加载提示未消除的问题 ([3f87490](https://github.com/LeafYeeXYZ/PsychPen/commit/3f8749018d353490988c9917c23e1d99e65d6627))

### Refactoring

- 重构项目文件结构, 为加入更多AI功能做准备 ([68aa1c6](https://github.com/LeafYeeXYZ/PsychPen/commit/68aa1c6e3e6f51fdb1efb9a6f53e04bf9f81edb1))

## [2.3.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.2.0...v2.3.0) (2025-03-30)

### Features

- 新增全局错误捕获机制 ([6191b63](https://github.com/LeafYeeXYZ/PsychPen/commit/6191b63d9989a2fa861a2b829f07e514a9d1e89f))
- 新增示例数据, 可直接点击导入 ([9756da2](https://github.com/LeafYeeXYZ/PsychPen/commit/9756da22833dd01af9a0d06e0680ee79deca5fb1))
- AI助手现在可以操作缺失值定义和插值 ([734e29a](https://github.com/LeafYeeXYZ/PsychPen/commit/734e29a9284081f5281dca68341f031192bbdd00))
- AI助手现在可以进行连续函数调用 ([95f324b](https://github.com/LeafYeeXYZ/PsychPen/commit/95f324b9765289355a3a2f6c36f476f46d8aabbf))

### Bug Fixes

- 修复离开页面后未正确清理统计结果的问题 ([d25d432](https://github.com/LeafYeeXYZ/PsychPen/commit/d25d432fc0ffa898e981cd09a083d87a5eddc340))
- 修改AI助手验证方法, 减少和明确错误 ([18057e0](https://github.com/LeafYeeXYZ/PsychPen/commit/18057e0721eba8455507ef5552238b6bf46bca9b))

## [2.2.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.1.0...v2.2.0) (2025-03-25)

### Features

- 简单中介效应分析新增每一个参数的置信区间 ([95911ea](https://github.com/LeafYeeXYZ/PsychPen/commit/95911eaf0e26f0be51b474d79400f5fc99293caf))
- 描述统计新增统计量“总和” ([3e74c41](https://github.com/LeafYeeXYZ/PsychPen/commit/3e74c413f03785bdfa4b228fcf4cc0aeb596a761))
- 使用 biome 代替 prettier 和 eslint 并新增数项运行时类型检查 ([7f581e5](https://github.com/LeafYeeXYZ/PsychPen/commit/7f581e556f64152c42d79e4f5982544bac491992))
- 新增开发调试组件 ([81e70c6](https://github.com/LeafYeeXYZ/PsychPen/commit/81e70c6b47c49ef4ecc92f9961c457e418e4f5e3))
- 新增序列多元线性回归 ([08d9364](https://github.com/LeafYeeXYZ/PsychPen/commit/08d93649dff75ce8416d951adf225b3aaef54fa2))
- 新增逐步多元线性回归 ([f8add9c](https://github.com/LeafYeeXYZ/PsychPen/commit/f8add9c17aa8ee0f1eae88953080a355abcefbb1))
- 支持渲染AI助手输出的 TeX 公式 ([cb35355](https://github.com/LeafYeeXYZ/PsychPen/commit/cb353553a2ea03d2e04ac5b35cb7b83196a20b37))
- 重构统计结果渲染方式, AI助手现在可以获取当前统计结果 ([4c546e5](https://github.com/LeafYeeXYZ/PsychPen/commit/4c546e51d5de6dc65acb78df5ec70b3bc6b26a2d))
- AI助手现在可以知道用户当前所在页面 ([2c267b5](https://github.com/LeafYeeXYZ/PsychPen/commit/2c267b5e726c2c98e8f3f7fa9143cf604e01ac11))

### Bug Fixes

- 修复 JSON Schema 错误 ([502c2d3](https://github.com/LeafYeeXYZ/PsychPen/commit/502c2d384212f43ee47d8b297b098ff730ba9083))
- 修复保存图表时 oklch 颜色格式不支持的问题 ([5e36cac](https://github.com/LeafYeeXYZ/PsychPen/commit/5e36cac8fc4fa98d021016572244c2204b3ee322))
- 修复出错后系统未正常解除禁用状态的问题 ([39856b4](https://github.com/LeafYeeXYZ/PsychPen/commit/39856b40e6b6a6886b5eafd978fa89d46c166c98))
- 修复词云图无法关闭切分的问题 ([7a62ab7](https://github.com/LeafYeeXYZ/PsychPen/commit/7a62ab7cb143371e6678223bb91e8b31b46f0ada))
- 修复函数调用时的错误未捕获问题 ([084c7e9](https://github.com/LeafYeeXYZ/PsychPen/commit/084c7e933bc9676cecb59a84a9147d1e8aace123))
- 修复计算变量函数返回值错误的问题 ([f11349e](https://github.com/LeafYeeXYZ/PsychPen/commit/f11349e58fdc56262ed15faf2cf82ca5d48362b0))
- 修复子变量重复生成的问题 ([dec7f71](https://github.com/LeafYeeXYZ/PsychPen/commit/dec7f71f7b2545e6a358d5c341dad1205eb70e05))
- 移除废弃的接口调用 ([1283a91](https://github.com/LeafYeeXYZ/PsychPen/commit/1283a91a6df9ce06d2050efb0c37e05350163b3c))

### Improvements

- 修改默认 Bootstrap 抽样次数为 5000 ([64a7500](https://github.com/LeafYeeXYZ/PsychPen/commit/64a750043bf2e1c970f690f288313eafac75251e))
- 优化 AI 助手工作流程 ([c0305ed](https://github.com/LeafYeeXYZ/PsychPen/commit/c0305ed6042c5ec9dfc6aee0793b1e0c08aad4b7))
- 优化函数调用参数验证和错误处理 ([1fa38ee](https://github.com/LeafYeeXYZ/PsychPen/commit/1fa38ee903f84532f0f936bd5fa33362f0d6947e))
- 优化全局状态使用, 减少重新渲染 ([37cf99f](https://github.com/LeafYeeXYZ/PsychPen/commit/37cf99febe756599ea5153bfcbf98edbe9992be1))
- 优化小规模模型函数调用的稳定性 ([27108d1](https://github.com/LeafYeeXYZ/PsychPen/commit/27108d1517213fc4ca333b050888381c649075dd))

## [2.1.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v2.0.0...v2.1.0) (2025-03-08)

### Features

- 计算变量支持使用等距或等比变量的统计量 ([021592e](https://github.com/LeafYeeXYZ/PsychPen/commit/021592e732166b98e5d57769f967a8774b551db4))
- 将子变量信息添加到 AI 助手上下文中 ([42c4618](https://github.com/LeafYeeXYZ/PsychPen/commit/42c4618a767f3819bc02250a851b9fdf023e5a80))
- 为 AI 助手和 R 语言服务器设置提供更多引导 ([2ebbb23](https://github.com/LeafYeeXYZ/PsychPen/commit/2ebbb23c0213316a0209085d84f27ccee85864f9))
- 新增标准多元线性回归 ([0892f9c](https://github.com/LeafYeeXYZ/PsychPen/commit/0892f9ccde9758d371cdce403abbdcf9938f437e))
- 新增刷新后重新恢复上次导入的数据 ([f059bc5](https://github.com/LeafYeeXYZ/PsychPen/commit/f059bc5948d8ee1a3722a1bf31fcac3cab2a7a95))
- AI助手的部分操作现在需要用户手动确认 ([b4b233e](https://github.com/LeafYeeXYZ/PsychPen/commit/b4b233ee3e14075e99affabd740745164d18fc56))
- AI助手现在可以操作数据筛选 ([0a8f7e1](https://github.com/LeafYeeXYZ/PsychPen/commit/0a8f7e1ab0e19ebfe11255db4fc5d532186d1c1e))
- AI助手现在可以直接操作生成/清除中心化/标准化/离散化子变量 ([99b0f06](https://github.com/LeafYeeXYZ/PsychPen/commit/99b0f066e90e260c640077066cd8aba3ccb51c4a))
- AI助手现在可以直接操作生成新变量 ([09f62a9](https://github.com/LeafYeeXYZ/PsychPen/commit/09f62a9b051363cdf309afb6d635386554d38cf1))

### Bug Fixes

- 现在在数据被清除后将重制AI对话 ([7db07d0](https://github.com/LeafYeeXYZ/PsychPen/commit/7db07d05f4b1895a0a44cc827419c37666879df4))
- 修改子变量重复定义的问题 ([dcc4a80](https://github.com/LeafYeeXYZ/PsychPen/commit/dcc4a80eb5d35eb5cff3a9d7dde48e2235516bde))

### Refactoring

- 拆分数据相关 Hook 和 UI 相关 Hook ([7e72720](https://github.com/LeafYeeXYZ/PsychPen/commit/7e7272078a4180613686687084d618de89abaee9))
- 将部分类型重构为 enum 以便添加 AI 助手功能 ([9bd7e8b](https://github.com/LeafYeeXYZ/PsychPen/commit/9bd7e8b0006382724c5cfb0330ba99858d08d3ad))
- 重构数据筛选逻辑, 使用和计算变量相同的表达式 ([afb8e41](https://github.com/LeafYeeXYZ/PsychPen/commit/afb8e4199a531468d805139679b56679e8992b83))

### Improvements

- 提高数据安全性 ([8ceadb2](https://github.com/LeafYeeXYZ/PsychPen/commit/8ceadb28761a1aa4b0d86d1385803d2cb67c1d26))
- 优化消息通知效果 ([4f84568](https://github.com/LeafYeeXYZ/PsychPen/commit/4f845687714ed1f13116a703a77bef3f19f04d0c))
- 优化AI执行命令时的成功和错误提示 ([8f0dc06](https://github.com/LeafYeeXYZ/PsychPen/commit/8f0dc06523df7ba78555e1399d2254980dd43e49))

## [2.0.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.9.0...v2.0.0) (2025-02-22)

### Features

- 将使用文档加入到AI助手的上下文中 ([ad4b286](https://github.com/LeafYeeXYZ/PsychPen/commit/ad4b2865270fcde6962f6bde12a9f0d201207363))
- 新增AI辅助分析功能 ([0772209](https://github.com/LeafYeeXYZ/PsychPen/commit/077220938fdefd7c2628c7faaf99279c0ba3e7c0))
- AI助手的回复现在将流式传输 ([5cb6b86](https://github.com/LeafYeeXYZ/PsychPen/commit/5cb6b8693fee927c9d9473eb8ecdf8c4371e4ce4))
- AI助手现在可以获取变量信息并提供建议 ([5b36e42](https://github.com/LeafYeeXYZ/PsychPen/commit/5b36e42de11e2b0f047206b959bea06caa32c1c2))
- AI助手现在可以直接操作导出数据 ([1543282](https://github.com/LeafYeeXYZ/PsychPen/commit/1543282f82742a505e677fc7655be83cf9813941))
- AI助手现在可以主动控制页面跳转 ([f5861a4](https://github.com/LeafYeeXYZ/PsychPen/commit/f5861a4f9b0807f3d3623a2ce3ae5d8f009e3c70))

### Bug Fixes

- 修复 Vite 生产和预览环境不一致带来的错误 ([b9a5821](https://github.com/LeafYeeXYZ/PsychPen/commit/b9a5821e11ff5bc5267afaf197a8800eed866010))

### Refactoring

- 优化组件结构, 准备加入AI辅助分析功能 ([8d59e2c](https://github.com/LeafYeeXYZ/PsychPen/commit/8d59e2cea8f56311e4e9fe795e081448383169e3))
- 重构导航方式, 保留组件历史选择 ([944adde](https://github.com/LeafYeeXYZ/PsychPen/commit/944adde9722c07cb07c5dbe2083f64df66e8951e))

## [1.9.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.8.0...v1.9.0) (2025-02-20)

### Features

- 新增Q-Q图绘制功能 ([d2a1291](https://github.com/LeafYeeXYZ/PsychPen/commit/d2a12911878829a6e48c71f01648ec0d87ddc26a))
- 新增T分布动态演示 ([9792be5](https://github.com/LeafYeeXYZ/PsychPen/commit/9792be551d50d643aef8e67df5c247fbc721f0b4))
- 重复测量方差分析 ([8bef209](https://github.com/LeafYeeXYZ/PsychPen/commit/8bef209ea5aef817ea4ab18836e8752dedadb331))

### Bug Fixes

- 修复正态分布演示的样式错误 ([c2d296a](https://github.com/LeafYeeXYZ/PsychPen/commit/c2d296a9144c07a45bf45402c90cc9286a48a71f))

### Improvements

- 提高T分布演示抽样计算速度 ([a10582f](https://github.com/LeafYeeXYZ/PsychPen/commit/a10582f2c5544d24fffdbedbaa4357c693266a94))

## [1.8.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.7.0...v1.8.0) (2024-12-23)

### Features

- 使用 Web Worker 导入较大的数据文件 ([16c4889](https://github.com/LeafYeeXYZ/PsychPen/commit/16c4889cd72022decba99a943797a10b677d44d5))
- 提高计算变量执行用户表达式的安全性 ([7e2a0a5](https://github.com/LeafYeeXYZ/PsychPen/commit/7e2a0a5addf71a2228bb393793e0596f37036c36))
- 新增加载界面, 大幅减少白屏时间 ([8f732e0](https://github.com/LeafYeeXYZ/PsychPen/commit/8f732e0daa957f567668dfdf2559ddd52ed1c71f))
- 支持计算变量 ([8a4a689](https://github.com/LeafYeeXYZ/PsychPen/commit/8a4a6894c833249b4199e73257e0a83e7e4faa9b))
- 支持为所有变量统一定义缺失值 ([b56b8fe](https://github.com/LeafYeeXYZ/PsychPen/commit/b56b8fe30841d02ce95a5886c8b09494359d97a0))
- 支持一键清除所有过滤规则 ([393883c](https://github.com/LeafYeeXYZ/PsychPen/commit/393883cb44cd93f2b3bd7e6af4ad6127a72fd17a))
- 直方图的误差棒支持1.96和2.58倍标准差 ([1b07b8f](https://github.com/LeafYeeXYZ/PsychPen/commit/1b07b8fa4edf39c1182b89c44f214b2947b9578c))
- **server:** 信度计算支持Omega系数 ([5d8c067](https://github.com/LeafYeeXYZ/PsychPen/commit/5d8c067e558899593306d6fe3b864f1e3518cc9a))
- **server:** 支持通过环境变量设置密码 ([f54db6a](https://github.com/LeafYeeXYZ/PsychPen/commit/f54db6a1e757c601c7a1212e23d0e67eb539a00e))
- **server:** introduce server ([f602932](https://github.com/LeafYeeXYZ/PsychPen/commit/f602932defa1bf9d6abaf1b0d184c68fd0e84f75))
- **server:** omega系数支持手动指定因子数 ([df92c32](https://github.com/LeafYeeXYZ/PsychPen/commit/df92c32539de1955137ea75549544a5ca5274f6b))

### Bug Fixes

- 修复计算变量时缺失值未正常处理的问题 ([f4365e7](https://github.com/LeafYeeXYZ/PsychPen/commit/f4365e76e4f8d0798ed5082ac89aca8955f3690b))
- wrong imports ([346310e](https://github.com/LeafYeeXYZ/PsychPen/commit/346310ef16d5aea447ed03e533ecb94813596e57))

### Refactoring

- 把远程R函数的逻辑独立 ([4b4b904](https://github.com/LeafYeeXYZ/PsychPen/commit/4b4b904046d30366a6ec099e6cbe6d20de4ec9ab))
- 将信度处理逻辑抽象到 PsychLib ([6f39d04](https://github.com/LeafYeeXYZ/PsychPen/commit/6f39d04c7c3476c1be0839568e5432b330ec2c9b))

### Improvements

- 减少变量视图通知的显示时间 ([df0f849](https://github.com/LeafYeeXYZ/PsychPen/commit/df0f8497dc68dee846f0ea5212176d9b2fd7a515))
- 提高描述统计计算速度 ([d264137](https://github.com/LeafYeeXYZ/PsychPen/commit/d264137ba441bf0b5c3d016c202fd1d5881b718c))
- 提高描述统计运算速度 ([0c843ec](https://github.com/LeafYeeXYZ/PsychPen/commit/0c843ecd2302c5b07793d8c6d791da27776b247f))
- 优化变量值排序的实现 ([0954394](https://github.com/LeafYeeXYZ/PsychPen/commit/09543942f8fb9e58b87f4f92d03c7077f35b3ac1))
- 优化调用 R 时的错误报告 ([0f19cc3](https://github.com/LeafYeeXYZ/PsychPen/commit/0f19cc39a0dd1d58923b8984a611471c07eeb74a))

## [1.7.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.6.0...v1.7.0) (2024-11-25)

### Features

- 单因素方差分析新增Tukey'HSD事后检验 ([d6d5ba1](https://github.com/LeafYeeXYZ/PsychPen/commit/d6d5ba1226820eeb99f08a8557c177dbb0b78bc3))
- 定义缺失值插值时支持多选 ([418e94f](https://github.com/LeafYeeXYZ/PsychPen/commit/418e94fadc918a7ddff5f44f5fb3b179f18e6ac7))
- 分组直方图 ([60885c1](https://github.com/LeafYeeXYZ/PsychPen/commit/60885c168b81f1b511fcef56bac0ca4f70732c00))
- 分组直方图可以绘制误差线 ([75bcd9d](https://github.com/LeafYeeXYZ/PsychPen/commit/75bcd9dca4d66a06b3062c0f8234bc09863bb026))
- 描述统计增加更多统计量 ([814b97e](https://github.com/LeafYeeXYZ/PsychPen/commit/814b97e1e7b619c296fce74ab1e57315df524fa9))
- 球形度和KMO检验 ([a75d7a1](https://github.com/LeafYeeXYZ/PsychPen/commit/a75d7a1691ed6e1cd8b18b8673a5c0939148acfe))
- 数据筛选/过滤 ([4c99d3a](https://github.com/LeafYeeXYZ/PsychPen/commit/4c99d3acf810f43e49e27b773c214ced58beedc2))
- 新增数个词云图过滤规则并支持用户输入 ([7da7ebf](https://github.com/LeafYeeXYZ/PsychPen/commit/7da7ebffe8225b9e977dfa94417a092e7cefa956))
- 主题现在可动态变化 ([b3e21f8](https://github.com/LeafYeeXYZ/PsychPen/commit/b3e21f86c3a041d6d69fbb32423df7d877c09eaf))

### Bug Fixes

- 避免唯一值占比过小时显示零 ([f43ca61](https://github.com/LeafYeeXYZ/PsychPen/commit/f43ca6124d6d3564074fd52025d79f9342d080dc))
- 修复黑暗模式下滚动条颜色异常 ([13ccfa0](https://github.com/LeafYeeXYZ/PsychPen/commit/13ccfa0934a5b5de3fb2a09953e6bfa4e070a8d3))
- 修复基础柱状图未正确过滤缺失值的问题 ([ad53044](https://github.com/LeafYeeXYZ/PsychPen/commit/ad5304437b2866730582d510d5bf5fc6cc33d8b7))
- 修复误差棒偏移 ([1dd644d](https://github.com/LeafYeeXYZ/PsychPen/commit/1dd644d8e7adc43adfc894aedc28b7fc654f1669))
- 修复中介检验的标准化ab计算错误 ([f4f0e1b](https://github.com/LeafYeeXYZ/PsychPen/commit/f4f0e1bbb4d47d5bbf77d7b682f86c6698fc526c))
- bootstrap 置信区间计算错误 ([2f4e694](https://github.com/LeafYeeXYZ/PsychPen/commit/2f4e6947b52ea1f0e8e3f6449f33f6c2f10e7ae6))

### Improvements

- 优化词云图分词和标点过滤 ([eb45063](https://github.com/LeafYeeXYZ/PsychPen/commit/eb450637c1bf0ce16d005bc633220e163c9fd4d6))
- 优化样式 ([bbb1e49](https://github.com/LeafYeeXYZ/PsychPen/commit/bbb1e49a4dae9661002f0fd6bff2bbba89b335ae))
- Levene检验增加文字描述以避免误解 ([0c90543](https://github.com/LeafYeeXYZ/PsychPen/commit/0c9054360a464e30ed2ce24cc71f7af5326b4a5c))

## [1.6.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.5.0...v1.6.0) (2024-11-08)

### Features

- 添加 Welch T 检验 ([1ca0ec9](https://github.com/LeafYeeXYZ/PsychPen/commit/1ca0ec92ff82a90186a5410f9052d3edcbe97492))
- 新增单因素方差分析及其事后检验 ([f233ac8](https://github.com/LeafYeeXYZ/PsychPen/commit/f233ac8870b488fbde3b65285f5c51cd5c6db5e8))
- 新增卡方分布统计量和P值互转 ([aa57067](https://github.com/LeafYeeXYZ/PsychPen/commit/aa570679ac71a48b8f48c2fe5f397b8289be7dcc))

### Bug Fixes

- 更新PsychWasm, 修复F检验单双尾设置错误 ([525b844](https://github.com/LeafYeeXYZ/PsychPen/commit/525b8445378dd111460442c0f64cfa9cd0901ba0))
- 将所有WASM模块排除出VITE的依赖优化 ([0cc0a77](https://github.com/LeafYeeXYZ/PsychPen/commit/0cc0a77bce3d689e0aa62d8bf44bd9086addbeb5))
- 数值排序错误 ([03e6a62](https://github.com/LeafYeeXYZ/PsychPen/commit/03e6a6238feb264cdd3386d74e15b83d3b497710))
- 修复大数据量时中介检验卡顿 ([d08a6f7](https://github.com/LeafYeeXYZ/PsychPen/commit/d08a6f7c33fcd94fdfed810dd2c9f32915238240))
- 修复样式错误 ([f517792](https://github.com/LeafYeeXYZ/PsychPen/commit/f517792926025f6d25fafdd0f6f0b41afd0b95e8))
- 移除所有显著性输入框 ([0731111](https://github.com/LeafYeeXYZ/PsychPen/commit/0731111431e9180ed60f9890feb76966d1b68b5e))

### Refactoring

- 换用 psych-lib 进行 Levene 检验 ([1aebaa7](https://github.com/LeafYeeXYZ/PsychPen/commit/1aebaa7af436f4f0a940988fed33695f7fbaa70e))
- 换用 psych-lib 进行单样本 KS 检验 ([6ed7342](https://github.com/LeafYeeXYZ/PsychPen/commit/6ed73423b4570ee5a49381093c52db90b92e74b9))
- 换用 psych-lib 进行皮尔逊相关检验 ([4fd755b](https://github.com/LeafYeeXYZ/PsychPen/commit/4fd755b196d7bcc1ea5373566dd23f8f53315f04))
- 换用 psych-lib 进行正态分布生成 ([5ce04ec](https://github.com/LeafYeeXYZ/PsychPen/commit/5ce04ec0717979895e82bd11ff0221516c34b500))
- 换用 psych-lib 进行T检验 ([e4529b3](https://github.com/LeafYeeXYZ/PsychPen/commit/e4529b3463c61361d78b9fb882db4cf4c8f915b8))
- 换用 psych-sheet 进行数据导入导出 ([6309004](https://github.com/LeafYeeXYZ/PsychPen/commit/63090047d61583e9efff4beb135a61e7cf133be9))
- 删除 jstat 和 mathjs 依赖 ([54863a8](https://github.com/LeafYeeXYZ/PsychPen/commit/54863a816c35eebf191edc845ab35203ffc06394))

### Performance

- 大幅优化Bootstrap检验运算速度 ([55f53f4](https://github.com/LeafYeeXYZ/PsychPen/commit/55f53f49144bc1333d6c5e55dae58ff911e15cd0))
- 全面换用Web Assembly进行数学计算 ([d3c1a38](https://github.com/LeafYeeXYZ/PsychPen/commit/d3c1a3891c20afba8bf0bff06265ac53a1e2cc28))

## [1.5.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.4.0...v1.5.0) (2024-10-29)

### Features

- 词云图允许手动选择是否进行分词 ([4066888](https://github.com/LeafYeeXYZ/PsychPen/commit/4066888f0dd24a92534d0205601664897c892072))
- 二元线性回归增加更多文字解释 ([fbbba2c](https://github.com/LeafYeeXYZ/PsychPen/commit/fbbba2c8293649774258c98ef70d8b43f043ef73))
- 简单中介效应分析功能完成 ([7ba5da6](https://github.com/LeafYeeXYZ/PsychPen/commit/7ba5da652249ae7ebffe7907374d1b593d229c86))
- 新增峰度和偏度检验 ([ced1a88](https://github.com/LeafYeeXYZ/PsychPen/commit/ced1a882365eb11b6249ac34e93d3a10d19a8d53))
- 信度检验支持根据变量分组 ([eb7e3cb](https://github.com/LeafYeeXYZ/PsychPen/commit/eb7e3cbd76f431cbda065a2c0f2476b133b16773))
- 序列二元线性回归 ([3247ea6](https://github.com/LeafYeeXYZ/PsychPen/commit/3247ea6b8d06da9878f916d96561a53adae4b583))
- 支持导入 .parquet 文件 ([bda80c7](https://github.com/LeafYeeXYZ/PsychPen/commit/bda80c7e53f1692b9ff95657ae1b64709f182169))
- **preview:** 简单中介效应分析 ([0bfca2e](https://github.com/LeafYeeXYZ/PsychPen/commit/0bfca2eb71f9826c53cec701cfaa21a930e44999))

### Bug Fixes

- 耗时计算错误 ([18543c4](https://github.com/LeafYeeXYZ/PsychPen/commit/18543c42ae33dc1363a74a8df43e276d6ccad141))

### Refactoring

- 将计算众数的功能转移到 PsychLib ([7146202](https://github.com/LeafYeeXYZ/PsychPen/commit/71462024da9b659d6e3a521945e9908ec525b7ab))
- 重构变量处理模块, 采用模块化设计而为计算变量等未来功能提供支持 ([4b62023](https://github.com/LeafYeeXYZ/PsychPen/commit/4b62023d16864e49fc2d84292558f8dc2e41bf6e))

## [1.4.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.3.0...v1.4.0) (2024-10-26)

### Features

- 变量离散化 ([4fbc87e](https://github.com/LeafYeeXYZ/PsychPen/commit/4fbc87ee70776afdd692a1a6ac951f63e2b3a9f2))
- 二元线性回归 ([6324c1a](https://github.com/LeafYeeXYZ/PsychPen/commit/6324c1a2d36d02acc7a56fb948738e5e40394ec6))
- 基础饼图 ([a169011](https://github.com/LeafYeeXYZ/PsychPen/commit/a169011cad4b9cc134aefe7c26de260d6f348bf5))
- 基础柱状图/直方图 (带误差棒) ([394f4f4](https://github.com/LeafYeeXYZ/PsychPen/commit/394f4f4720c377c03fad7e4484c17f0933cdea40))
- 一元线性回归 ([363bc33](https://github.com/LeafYeeXYZ/PsychPen/commit/363bc334ee257ca0bb990f181ec97a3080a465d6))
- CART决策树绘图 ([352bf9a](https://github.com/LeafYeeXYZ/PsychPen/commit/352bf9a6e542e3fae83911b250738095bc7a3a0d))

### Bug Fixes

- 滚动相关样式错误 ([ea822c4](https://github.com/LeafYeeXYZ/PsychPen/commit/ea822c4da86b2ab27c1a09870235068cd91a9f44))
- 减小大数据量定义 ([ae144c6](https://github.com/LeafYeeXYZ/PsychPen/commit/ae144c6f7a484473d80f0babc42e09885860d7f1))
- 去除错误描述 ([cae1a19](https://github.com/LeafYeeXYZ/PsychPen/commit/cae1a19e9e3144739565bee1b884f7dfcf50cde0))

## [1.3.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.2.0...v1.3.0) (2024-10-24)

### Features

- 基础箱线图支持被试内变量绘图 ([7395692](https://github.com/LeafYeeXYZ/PsychPen/commit/7395692694fd22913416952eb04ad9acc2ccec33))
- 基础折线图支持被试内变量绘图 ([38878ca](https://github.com/LeafYeeXYZ/PsychPen/commit/38878caf1e163b8a30e0fca77f8f78ad56628087))
- 新增单独的描述统计页面 ([a6630ae](https://github.com/LeafYeeXYZ/PsychPen/commit/a6630aea075b4c4ea84780ed047759ba6d1c6af0))
- 新增平行折线图 ([fa20a24](https://github.com/LeafYeeXYZ/PsychPen/commit/fa20a24ab507952619029269a75a4ef2b4dd9eb6))
- 新增统计量和P值转换工具 ([d702b97](https://github.com/LeafYeeXYZ/PsychPen/commit/d702b97feb6b5d4226e7171b1318430985bf764a))
- 重测信度/复本信度/分半信度/同质性信度 ([1dd709e](https://github.com/LeafYeeXYZ/PsychPen/commit/1dd709e1fa265baf73a1e1a06315107f93a0f581))
- **preview:** 多元线性回归 ([13b2a68](https://github.com/LeafYeeXYZ/PsychPen/commit/13b2a680bf61f7a7342bbcdd6b53f585b7349399))
- **preview:** 多元线性回归支持选择优化器 ([a691284](https://github.com/LeafYeeXYZ/PsychPen/commit/a69128404296f6198444e908ca8f90c6d3cbc0b8))

### Bug Fixes

- AgGrid自动推断的数据格式错误 ([7f87009](https://github.com/LeafYeeXYZ/PsychPen/commit/7f87009714bcda6b07ce6bde0f308ca7470b7ac7))
- Levene检验被试内被试间不再使用同一个表单项 ([29a76fb](https://github.com/LeafYeeXYZ/PsychPen/commit/29a76fb28c0646f968c7b6d0cc3b99e9c6db2a52))

### Refactoring

- 提高编译版本, 新增浏览器过老提示 ([568b721](https://github.com/LeafYeeXYZ/PsychPen/commit/568b721fa367642c89dffd8b45500966793551bf))
- 重构全局状态结构, 简化项目结构, 为后期拓展做准备 ([834ea0c](https://github.com/LeafYeeXYZ/PsychPen/commit/834ea0c658f59ba0ea0349e9aecd3ce57cf65cd8))
- 重构样式架构, 新增黑暗模式 ([d019602](https://github.com/LeafYeeXYZ/PsychPen/commit/d019602fda2d289b902dea1a69eaf240129ff8e2))

## [1.2.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.1.0...v1.2.0) (2024-10-19)

### Features

- 为每个变量处理功能增加说明 ([b910e92](https://github.com/LeafYeeXYZ/PsychPen/commit/b910e92c4e1dd2f5e2d914ee62b4e583793cf20d))

## [1.1.0](https://github.com/LeafYeeXYZ/PsychPen/compare/v1.0.0...v1.1.0) (2024-10-19)

### Features

- 词云图(支持中文分词) ([1f3e711](https://github.com/LeafYeeXYZ/PsychPen/commit/1f3e711355204e8dac27d464edc5f42cc6a0c7d5))
- 词云支持过滤标点、数字、英文 ([1a76afb](https://github.com/LeafYeeXYZ/PsychPen/commit/1a76afbc79c56a0a78629ba2324be859ff6c7815))
- 皮尔逊相关报告更多统计量 ([7d14ea4](https://github.com/LeafYeeXYZ/PsychPen/commit/7d14ea4e7e198702444e830ebc57c70c3b2df6b3))
- 皮尔逊相关检验 ([cb44874](https://github.com/LeafYeeXYZ/PsychPen/commit/cb448749466d40f7810168d841271628778d67a0))
- 三维柱状图 ([27f738c](https://github.com/LeafYeeXYZ/PsychPen/commit/27f738ce683a9c6b2bc57a20e2b9ddd6bd14b085))
- 散点图新增回归功能 ([d39c55c](https://github.com/LeafYeeXYZ/PsychPen/commit/d39c55cad3a3aa274a60a08a35af7d8fc7510d8c))
- 生成标准化和中心化的子变量 ([6c0dbe9](https://github.com/LeafYeeXYZ/PsychPen/commit/6c0dbe9dc6354830084456eed4cabbf6b6ef6ee9))
- 使用AG-Grid替代Antd的Table组件, 大幅提高渲染性能 ([d5320d8](https://github.com/LeafYeeXYZ/PsychPen/commit/d5320d8f7c3bff1c0f7e78c864b8fa3d87ecf95e))
- 允许选择词云图文字方向 ([157820e](https://github.com/LeafYeeXYZ/PsychPen/commit/157820ea5988f44d5ad240f75cc522922d76d979))
- TXT文件支持UTF-8编码(而非默认的UTF-16) ([37726ba](https://github.com/LeafYeeXYZ/PsychPen/commit/37726baab517b90b96a4a0c7a58a9037b2c9b104))

### Bug Fixes

- 词云图表单样式错误 ([a1d1415](https://github.com/LeafYeeXYZ/PsychPen/commit/a1d14156d06d82bd5b050468c01dd3f1e1c8f97d))
- 词云图水平单词排布未生效 ([471828a](https://github.com/LeafYeeXYZ/PsychPen/commit/471828a61ce6b79a3918fcbf8682be14d0102c3a))
- 拼写错误 ([12f2727](https://github.com/LeafYeeXYZ/PsychPen/commit/12f2727e5005bffd5dd752bedfb666a16a1e3b55))
- 子变量描述统计量错误 ([cd38b5e](https://github.com/LeafYeeXYZ/PsychPen/commit/cd38b5ed519873ef1bb97c3b9d7fb1f99dfba9cb))

## 1.0.0 (2024-10-17)

### Features

- 3D散点图和自定义点大小 ([e8d8a15](https://github.com/LeafYeeXYZ/PsychPen/commit/e8d8a153e3fe947f0cadd6ef81a6a913b1190b35))
- 报告效应量并优化统计表 ([dba770a](https://github.com/LeafYeeXYZ/PsychPen/commit/dba770ae9b1abc0fa9738e3ab23f1d086df79929))
- 变量视图和描述统计 ([315ffab](https://github.com/LeafYeeXYZ/PsychPen/commit/315ffabe246b7c54c54f97fdf20c2fd058b61f6a))
- 表头始终显示 ([3adf224](https://github.com/LeafYeeXYZ/PsychPen/commit/3adf2248fa75bca7d39ff71941d0a815f5bf419b))
- 单样本T检验和配对样本T检验 ([75e048e](https://github.com/LeafYeeXYZ/PsychPen/commit/75e048e98da0b0a8adb681fbe7cb7e8a85db6f2b))
- 动态演示正态分布 ([6b41a45](https://github.com/LeafYeeXYZ/PsychPen/commit/6b41a456ff8b73893a37fac8baaf5cf3bc921d1c))
- 独立样本T检验 ([7e7b7b5](https://github.com/LeafYeeXYZ/PsychPen/commit/7e7b7b55e7acca7719402f9949580db92450d808))
- 基础散点图 ([7d96b21](https://github.com/LeafYeeXYZ/PsychPen/commit/7d96b218c56a85217ca5dfcd95e24364a6ec3d09))
- 基础箱线图 ([441de06](https://github.com/LeafYeeXYZ/PsychPen/commit/441de060c844ed55d1baa4f979032b5fd67d0f53))
- 基础折线图 ([b0b3143](https://github.com/LeafYeeXYZ/PsychPen/commit/b0b31437fc937197bf031964a86e6ec625d288d9))
- 计算耗时记录 ([4a5cfc8](https://github.com/LeafYeeXYZ/PsychPen/commit/4a5cfc8ab37c6db295972ca8d51746f93d66fb9c))
- 计算失败时发出通知 ([edd5fff](https://github.com/LeafYeeXYZ/PsychPen/commit/edd5fffc36e75248660c31a8d0a4c412db28c782))
- 计算时禁用表单 ([be75423](https://github.com/LeafYeeXYZ/PsychPen/commit/be75423eb8c17b6291d0bb02fcb58f4a2fd45bf1))
- 两种非参数检验 ([4378dac](https://github.com/LeafYeeXYZ/PsychPen/commit/4378dacb6d33e938f11bd1e5246f96d84ee7a520))
- 其余界面框架 ([fbcd85d](https://github.com/LeafYeeXYZ/PsychPen/commit/fbcd85de1966c5767e5f9f08cece55e997428a17))
- 数据处理完成通知 ([b38be82](https://github.com/LeafYeeXYZ/PsychPen/commit/b38be829b3b66e31fc3d8e6d6c293e915aec00f5))
- 数据导入 ([4cfff1e](https://github.com/LeafYeeXYZ/PsychPen/commit/4cfff1eb3f16fbbe851aa204060620c8b73eaca5))
- 以多种格式导出数据文件 ([23b5030](https://github.com/LeafYeeXYZ/PsychPen/commit/23b503042eb6942d6c51da29bfee08efd0a795f2))
- 预增加检验选项 ([11b0dd9](https://github.com/LeafYeeXYZ/PsychPen/commit/11b0dd97fdeabe9f07877b6089e93e04859750fb))
- 正态分布演示新增曲线 ([45c8aa7](https://github.com/LeafYeeXYZ/PsychPen/commit/45c8aa75338d3c52762814b2f2388f6fb62927eb))
- 正态分布演示支持自定义速度 ([30de0ef](https://github.com/LeafYeeXYZ/PsychPen/commit/30de0effafb0d8cec516fc7e29fe376ad408767f))
- 支持导入 .dta 文件 ([1cefa8a](https://github.com/LeafYeeXYZ/PsychPen/commit/1cefa8a8798883d1643449ec7ffa252dc47031b8))
- 支持导入 sav 文件 ([c0d64f7](https://github.com/LeafYeeXYZ/PsychPen/commit/c0d64f750a8b5cb95bf81b61cd7651610bebd563))
- 支持四种缺失值插值算法 ([ef9f555](https://github.com/LeafYeeXYZ/PsychPen/commit/ef9f5556ef53e3699b9c700abeadd824483fc145))
- 支持图像导出 ([bcd10af](https://github.com/LeafYeeXYZ/PsychPen/commit/bcd10afdacb72560e358ee450b224d4e2e122970))
- 支持自定义缺失值 ([9ffbdfa](https://github.com/LeafYeeXYZ/PsychPen/commit/9ffbdfa8fe55bd06164e27076627f3da64d4cd33))
- Levene检验支持被试内和被试间变量 ([efb9c04](https://github.com/LeafYeeXYZ/PsychPen/commit/efb9c04dc25acf0cfc4478c3f48b9ff4f5c7c76e))
- SEO优化 ([382c9da](https://github.com/LeafYeeXYZ/PsychPen/commit/382c9dab04b6d5997ac1b9915b5775c7e9fa22b8))

### Bug Fixes

- 变量类型判断 ([6e0e69a](https://github.com/LeafYeeXYZ/PsychPen/commit/6e0e69a6bfc864b1cecfa39f5e7bb391f5007ed6))
- 变量类型判断和数据过滤 ([eaeaf9b](https://github.com/LeafYeeXYZ/PsychPen/commit/eaeaf9b7835bef6a5299681b28b02755d473914d))
- 错误地弹出文件列表 ([9e52918](https://github.com/LeafYeeXYZ/PsychPen/commit/9e52918d0810af1e32227f9ea15f9437e684f593))
- 计时器重复设置 ([9a1b276](https://github.com/LeafYeeXYZ/PsychPen/commit/9a1b276ae4404f3e771301e5dfea7158655cb024))
- 类型错误 ([38d5a2f](https://github.com/LeafYeeXYZ/PsychPen/commit/38d5a2fc5c4f052b099f31e582c8aef2032a7be5))
- 描述不一致 ([e128a6a](https://github.com/LeafYeeXYZ/PsychPen/commit/e128a6a375960a52801694f89edbc38348b61ac0))
- 配对样本T检验缺失值处理 ([334faf0](https://github.com/LeafYeeXYZ/PsychPen/commit/334faf02272051546be9ff6fc47023b1ae73b5d8))
- 潜在的引用错误 ([bbc8584](https://github.com/LeafYeeXYZ/PsychPen/commit/bbc8584ea11d56d2f0b3e5cd9e12bfa58f06634b))
- 缺失值处理 ([e54b0ce](https://github.com/LeafYeeXYZ/PsychPen/commit/e54b0ce34a36b6b2ba0dcf5ec9a2ddd9da5d3437))
- 散点图分类变量选择方式 ([5d2ccca](https://github.com/LeafYeeXYZ/PsychPen/commit/5d2cccae065ec8bbb9b8b9970258594fb08141be))
- 数据点不足时, 拉格朗日插值返回 undefined ([d953cac](https://github.com/LeafYeeXYZ/PsychPen/commit/d953cac08e91a2792ed983063f447fdce9edcddd))
- 图像分组变量缺失值处理 ([26a5c82](https://github.com/LeafYeeXYZ/PsychPen/commit/26a5c820316ff6eb868ab284aa7ec4ba886cc4b1))
- 图像数据处理计时错误 ([2642eb7](https://github.com/LeafYeeXYZ/PsychPen/commit/2642eb726b88e3b3a60b6e2b105bd893d339eda2))
- 小屏设备布局错误 ([148542d](https://github.com/LeafYeeXYZ/PsychPen/commit/148542dbf901ed2f382b4287e4dc3802fb988bdc))
- 作用域错误 ([7ed3d70](https://github.com/LeafYeeXYZ/PsychPen/commit/7ed3d708ab24ee2ac725845c42fdca69882bf5ab))
