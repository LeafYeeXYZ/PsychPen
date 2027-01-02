# 工具

以下工具均可在未导入数据时使用。

## 汇总数据分析

用样本量和汇总统计量做 t 检验、Z 检验、单因素方差分析或 Pearson 相关检验，也可单独计算均值、独立组均值差、方差、标准差或比例的置信区间。

- 配对 t 检验用完整配对数、差值均值和差值标准差。差值标准差也可由两次测量的标准差和相关系数推算。
- Z 检验用已知的总体标准差。
- 独立组均值差区间默认采用 Welch 法。
- 方差和标准差区间假定总体正态，比例采用不做连续性校正的 [Wilson 区间](https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm)。

[API · `summaryAnalysis`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.summaryAnalysis/)

## 效应量计算器

可由均值和标准差、F 统计量或 Pearson 相关系数估计效应量及其置信区间。

- 配对 d<sub>z</sub> 用差值标准差，两独立组的 d 用合并标准差，Glass’s Δ 用对照组 B 的标准差。差值方向为 A − B。
- 组间固定效应和回归的区间采用[非中心 F 分布](https://doi.org/10.1037/1082-989X.9.2.164)。计算增量 f² 时使用该步的增量 F 值。
- 效应量换算只给出点估计。d 与点二列相关互转需两组人数，A 编码为 1，B 编码为 0。

转入[检验力与样本量](#检验力与样本量)时，计算器自动取效应量的绝对值。

[API · `effectSize`](https://psychpen.leaf.place/docs/zh-CN/api/functions/effects.effectSize/)

## 检验力与样本量

- **事前分析**根据假定效应量和目标检验力求最小整数样本量，并按预计流失率计算招募人数。
- **敏感性分析**根据有效样本量和目标检验力求最小可检出效应量。
- **检验力分析**根据有效样本量和假定效应量估计检验力。

| 研究设计                  | 效应量                       | 最小有效样本量         |
| ------------------------- | ---------------------------- | ---------------------- |
| 单样本 t 检验             | Cohen’s d                    | 2 人                   |
| 配对样本 t 检验           | 均值差除以配对差值的标准差   | 2 对                   |
| 两独立样本 t 检验（等组） | Cohen’s d                    | 每组 2 人              |
| Pearson 相关              | 总体相关系数的绝对值         | 4 对观测               |
| 单因素方差分析（等组）    | Cohen’s f                    | 每组 2 人              |
| 多元回归增量检验          | f² = ΔR² / (1 − 完整模型 R²) | 完整模型预测变量数 + 2 |

有效样本量上限为 100 万。等组设计的样本量、招募人数和人数上限均按每组计算。回归的预测变量总数包括新增项，不含截距。

t 检验和 Pearson 相关默认双尾，可改为单尾。t 和 F 检验采用非中心分布，Pearson 相关采用偏差修正的 Fisher z 近似。

[API · `power`](https://psychpen.leaf.place/docs/zh-CN/api/functions/power.power/)

## 正态分布动态演示

从指定均值和标准差的正态总体中抽样，直方图和样本统计量随观测数累积更新。每次可抽取 1、10、100 或 1,000 个观测。改变总体参数会清空已有样本。

![从均值为 0、标准差为 2 的正态总体中抽取 1,000 个观测](../../../../readme/tool-3.png)

[API · `randomNormal`](https://psychpen.leaf.place/docs/zh-CN/api/functions/distributions.randomNormal/)

## t 分布动态演示

每次从正态总体抽取 n = df + 1 个观测，计算 t = (x̄ − μ) / (s / √n)。「t 值」和「样本均值」展示同一批样本的两种抽样分布。改变总体参数或自由度会清空已有样本。

当 σ = 2、df = 30 时，每次抽取 31 个观测。可将样本均值的标准差、估计标准误的均值与理论标准误 2 / √31 ≈ 0.3592 对照。

|                    t 值                    |                       样本均值                       |
| :----------------------------------------: | :--------------------------------------------------: |
| ![t 值分布](../../../../readme/tool-4.png) | ![相同样本的均值分布](../../../../readme/tool-1.png) |

## 统计量与 p 值换算

可由统计量求概率，也可由概率反推临界值。双尾计算将概率等分到两侧。例如，df = 30 时，双尾 p = .05 对应的 t 临界值为 ±2.042272。F 分布的 df₁、df₂ 分别为分子和分母自由度。

网页版按输入的 t 值计算右尾概率。统计库的 `t2p(t, df, false)` 使用 t 的绝对值，t 为负时需用 1 减去返回值才能得到右尾概率。

![统计量与概率换算](../../../../readme/tool-2.png)

| 分布     | 尾部       | 统计量 → 概率                                                                     | 概率 → 临界值                                                                     |
| -------- | ---------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 标准正态 | 左尾       | [API · `z2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.z2p/) | [API · `p2z`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2z/) |
| t        | 右尾、双尾 | [API · `t2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.t2p/) | [API · `p2t`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2t/) |
| F        | 右尾、双尾 | [API · `f2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.f2p/) | [API · `p2f`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2f/) |
| χ²       | 右尾       | [API · `c2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.c2p/) | [API · `p2c`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2c/) |
