# 工具

以下工具均可在未导入数据时使用。修改汇总数据、效应量或检验力工具的输入后，须重新计算。已加入报告的结果保持不变。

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

## 概率分布图

二项和泊松分布的临界值须为整数。左尾和右尾均含临界值，区间内含两个端点，区间外不含。图外的尾部也计入概率。

目标概率为 p 时，左尾取 p 分位数，右尾取 1 − p 分位数。反求区间时，两尾均分区间外概率，端点不一定对称。离散分位数取累积概率达到指定水平的最小整数，实际概率可能与目标不同。

[API · `distributionProbability`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.distributionProbability/) · [API · `distributionDensity`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.distributionDensity/)

## 统计量与 p 值换算

换算表中的双尾 p 值取较小尾概率的两倍。F 分布的 df₁ 和 df₂ 分别为分子和分母自由度。网页版按带符号的 t 值求右尾概率，统计库的 `t2p(t, df, false)` 则取 t 的绝对值。

| 分布     | 尾部       | 统计量 → 概率                                                                     | 概率 → 临界值                                                                     |
| -------- | ---------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| 标准正态 | 左尾       | [API · `z2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.z2p/) | [API · `p2z`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2z/) |
| t        | 右尾、双尾 | [API · `t2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.t2p/) | [API · `p2t`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2t/) |
| F        | 右尾、双尾 | [API · `f2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.f2p/) | [API · `p2f`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2f/) |
| χ²       | 右尾       | [API · `c2p`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.c2p/) | [API · `p2c`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.p2c/) |

## 动态演示

重置后，使用相同参数和种子可复现同一抽样序列。暂停或调速保留样本，更改总体、抽样设计或种子会清空样本。离开演示页会清空本次抽样。

中心极限定理和置信区间覆盖率演示中，样本量指每次抽取的观测数，重复次数指累计抽样目标。将目标调低至已抽次数以下会清空样本。

### 正态分布动态演示

每次抽取一个观测值。直方图和样本统计量汇总所有已抽取的观测。

[API · `normalSimulation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.normalSimulation/)

### t 分布动态演示

每次从正态总体抽取 df + 1 个观测。「t 值」和「样本均值」使用同一批样本。

[API · `normalSimulation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.normalSimulation/)

### 中心极限定理

二项总体的试验次数针对单个观测。模拟标准误取历次样本均值的样本标准差，从第二次抽样起显示。

[API · `samplingSimulation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.samplingSimulation/)

### 置信区间覆盖率

正态总体均值用双侧 t 区间，比例用不做连续性校正的 [Wilson 区间](https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm)。真值恰好落在端点时计为覆盖。图中只显示最近 24 个区间，实际覆盖率按全部抽样计算。由于成功次数是离散的，比例区间的长期覆盖率可能偏离设定的置信水平。

[API · `samplingSimulation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.samplingSimulation/)

### 假设检验与检验力

与[检验力与样本量](#检验力与样本量)共用单样本、配对和等组独立样本 t 检验模型。d 取非负值，单尾按事先指定的正方向取右尾。d 为 0 时两条分布重合，转回检验力工具要求 d ≥ 0.000001。

零假设下的模拟拒绝率与 α 对照，备择假设下与检验力对照。切换抽样来源会清空计数。手动修改观测 t 值会暂停抽样并更新检验结论，模拟拒绝率保持不变。

[API · `tTestPower`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.tTestPower/) · [API · `tTestObservation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.tTestObservation/)
