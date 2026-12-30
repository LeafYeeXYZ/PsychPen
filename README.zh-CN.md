# PsychPen

[![npm 版本](https://img.shields.io/npm/v/psychpen?logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/psychpen)
[![Node.js 版本要求](https://img.shields.io/node/v/psychpen?logo=nodedotjs&logoColor=white&color=43853D)](https://psychpen.leaf.place/docs/zh-CN/api/)
[![TypeScript 类型声明](https://img.shields.io/npm/types/psychpen?logo=typescript&logoColor=white&color=3178C6)](https://psychpen.leaf.place/docs/zh-CN/api/)
[![许可证](https://img.shields.io/npm/l/psychpen?logo=gnu&logoColor=white&color=4053A4)](LICENSE)

**纯 TypeScript 统计库与在线统计分析软件 · 零运行时依赖**

[在线使用](https://psychpen.leaf.place) · [文档](https://psychpen.leaf.place/docs/zh-CN/) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [English](README.md)

在 Node.js 或浏览器中完成从假设检验到结构方程建模的统计分析。网页版内置 [**AI 助手**](https://psychpen.leaf.place/docs/zh-CN/assistant/)，可用自然语言处理数据、运行分析、绘图和解读结果。

支持的[统计方法](https://psychpen.leaf.place/docs/zh-CN/statistics/)包括：一元/多元方差分析、探索性/验证性因素分析、样本量估计、协方差分析、线性与 Logistic 回归、ROC 曲线、混合模型、中介与调节、结构方程模型、信度分析、潜在剖面等。

```sh
npm install psychpen
```

```typescript
import { cfa } from 'psychpen'

const { fit, loadings } = cfa(data, {
  factors: {
    motivation: ['M1', 'M2', 'M3'],
    engagement: ['E1', 'E2', 'E3'],
  },
  estimator: 'MLR',
})

console.log(fit.cfi, fit.rmsea, fit.srmr)
console.table(loadings)
```

## [网页版](https://psychpen.leaf.place)

网页版提供 22 份公开数据集，也支持导入自己的数据。可在浏览器中完成量表计分、统计建模和绘图，将结果导出为 Word 或 Markdown。

网页版支持 [18 种统计图](https://psychpen.leaf.place/docs/zh-CN/plots/)，可导出为 SVG 或 300、600 dpi 的 PNG。

## [性能](https://psychpen.leaf.place/docs/zh-CN/benchmarks/#计算速度)

在 Apple M3 上预热后，PsychPen 在 22 个公开数据集的 **79 组测试中均快于 R**，中位加速 **21.9 倍**。在与 webR 对照的 77 组（不含 BIG5）测试中，中位加速 **126 倍**。

在大样本数据与支持的环境中，PsychPen 自动启用 [**GPU 加速**](https://psychpen.leaf.place/docs/zh-CN/benchmarks/#大样本-webgpu-对照)。N = 19,718（BIG5）时，相比无 GPU 加速，有序题 CFA（WLSMV）加速 **3.55 倍**，潜在剖面分析加速 **2.10 倍**。

![八组统计分析的单次耗时与相对 PsychPen CPU 版的耗时倍数](readme/performance.svg)

## [数值精度](https://psychpen.leaf.place/docs/zh-CN/benchmarks/#数值精度与-r-对照)

PsychPen 在设计时为所有连续统计量规定了 **10⁻¹² 的误差上限**。

在 22 个公开数据集的 79 组测试共得到 2,130 项统计结果。PsychPen 与[**独立参考值**](https://psychpen.leaf.place/docs/zh-CN/benchmarks/#独立参考值)（通过公式、有限枚举或数值求解得到，十进制精度 100 位计算 + 150 位复核）相比，所有结果的误差**均未超过上限**。

下表按相同标准比较 PsychPen 和 R 的[通过率](packages/psychpen/benchmarks/results/package-pass-rates.csv)：

| 79 组测试      | PsychPen | R（默认） | R（调整后） |
| -------------- | -------: | --------: | ----------: |
| 整组通过率     |  100.00% |    77.22% |      78.48% |
| 组内通过率均值 |  100.00% |    84.36% |      85.97% |

若直接比较 PsychPen 和 R 的默认结果，**98.12%**（2,090 项）的绝对差不超过 **0.00005**。[调整 R 的设置](https://psychpen.leaf.place/docs/zh-CN/benchmarks/#r-的调整设置)提高拟合精度后，仅 BIG5 有序题 CFA 的校正 χ² 仍超过该值，为 0.000491。

## 许可

[GPL-3.0](LICENSE) · [第三方许可](public/licenses)

## 引用信息

Ye, Y. (2026). _PsychPen: A TypeScript statistics library and web app_ (Version 3.28.1) [Computer software]. GitHub. https://github.com/LeafYeeXYZ/PsychPen/releases/tag/v3.28.1
