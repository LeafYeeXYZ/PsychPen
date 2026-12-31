# 快速开始

[English](../README.md) · [在线使用](https://psychpen.leaf.place) · [项目首页](../../../../README.zh-CN.md) · [开发和部署](development.md) · [网页应用](#网页应用) · [统计库](#统计库) · [npm](https://www.npmjs.com/package/psychpen) · [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/) · [性能与精度](benchmarks.md) · [更新记录](../../../../CHANGELOG.md)

## 网页应用

1. 点击「导入数据」选择文件，或把文件拖到首页。也可点击「公开数据集」，在 [22 份数据](benchmarks.md#数据与模型)中选择要加载的一份。
2. 在「变量」里核对列名、缺失值和分组编码。需要计分或筛选时，先在这里处理。
3. 打开「统计」选择方法，指定变量和参数，点击「计算」。查看报告时先核对有效样本量和变量顺序。
4. 在「分析记录」里勾选要保留的结果，点击「编排报告」导出 Word 或 Markdown。

### 按任务查找

| 使用指南                | 操作                                       |
| ----------------------- | ------------------------------------------ |
| [数据](data.md)         | 导入文件、核对数据、导出筛选后的记录       |
| [AI 助手](assistant.md) | 配置服务、核对引用来源                     |
| [变量](variables.md)    | 处理缺失值、量表计分、宽长转换、筛选数据   |
| [统计](statistics.md)   | 选择方法、设置参数、解读结果               |
| [绘图](plots.md)        | 选择图形、核对图表数据、保存图片           |
| [工具](tools.md)        | 估算样本量、观察抽样分布、换算统计量和概率 |
| [报告](reports.md)      | 对照结果、复算、编排和导出图表             |

## 统计库

PsychPen 使用 ES 模块，可在 Node.js 20 及以上版本或兼容 ES2023 的浏览器中运行。相关矩阵、回归、方差分析、因子分析、混合模型、结构方程模型、潜在剖面分析和 Bootstrap 可使用 WebAssembly SIMD 加速。不支持时自动使用 JavaScript。

```sh
npm install psychpen
```

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

常用函数可直接从 [`psychpen`](https://psychpen.leaf.place/docs/zh-CN/api/modules/psychpen/) 导入。各模块的导入路径、参数和返回值见 [API 参考](api.md)。
