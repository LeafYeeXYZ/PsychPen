[使用手册](README.md) · [项目首页](../README.md)

# 统计方法一览

在「统计」左上角选择分类，右侧显示该类方法和用途。也可以输入「卡方」「前后测」「分层回归」或 `CFA` 直接搜索。选择变量、填写参数后点击「计算」。

统计菜单的「最近使用」按当前数据的分析记录列出最近计算的五种不同方法。绘图和统计页可在输入框外按 `/` 打开搜索，输入后按 Enter 选首项。按 Esc 关闭菜单。

点「展开结果」可暂时收起设置区。宽表横向滚动时会保留首列，键盘可用 Tab 聚焦可滚动的表格。点「返回设置」或按 Esc 继续调整参数。

## 48 个统计入口

[统计方法与练习参数](methods.md)包含各入口的数据形态、内置练习和稳定编号。下表按界面顺序列出方法。TS 表示 TypeScript，webR 在浏览器内运行 R。分组比较、图表和多个可选检验可共用一个入口。

| 分类                                         | 方法                                                              | 计算方式                                              |
| -------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------- |
| [描述与频数](basic-statistics.md#描述与频数) | 描述统计、频数与 χ² 拟合优度、交叉表与 χ² 独立性（含 2×2 Fisher） | TS                                                    |
| [描述与频数](basic-statistics.md#描述与频数) | McNemar 配对检验（连续性校正与精确二项检验）                      | TS                                                    |
| [t 检验](basic-statistics.md#t-检验)         | 单样本、独立样本、配对样本、Welch                                 | TS                                                    |
| [方差分析](anova.md)                         | 单因素、重复测量                                                  | TS                                                    |
| [方差分析](anova.md)                         | Welch 单因素与 Games–Howell 两两比较                              | TS                                                    |
| [方差分析](anova.md)                         | 两因素、混合设计                                                  | TS                                                    |
| [协方差与多元](anova.md)                     | ANCOVA、MANOVA（含 MANCOVA）                                      | TS                                                    |
| [秩检验](basic-statistics.md#秩检验)         | Mann–Whitney U、Wilcoxon 符号秩、Kruskal–Wallis H、Friedman       | TS                                                    |
| [前提检验](basic-statistics.md#前提检验)     | 单样本 KS（Lilliefors）、峰度和偏度、Levene                       | TS                                                    |
| [前提检验](basic-statistics.md#前提检验)     | Shapiro–Wilk                                                      | TS                                                    |
| [相关分析](regression.md)                    | Pearson、Spearman、偏相关矩阵、两独立组相关系数比较               | TS                                                    |
| [回归与预测](regression.md)                  | Logistic 回归（二元、有序、多项）                                 | 二元使用 TypeScript，有序和多项使用 webR · MASS、nnet |
| [回归与预测](regression.md)                  | ROC 曲线、一元线性回归、多元线性回归、分块回归                    | TS                                                    |
| [中介与调节](regression.md#中介与调节)       | 简单中介、调节效应                                                | TS，简单中介在 Worker 中重抽样                        |
| [中介与调节](regression.md#多重中介分析)     | 多重中介（并行、链式、协变量、分组）                              | TS · Worker                                           |
| [中介与调节](regression.md#有调节的中介分析) | 有调节的中介（第一或第二阶段）                                    | TS · Worker                                           |
| [多层与追踪](cluster-models.md)              | 多层线性模型（HLM）、线性混合效应模型（LMM）                      | webR · nlme                                           |
| [评分一致性](factors.md)                     | 组内相关 ICC、Cohen’s Kappa                                       | TS                                                    |
| [信度分析](factors.md#信度分析)              | 量表项目分析、重测或复本、分半、同质性                            | TS，可选的 Omega 使用 webR · psych                    |
| [因素与结构](factors.md#探索性因素分析)      | 探索性因素分析（EFA）                                             | webR · psych                                          |
| [因素与结构](factors.md#验证性因素分析)      | 验证性因素分析（CFA）与多组测量等价性                             | webR · lavaan，多组有序题另用 semTools                |
| [因素与结构](factors.md#路径与结构方程模型)  | 观测变量路径分析、潜变量 SEM 与多组路径比较                       | webR · lavaan                                         |
| [因素与结构](cluster-models.md#潜在剖面分析) | 潜在剖面分析（LPA）                                               | TS · Worker                                           |

[检验力与样本量](tools.md)位于「工具」，无需导入数据。Pearson 相关使用 TS，其他设计使用 webR · stats。

## 计算和导出

- 分析使用[筛选后](variables.md#数据筛选)的数据。先把缺失编码标成缺失值，再核对报告中的有效样本量、变量顺序和组别。配对检验和重复测量方差分析使用宽表，每人一行。追踪混合效应模型使用长表，每人可有多行。
- 首次运行 webR 会从本站加载运行时。`stats` 随运行时提供，`psych`、`MASS`、`nnet`、`lavaan`、`semTools` 和 `nlme` 按需联网下载。大样本的多组模型、FIML 和大量 Bootstrap 可能需要数分钟。详见[数据保存和隐私](data.md#数据保存和隐私)。
- 报告支持复制和下载 Markdown，也能从[分析记录编排并导出 Word](publication.md)。带图的结果可在「统计报告」与图表之间切换，单独保存 PNG。修改变量、筛选或参数后请重新计算，切页后可在[分析记录](records.md)恢复结果。潜在剖面支持单独下载后验概率 CSV。
- 计算区显示当前阶段和耗时。点击「取消计算」可保留表单参数并中止长任务。首次启动 R 或加载扩展包时也可取消。
- 报告中的 `*`、`**` 和 `***` 分别表示 p < .05、p < .01 和 p < .001。请同时看估计值、区间、效应量和多重比较的校正方法。
- 若提示比较数量超限，请检查分组变量是否误用了学号等唯一标识，或减少同时分析的列数。

![统计视图](../readme/intro-1.png)
