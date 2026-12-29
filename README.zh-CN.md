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

在上图的 300 条模拟记录中，阅读兴趣与自主支持呈正相关（Spearman ρ = .436，双侧 p < .001）。[带拟合线和置信带的散点图](readme/intro-2.png)展示了两者的关系。

网页版支持 [18 种统计图](docs/plots.md)，可导出为 SVG 或 300、600 dpi 的 PNG。

## 统计方法

- 描述统计、列联表、t 检验、秩检验、相关分析和样本量估计
- 方差分析、协方差分析、多元方差分析、线性与 Logistic 回归、ROC 曲线和混合模型
- 中介与调节、项目分析、信度、探索性与验证性因素分析、结构方程和潜在剖面

[48 个操作示例](docs/methods.md) · [统计库用法](docs/api.md)

## 性能

在 Apple M3 上预热后，PsychPen 在 21 个公开数据集的 **72 组测试中全部用时最短**。相对 R 和 webR，中位加速倍数分别为 **21.1 倍**和 **110 倍**。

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

按上述标准，**PsychPen 全部达标，R 默认设置下仅 356 项（78.41%）达标**。通过[调整 R 的参数](docs/benchmarks.md#r-的调整设置)提高其精度后，R 增至 369 项（81.28%）达标。

_另有 14 项 CFA 结果因定标或统计口径不同，不计入这 454 项，见下表：_

| 数据集 · 估计方法 | 未纳入比较的统计量             | 项数 | 原因                                                                     |
| ----------------- | ------------------------------ | ---: | ------------------------------------------------------------------------ |
| HS1939 · ML、MLR  | 每个模型的 SRMR、AIC、BIC      |    6 | PsychPen 估计题目截距，R 的 lavaan 默认不估计                            |
| bfi · WLSMV       | N2–N5 的非标准化载荷及其标准误 |    8 | 对每道题的潜在反应，PsychPen 将残差方差固定为 1，lavaan 将总方差固定为 1 |

[精度与性能规范](docs/development.md#数值精度与性能) · [完整对照表与数据来源](docs/benchmarks.md#数值精度与-r-对照) · [逐项参考值和误差](docs/package-precision.csv) · [双方默认结果](docs/package-accuracy.csv)

## 文档

[使用手册](docs/README.md) · [导入与隐私](docs/data.md) · [量表计分与追踪](docs/study.md) · [分析记录与复算](docs/records.md) · [报告编排](docs/publication.md) · [AI 助手](docs/assistant.md) · [开发和部署](docs/development.md) · [版本发布](https://github.com/LeafYeeXYZ/PsychPen/releases)

## 许可

[GPL-3.0](LICENSE) · [第三方许可](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.2) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.2
