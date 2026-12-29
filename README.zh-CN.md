# PsychPen

[![npm 版本](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js 版本要求](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](#安装)
[![TypeScript 类型声明](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](docs/zh-CN/api.md)
[![许可证](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**纯 TypeScript 统计库与在线统计分析软件**

[在线使用](https://psychpen.leaf.place) · [文档](https://psychpen.leaf.place/docs/zh-CN/) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [性能对照](docs/zh-CN/benchmarks.md) · [English](README.md)

在 Node.js 或浏览器中完成从假设检验到结构方程建模的统计分析。网页版内置 [**AI 助手**](docs/zh-CN/assistant.md)，可用自然语言处理数据、运行分析、绘图和解读结果。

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

[全部方法的可运行示例](tests/packageExamples.mjs) · [参数与返回值](docs/zh-CN/api.md)

## 网页版

在浏览器中完成量表计分、统计建模和绘图，将结果导出为 Word 或 Markdown。

![300 条模拟记录中阅读兴趣与自主支持的 Spearman 相关](readme/intro-1.png)

在上图的 300 条模拟记录中，阅读兴趣与自主支持呈正相关（Spearman ρ = .436，双侧 p < .001）。[带拟合线和置信带的散点图](readme/intro-2.png)展示了两者的关系。

网页版支持 [18 种统计图](docs/zh-CN/plots.md)，可导出为 SVG 或 300、600 dpi 的 PNG。

## 统计方法

- 描述统计、列联表、t 检验、秩检验、相关分析和样本量估计
- 方差分析、协方差分析、多元方差分析、线性与 Logistic 回归、ROC 曲线和混合模型
- 中介与调节、项目分析、信度、探索性与验证性因素分析、结构方程和潜在剖面

[48 个操作示例](docs/zh-CN/methods.md) · [统计库用法](docs/zh-CN/api.md)

## 性能

在 Apple M3 上预热后，PsychPen 在 22 个公开数据集的 **79 组测试中均快于 R**，中位加速 **21.9 倍**。在与 webR 对照的 77 组（不含 BIG5）测试中，中位加速 **126 倍**。

在大样本数据与支持的环境中，PsychPen 自动启用 **GPU 加速**。N = 19,718（BIG5）时，相比无 GPU 加速，有序题 CFA（WLSMV）加速 **3.55 倍**，潜在剖面分析加速 **2.10 倍**。

![八组统计分析的单次耗时与相对 PsychPen CPU 版的耗时倍数](readme/performance.svg)

[逐轮耗时](docs/package-benchmarks.csv) · [BIG5 上 CPU、GPU 和 R 的逐轮耗时](docs/gpu-benchmarks.csv)

## 数值精度

PsychPen 在设计时为所有连续统计量规定了 **10⁻¹² 的误差上限**。

在 22 个公开数据集的 79 组测试共得到 2,130 项统计结果。PsychPen 与**独立参考值**（通过公式、有限枚举或数值求解得到，十进制精度 100 位计算 + 150 位复核）相比，所有结果的误差**均未超过上限**。

下表按相同标准比较 PsychPen 和 R 的通过率：

| 79 组测试      | PsychPen | R（默认） | R（调整后） |
| -------------- | -------: | --------: | ----------: |
| 整组通过率     |  100.00% |    77.22% |      78.48% |
| 组内通过率均值 |  100.00% |    84.36% |      85.97% |

> 直接比较 PsychPen 和 R 的默认结果，**98.12%**（2,090 项）的绝对差不超过 **0.00005**。调整 R 的设置提高拟合精度后，仅 BIG5 有序题 CFA 的校正 χ² 仍超过该值，为 0.000491。

[各组结果](docs/package-pass-rates.csv) · [测试方法与参考值](docs/zh-CN/benchmarks.md#数值精度与-r-对照) · [R 的调整设置](docs/zh-CN/benchmarks.md#r-的调整设置)

## 文档

[使用手册](docs/zh-CN/README.md) · [导入与隐私](docs/zh-CN/data.md) · [量表计分与追踪](docs/zh-CN/study.md) · [分析记录与复算](docs/zh-CN/records.md) · [报告编排](docs/zh-CN/publication.md) · [AI 助手](docs/zh-CN/assistant.md) · [开发和部署](docs/zh-CN/development.md) · [版本发布](https://github.com/LeafYeeXYZ/PsychPen/releases)

## 许可

[GPL-3.0](LICENSE) · [第三方许可](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.28.0) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.28.0
