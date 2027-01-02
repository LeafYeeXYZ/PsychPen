# 多元统计

每行一个个案，只分析[筛选](../variables.md#数据筛选)后所选变量均完整的记录。保存为新变量时，得分、类别和概率按原行对齐，未纳入分析的行留空。重名列自动加后缀。保存的值不随数据或筛选条件变化而重算。

## 主成分分析 (PCA)

用较少的成分尽量保留原变量的总变异。若要探索题目背后的共同因素，使用[探索性因素分析](efa.md)。

- **相关矩阵**（默认）将各变量标准化，载荷是原变量与成分的相关。
- **协方差矩阵**适合量尺相同且方差大小有意义的变量。载荷是原变量与标准化成分得分的协方差。

默认保留所有特征值非零的成分。可结合碎石图和累计方差贡献率调整保留数。保留至少两个成分时，双标图以点表示前两个成分的标准化得分，以箭头表示等比缩放的载荷。保存的成分得分未经再次标准化，其方差等于相应的特征值。

[API · `principalComponents`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ordination.principalComponents/)

## 聚类分析

根据个案在至少两个数值变量上的相似程度分组。若要估计个案属于各潜在类别的概率，使用[潜在剖面分析](lpa.md)。

聚类使用全部所选变量，默认按样本标准差标准化。中心按原量尺报告。散点图只显示前两个变量的原值，点重叠时可输入筛选后的行号查找个案，首行为 1。类别按首次出现顺序编号，不表示等级。

同一样本、量尺和距离下，[平均轮廓系数](https://stat.ethz.ch/R-manual/R-devel/library/cluster/html/silhouette.html)越大，通常表示各类分隔越清晰。单独成类的个案，其轮廓系数记为 0。

### K-means 聚类

默认从 10 个随机起点中保留组内平方和最小的解。网页默认比较至 8 类，样本量或不同取值组合数不足时下调上限。比较范围始终包含指定的类别数。选取类别数时，可在肘部图上找出组内平方和降幅开始变小的位置，再核对各类人数。

[API · `kMeans`](https://psychpen.leaf.place/docs/zh-CN/api/functions/clustering.kMeans/)

### 层次聚类

默认使用 [Ward 法](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/hclust.html)（`ward.D2`），仅适用于欧氏距离。平均、最短和最长联结也可选曼哈顿距离。最多纳入 5,000 条完整记录。在树状图上调整类别数，可比较同一棵树的不同划分。

[API · `hierarchicalClustering`](https://psychpen.leaf.place/docs/zh-CN/api/functions/clustering.hierarchicalClustering/)

## 判别分析

用已知组别和连续预测变量评估分类表现。为避免验证数据参与训练，需先取消这些列的[全表插值](../variables.md#缺失值插值)。

### 线性判别 (LDA) 与二次判别 (QDA)

LDA（默认）对各组使用同一个组内协方差矩阵。QDA 分组估计，每折训练时各组人数均须多于预测变量数。组内共线性可能使协方差矩阵奇异。

先验概率默认按训练集各组占比估计，也可设为各组相等。统计库还可按组别首次出现顺序指定各组概率。个案归入后验概率最高的组。

### 交叉验证

评估新个案的分类表现时，查看交叉验证混淆矩阵。训练准确率基于参与拟合的个案，可能偏高。

默认按组别分层随机分为 5 折，折数不超过最小组人数。每折仅用训练数据估计均值、协方差和经验先验概率。保存的是折外预测类别和各组概率，即每个个案均由其余各折训练的模型预测。

[API · `discriminantAnalysis`](https://psychpen.leaf.place/docs/zh-CN/api/functions/discriminant.discriminantAnalysis/)

## 典型相关分析 (CCA)

分析两组变量的线性组合之间的相关。两组不能重复选列，完整记录数须大于变量总数，所有变量合在一起须无完全共线性。

- **典型相关**按从大到小排列。每行的 Wilks’ Λ 通过 [Bartlett 近似 χ² 检验](https://doi.org/10.1093/biomet/32.1.29)判断从该对起的所有总体典型相关是否均为零。
- **权重**用于组合本组标准化变量。结构系数是原变量与本组典型变量的相关，交叉载荷是与对方典型变量的相关。
- **[冗余指数](https://doi.org/10.1037/h0026143)**按方向逐对报告。X 组的指数表示该对中的 Y 组典型变量平均解释了 X 组各原变量多大比例的方差，Y 组反之。

[API · `canonicalCorrelation`](https://psychpen.leaf.place/docs/zh-CN/api/functions/ordination.canonicalCorrelation/)
