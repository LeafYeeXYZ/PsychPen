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

## 数值一致性

与 R 对照的 454 项结果中，**372 项（81.94%）相差不超过 10⁻⁸**。**仅 17 项相差超过 10⁻⁶**，14 项为 R 默认设置的精度问题导致，如下图所示。

> \*：对于随机斜率模型的 6 项结果，以 REML 解析解为准，PsychPen 这 6 项的绝对误差均小于 R 默认设置下的误差。将 R 包 `nlme` 的初始 EM 迭代次数从 25 次增至 100 次后，PsychPen 与 R 的结果绝对差均小于 10⁻¹²。
>
> \*\*：对于 bfi 有序 Logistic 回归的 5 个阈值和 N1 系数，以及 NeuroCog 多项 Logistic 回归的 2 个截距，以 70 位十进制精度独立求得的数值解为准，PsychPen 这 8 项的绝对误差均小于 10⁻¹⁴。将 R 的 `MASS::polr` 和 `nnet::multinom` 默认结果作为初值，再用牛顿法迭代 3 次后，PsychPen 与精修结果的绝对差分别小于 10⁻¹⁴ 和 10⁻¹³。

![PsychPen 与 R 绝对差超过 10⁻⁶ 的 17 项结果，按差值降序排列](readme/agreement.svg)

[全部结果与数据来源](docs/benchmarks.md) · [R 对照](docs/package-accuracy.csv)

## 文档

[使用手册](docs/README.md) · [导入与隐私](docs/data.md) · [量表计分与追踪](docs/study.md) · [分析记录与复算](docs/records.md) · [报告编排](docs/publication.md) · [AI 助手](docs/assistant.md) · [深色主题](readme/intro-3.png) · [手机预览](readme/mobile.png) · [开发和部署](docs/development.md) · [版本发布](https://github.com/LeafYeeXYZ/PsychPen/releases)

## 许可

[GPL-3.0](LICENSE) · [第三方许可](public/licenses)

## Citation

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.26.1) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.26.1
