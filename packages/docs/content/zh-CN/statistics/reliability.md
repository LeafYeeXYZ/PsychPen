# 信度与一致性分析

[量表计分](../variables.md#量表计分)已统一方向的题目无需再次反向。同质性信度、分半信度、重测或复本信度均可按组估计。

## 量表项目分析

每次分析一个分量表，至少需要两题、三条完整记录，且总分须有变异。各题共用同一计分范围，默认 1 至 5 分。此处指定的反向计分仅用于本次分析。

- **难度 P** =（题目均值 − 最低分）/（最高分 − 最低分）。0/1 题的 P 即通过率。
- **区分度 D** 为高、低分组的题目均值差除以计分范围的跨度。按总分取最高和最低的各约 27%，分界处并列者平分剩余权重。
- **校正题总相关（CITC）**为题目与其余题目总分的 Pearson 相关。删题后至少剩两题且剩余总分有变异时，报告删题后的 α。

[API · `itemAnalysis`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.itemAnalysis/)

## 同质性信度

Cronbach’s α 按至少两题的原始得分计算，不对题目做标准化。标准化总 ω 使用题间相关矩阵，至少需要三题，完整作答人数须多于题数。

总 ω 默认提取的因子数随题数变化。3 至 4 题取 1 个，5 题取 2 个，6 题及以上取 3 个。单维量表可指定 1 个因子。模型自由度为负时不估计 ω。

估计总 ω 时，单因子模型按该因子的载荷方向、多因子模型按一般因子的载荷方向调整题目符号。报告列出自动反向的题目，原始作答和 α 的计分不变。

[API · `cronbachAlpha`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.cronbachAlpha/) · [API · `omegaTotal`](https://psychpen.leaf.place/docs/zh-CN/api/functions/factors.omegaTotal/)

## 分半信度

两半题数须相等，题目互不重复，例如按题号奇偶分半。设两半总分的 Pearson 相关为 r，Spearman–Brown 校正后的整份量表信度为 2r / (1 + r)。r = −1 时无定义。

[API · `splitHalf`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.splitHalf/)

## 重测或复本信度

以同一批被试两次测量或两套平行测验得分的 Pearson 相关估计信度。每组至少两对完整记录，两列得分均须有变异。两次测量间的干预可能引起真实变化，影响重测相关。

[API · `testRetest`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.testRetest/)

## Kendall 和谐系数 W

每行一个对象，每列一名评分者，至少两名评分者，评分方向一致。仅保留评分完整的对象。每名评分者的分数单独编秩，并列取平均秩。报告同时给出并列校正的 Friedman χ² 和渐近 p 值。

W 越接近 1，排序越一致。例如，几名教师给作文的分数可能系统性地相差 10 分，排序仍然相同。若关注分数本身是否一致，使用绝对一致性 ICC。两个变量间的等级相关见 [Kendall τ-b](regression.md#kendall-τ-b-等级相关)。

[API · `kendallW`](https://psychpen.leaf.place/docs/zh-CN/api/functions/psychpen.kendallW/)

## 组内相关系数 (ICC)

每列一名评分者或一个时点，至少两列、三名评分完整的对象。根据评分设计选择模型，再根据实际使用的分数选择单次评分或 k 次评分的均值。

| 评分设计                                               | 单次评分 | 平均评分 |
| ------------------------------------------------------ | -------- | -------- |
| 单向随机，各对象可由不同评分者评分，关注绝对一致       | ICC(1,1) | ICC(1,k) |
| 双向随机，同一组评分者，关注绝对一致并推广到其他评分者 | ICC(2,1) | ICC(2,k) |
| 双向混合，评分者固定，允许系统性的评分高低差异         | ICC(3,1) | ICC(3,k) |

六种估计均基于方差分析，附 F 检验及 95% 置信区间。报告顺序与 [psych::ICC](https://rdrr.io/cran/psych/man/ICC.html) 一致。

[API · `icc`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.icc/)

## Cohen’s Kappa

两名评分者各占一列，使用相同的类别编码。名义类别默认不加权。有序类别按递增数值编码，可按等级距离或其平方对不一致程度加权。距离按实际出现的等级序号计算，与编码的数值间距无关。

κ =（观察一致度 − 随机期望一致度）/（1 − 随机期望一致度）。近似 95% 置信区间采用大样本 Delta 法，标准误为零时省略。

[API · `kappa`](https://psychpen.leaf.place/docs/zh-CN/api/functions/reliability.kappa/)
