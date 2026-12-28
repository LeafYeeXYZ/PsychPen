# PsychPen 使用手册

[English](en/README.md) · [在线使用](https://psychpen.leafyee.xyz) · [项目首页](../README.zh-CN.md) · [开发和部署](development.md) · [统计库 API](api.md) · [性能对照](performance.md) · [更新记录](../CHANGELOG.md)

## 第一次使用

点击「打开示例数据」，在「统计」选择「单样本 t 检验」，检验「阅读兴趣」的均值是否等于 65。分布演示和样本量估计可直接在「工具」使用。

在顶部导航切换工作区。打开「绘图」或「统计」左上角的选择器，先选分类，再根据用途选择具体方法。也可以直接输入中文、英文或缩写，例如 `前后测`、`EFA` 或 `3D`。搜索会跨分类匹配。

用 ↑ ↓ 浏览，← → 在分类和方法间移动。Enter 选择，Esc 收起。窄屏只在当前页的图标旁显示文字。

导航栏的语言和日月按钮分别切换中英文和明暗主题。首次使用跟随浏览器，之后记住选择。新报告和复算结果使用当前语言。已有报告、列名和数据保留原文。

首页默认打开 300 行阅读与学习模拟数据。点击「打开示例数据」右侧的箭头，可在「综合示例」「多层与追踪」「潜在剖面」「量表计分与追踪」「统计练习」五份模拟数据之间切换。

## 按任务查找

| 任务                 | 操作说明                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| 准备数据             | [文件格式、导出、清除和隐私](data.md) · [缺失值、变量转换、筛选和表达式](variables.md)                    |
| 编排报告             | [分析记录与复算](records.md) · [Word、Markdown 与电子表格](publication.md) · [各方法练习参数](methods.md) |
| 整理问卷             | [SAV 标签、量表计分、追踪核查与宽长表转换](study.md)                                                      |
| 绘图                 | [折线、散点、柱状、分布、构成](plots.md)                                                                  |
| 回看与复算           | [恢复参数、批量复算和步骤迁移](records.md)                                                                |
| 选择统计方法         | [48 个统计入口与使用示例](statistics.md)                                                                  |
| 比较频数、均值或秩   | [描述、χ²、Fisher、t 检验、秩检验与前提检验](basic-statistics.md)                                         |
| 比较多个条件和时间点 | [单因素、重复测量、混合设计、协方差与多元方差分析](anova.md)                                              |
| 解释变量关系         | [相关、回归、调节与中介](regression.md) · [路径与结构方程](factors.md#路径与结构方程模型)                 |
| 分析嵌套或追踪数据   | [多层线性模型与线性混合效应模型](cluster-models.md)                                                       |
| 识别个体剖面         | [潜在剖面分析、类别比较与后验概率](cluster-models.md#潜在剖面分析)                                        |
| 检查量表             | [项目分析、评分一致性、信度、探索性因素分析、验证性因素分析与测量等价性](factors.md)                      |
| 不导入数据试用       | [样本量估计、统计量换算和抽样演示](tools.md)                                                              |
| 让助手协助分析       | [服务设置、隐私和对话示例](assistant.md)                                                                  |

## References

- Liu, H. (2023). _Educational and psychological statistics_ [in Chinese]. Beijing Normal University Press.
- Liu, H. (2019). _Advanced psychological statistics_ [in Chinese]. China Renmin University Press.
- Fang, J., Zhang, M.-Q., & Li, X.-P. (2011). [Estimating confidence intervals of mediating effects by using the distribution of the product, bootstrap and Markov chain Monte Carlo methods](https://journal.psych.ac.cn/xlkxjz/EN/Y2011/V19/I5/765). _Advances in Psychological Science, 19_(5), 765–774.
- Li, D., Mei, H., Shen, Y., Su, S., Zhang, W., Wang, J., Zu, M., & Chen, W. (2018). ECharts: A declarative framework for rapid construction of web-based visualization. _Visual Informatics, 2_(2), 136–146. https://doi.org/10.1016/j.visinf.2018.04.011
