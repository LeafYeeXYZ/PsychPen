# PsychPen

[![npm 版本](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js 版本要求](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](#安装)
[![TypeScript 类型声明](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](docs/api.md)
[![许可证](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**纯 TypeScript 统计库与在线统计分析软件**

[在线使用](https://psychpen.leaf.place) · [文档](https://psychpen.leaf.place/docs/) · [API 参考](https://psychpen.leaf.place/docs/api/) · [性能对照](docs/benchmarks.md) · [English](README.md)

在 Node.js 或浏览器中完成从假设检验到结构方程建模的统计分析。网页版内置 [**AI 助手**](docs/assistant.md)，可用自然语言处理数据、运行分析、绘图和解读结果。

**48 种统计方法 · 运行时零依赖**

## 安装

```sh
npm install psychpen
```

统计库提供 ES 模块和 TypeScript 声明，适用于 Node.js 20 及以上版本和支持 ES2023 的浏览器。

## 快速上手

```ts
import { pearson, spearman, linearRegression, kmeans1d } from 'psychpen'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]

pearson(x, y).r // 0.8
spearman(x, y).rho // 0.8
linearRegression(x, y).r2 // 0.64
kmeans1d([9, 0, 1, 9, 10], 2) // [1, 0, 0, 1, 1]
```

做验证性因素分析时，每行是一名被试的记录，按因子列出对应的题目列名。

```ts
import { cfa } from 'psychpen/sem'

const result = cfa(data, {
  factors: {
    motivation: ['M1', 'M2', 'M3'],
    engagement: ['E1', 'E2', 'E3'],
  },
  estimator: 'MLR',
})

console.log(result.fit.cfi, result.fit.rmsea, result.loadings)
```

[全部方法的可运行示例](tests/packageExamples.mjs) · [参数与返回值](docs/api.md)

## 网页版

在浏览器中完成量表计分、统计建模和绘图，将结果导出为 Word 或 Markdown。

![300 条模拟记录中阅读兴趣与自主支持的 Spearman 相关](readme/intro-1.png)

1. 点击「打开示例数据」，载入 300 条阅读与学习模拟记录。
2. 在「统计」中搜索 `Spearman`，选择「阅读兴趣」和「自主支持」，点击「计算」。结果为 ρ = .436，双侧 p < .001。
3. 在「绘图」中选择「基础散点图」，用自主支持做横轴，阅读兴趣做纵轴，[显示线性拟合与置信带](readme/intro-2.png)。点击「生成」，再保存 SVG 或 300、600 dpi 的 PNG。

用 [18 种统计图](docs/plots.md)展示分布、重复测量、相关和效应量。

## 统计方法

- 描述统计、列联表、t 检验、秩检验、相关分析和样本量估计
- 方差分析、协方差分析、多元方差分析、线性与 Logistic 回归、ROC 曲线和混合模型
- 中介与调节、项目分析、信度、探索性与验证性因素分析、结构方程和潜在剖面

[48 个操作示例](docs/methods.md) · [统计库用法](docs/api.md)

## 性能

在 Apple M3 上预热后，PsychPen 在 21 个公开数据集的 **72 组测试中全部用时最短**。相对 R 和 webR，中位加速倍数分别为 **19.2 倍**和 **110 倍**。

![PsychPen 耗时最长的 8 组分析，比较三方耗时及相对倍数](readme/performance.svg)

[逐轮耗时](docs/package-benchmarks.csv)

## 数值精度

对条件良好的常规数据，PsychPen 为每类统计量设定一个误差上限：

| 统计量或方法                                                            |  上限 |
| ----------------------------------------------------------------------- | ----: |
| 计数、样本量、整数自由度、确定的离散选择                                |     0 |
| 未单列的连续统计量，包括描述统计、相关系数、回归、单因子 EFA 和单因子 ω | 10⁻¹² |
| 多因子 EFA、混合模型                                                    | 10⁻¹⁰ |
| CFA、SEM、潜在剖面分析                                                  |  10⁻⁸ |

21 个公开数据集共得到 454 项可比结果。独立参考值包括 224 项直接计算值（通过公式或有限枚举得到）和 230 项高精度数值解，均用 100 位十进制精度计算。

> _另有 14 项 CFA 结果因定标或统计口径不同，只列原值，不计入这 454 项。_

按同一标准，PsychPen 有 **445 项（98.02%）达标**，R 默认设置下有 **356 项（78.41%）达标**。

> _PsychPen 超限的 9 项为 Games–Howell 的 6 个区间端点和 Tukey 的 3 个区间半宽。最大绝对误差为 1.17 × 10⁻⁷，出现在 Games–Howell 的区间端点。_

下表列出 PsychPen 与各结果的绝对差，同一方法的同一统计量逐列取最大值。以直接计算值为准的 224 项，PsychPen 全部达标，表中省略。另有 136 项双方默认结果之间、各自与高精度数值解相比均达标，亦在表中省略。

| 统计方法              | 统计量       | 与高精度数值解之差 | 与 R（默认）之差 |       与 R（调整后）之差 |
| --------------------- | ------------ | -----------------: | ---------------: | -----------------------: |
| Tukey 事后比较        | 区间半宽     |       6.76 × 10⁻¹¹ |     2.27 × 10⁻¹³ |                        – |
| Games–Howell 事后比较 | 区间下限     |        1.17 × 10⁻⁷ |     5.43 × 10⁻¹¹ |                        – |
| Games–Howell 事后比较 | 区间上限     |        1.17 × 10⁻⁷ |     5.43 × 10⁻¹¹ |                        – |
| 二元 Logistic         | 截距         |       1.33 × 10⁻¹⁵ |      1.18 × 10⁻⁸ | 3.55 × 10⁻¹⁵<sup>a</sup> |
| 二元 Logistic         | 斜率         |       1.93 × 10⁻¹⁷ |     3.44 × 10⁻¹⁰ | 1.91 × 10⁻¹⁷<sup>a</sup> |
| 二元 Logistic         | 截距标准误   |       2.08 × 10⁻¹⁶ |      2.35 × 10⁻⁵ |  1.02 × 10⁻⁹<sup>a</sup> |
| 二元 Logistic         | 斜率标准误   |       4.28 × 10⁻¹⁸ |      7.01 × 10⁻⁷ | 3.03 × 10⁻¹¹<sup>a</sup> |
| 二元 Logistic         | 似然比 χ²    |        9.4 × 10⁻¹⁵ |     1.42 × 10⁻¹² | 1.36 × 10⁻¹²<sup>a</sup> |
| 有序 Logistic         | 斜率         |       3.86 × 10⁻¹⁶ |      3.79 × 10⁻⁶ |   9.5 × 10⁻⁹<sup>b</sup> |
| 有序 Logistic         | 阈值         |       2.61 × 10⁻¹⁵ |      1.13 × 10⁻⁵ |  1.07 × 10⁻⁷<sup>b</sup> |
| 有序 Logistic         | AIC          |       1.49 × 10⁻¹³ |      1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| 有序 Logistic         | BIC          |       6.75 × 10⁻¹³ |      1.05 × 10⁻⁷ | 5.64 × 10⁻¹¹<sup>b</sup> |
| 多项 Logistic         | 截距         |       1.05 × 10⁻¹⁵ |      7.02 × 10⁻⁶ |     2 × 10⁻⁷<sup>c</sup> |
| 多项 Logistic         | 斜率         |       3.18 × 10⁻¹⁷ |       7.5 × 10⁻⁷ |  3.39 × 10⁻⁹<sup>c</sup> |
| 多项 Logistic         | AIC          |       1.14 × 10⁻¹⁴ |      3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| 多项 Logistic         | BIC          |       1.69 × 10⁻¹⁴ |      3.54 × 10⁻⁹ | 2.27 × 10⁻¹³<sup>c</sup> |
| McDonald’s ω          | ω            |       2.35 × 10⁻¹⁷ |      8.85 × 10⁻⁸ | 2.41 × 10⁻¹⁰<sup>e</sup> |
| 探索性因子分析        | 载荷         |       1.53 × 10⁻¹⁶ |      7.67 × 10⁻⁷ | 1.17 × 10⁻¹⁰<sup>d</sup> |
| 验证性因子分析（ML）  | 标准化载荷   |       6.78 × 10⁻¹⁰ |      3.44 × 10⁻⁷ |                        – |
| 验证性因子分析（ML）  | 非标准化载荷 |       6.48 × 10⁻¹⁰ |      6.29 × 10⁻⁷ |                        – |
| 验证性因子分析（ML）  | 载荷标准误   |       1.41 × 10⁻¹⁰ |       1.3 × 10⁻⁷ |                        – |
| 验证性因子分析（MLR） | 校正 χ²      |       8.31 × 10⁻¹³ |      9.52 × 10⁻⁶ |                        – |
| 验证性因子分析（MLR） | CFI          |       1.08 × 10⁻¹⁵ |      1.13 × 10⁻⁸ |                        – |
| 验证性因子分析（MLR） | TLI          |       1.63 × 10⁻¹⁵ |      1.69 × 10⁻⁸ |                        – |
| 验证性因子分析（MLR） | 标准化载荷   |       4.07 × 10⁻¹⁴ |      3.44 × 10⁻⁷ |                        – |
| 验证性因子分析（MLR） | 非标准化载荷 |        6.6 × 10⁻¹⁴ |      6.29 × 10⁻⁷ |                        – |
| 验证性因子分析（MLR） | 载荷标准误   |       2.55 × 10⁻¹⁴ |      2.59 × 10⁻⁷ |                        – |
| 缺失数据 CFA（FIML）  | 校正 χ²      |       4.16 × 10⁻¹¹ |      2.91 × 10⁻⁵ |                        – |
| 缺失数据 CFA（FIML）  | CFI          |       1.52 × 10⁻¹⁴ |      4.26 × 10⁻⁸ |                        – |
| 缺失数据 CFA（FIML）  | TLI          |       3.04 × 10⁻¹⁴ |      8.53 × 10⁻⁸ |                        – |
| 缺失数据 CFA（FIML）  | 标准化载荷   |       7.33 × 10⁻¹⁴ |      7.13 × 10⁻⁸ |                        – |
| 缺失数据 CFA（FIML）  | 非标准化载荷 |       1.54 × 10⁻¹³ |      1.46 × 10⁻⁷ |                        – |
| 有序题 CFA（WLSMV）   | 校正 χ²      |        1.2 × 10⁻¹⁰ |      3.83 × 10⁻⁶ |                        – |
| 潜在剖面分析          | 熵           |        6.7 × 10⁻¹⁴ |      4.83 × 10⁻⁸ |                        – |

> R 的调整设置：
>
> <sup>a</sup> 二元 Logistic 用 `stats::glm`，设置 `glm.control(epsilon = 1e-14)` <br />
> <sup>b</sup> 有序 Logistic 用 `MASS::polr`，设置 `control = list(reltol = 1e-12)` <br />
> <sup>c</sup> 多项 Logistic 用 `nnet::multinom`，设置 `reltol = 1e-12` <br />
> <sup>d</sup> 单因子 ML 载荷用 `stats::factanal`，设置 `control = list(opt = list(factr = 1000))` <br />
> <sup>e</sup> 单因子 ω 的 MINRES 拟合用 `stats::optim` 的 L-BFGS-B，设置 `control = list(factr = 1000)`（另试 `factr = 1` 时未收敛）

[精度与性能规范](docs/development.md#数值精度与性能) · [完整对照表与数据来源](docs/benchmarks.md#数值精度与-r-对照) · [逐项参考值和误差](docs/package-precision.csv) · [双方默认结果](docs/package-accuracy.csv)

## 文档

[使用手册](docs/README.md) · [导入与隐私](docs/data.md) · [量表计分与追踪](docs/study.md) · [分析记录与复算](docs/records.md) · [报告编排](docs/publication.md) · [AI 助手](docs/assistant.md) · [深色主题](readme/intro-3.png) · [手机预览](readme/mobile.png) · [开发和部署](docs/development.md) · [版本发布](https://github.com/LeafYeeXYZ/PsychPen/releases)

## 许可

[GPL-3.0](LICENSE) · [第三方许可](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.2) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.2
