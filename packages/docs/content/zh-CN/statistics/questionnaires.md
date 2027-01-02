# 问卷研究

筛查与异常值分析只标记记录，保留全部数据。要核查原始作答和缺失分布，请先定义[缺失编码](../variables.md#定义缺失值)，在插值前分析。

## 问卷有效性筛查

按施测顺序选择量程一致、尚未反向计分的题目。缺失会中断连续同答。个体内标准差按有效题计算，少于两题时留空。

默认标记全题同答、全题缺失和疑似重复作答。仅在所选题目均有作答且答案序列完全相同时，才将这些记录一并标为疑似重复。题目较少时答案容易偶然重合，宜结合[其他指标](https://doi.org/10.1037/a0028085)判断。

连续同答长度和缺失率达到阈值、标准差不高于阈值时标记。注意力检测题按原始编码核对，漏答也计为未通过。时长沿用原列单位，缺失或超出范围时标记。

[API · `screenResponses`](https://psychpen.leaf.place/docs/zh-CN/api/functions/screening.screenResponses/)

## 缺失数据分析

缺失模式由缺失的变量组合决定。整行缺失计入缺失率和模式频数，不参与检验。

[Little 检验](https://doi.org/10.1080/01621459.1988.10478722)在多元正态假设下比较不同缺失模式的观测均值，适用于定量变量。结果显著提示数据并非完全随机缺失（MCAR），未达显著也不足以确认 MCAR。

[API · `missingData`](https://psychpen.leaf.place/docs/zh-CN/api/functions/missingData.missingData/)

## 异常值分析

每列使用各自的有效观测。默认标记绝对 Z 分数大于 3、超出上下四分位数向外各延伸 1.5 倍四分位距的范围，或基于 MAD 的[修正 Z 分数](https://itl.nist.gov/div898/handbook/eda/section3/eda35h.htm)绝对值大于 3.5 的观测。标准差或 MAD 为零时，跳过相应的 Z 分数判断。

马氏距离使用完整记录的样本协方差矩阵。平方距离按变量数为自由度的 χ² 分布近似判断，默认右尾概率为 .001，逐行判断，不作多重校正。

[API · `outliers`](https://psychpen.leaf.place/docs/zh-CN/api/functions/outliers.outliers/)

## 描述统计与相关合并表

默认整行删除，均值、样本标准差和相关系数使用相同记录。成对删除时，逐列描述，每对相关使用两列都有观测的记录。下三角为相关系数，成对删除时上三角为每对的样本量。Spearman 相关在每对的有效样本内编秩。显著性标记依据未校正的双侧检验。

对角线显示信度时，可直接填写系数，或用[同向题目](../variables.md#量表计分)估计未标准化的 Cronbach α。α 只使用该变量描述统计样本中题目完整的记录，不改变相关分析的样本。

[API · `correlationTable`](https://psychpen.leaf.place/docs/zh-CN/api/functions/correlation.correlationTable/)

## 人口学差异分析

每个分组变量与每个因变量分别检验，只排除这两列中有缺失的记录。若要同时控制其他分组变量或检验交互作用，请用[多因素方差分析](anova.md)。

默认使用 Welch 检验。两组 t 检验报告基于合并标准差的 Cohen’s d，多组方差分析报告样本 η²。非参数检验分别报告 Mann–Whitney U 与秩二列相关、Kruskal–Wallis H 与秩 ε²。有方向的效应量按表中前一组相对后一组计算。

三组及以上可按同一检验类型做两两比较。默认用 Holm 法对所有组合的总体检验统一校正，各组合内的两两比较分别校正。

[API · `demographicDifferences`](https://psychpen.leaf.place/docs/zh-CN/api/functions/demographics.demographicDifferences/)
