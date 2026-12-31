# 快速开始

## 网页应用

1. 点击「导入数据」选择文件，或把文件拖到首页。也可点击「公开数据集」，在 [22 份数据](benchmarks.md#数据与模型)中选择要加载的一份。
2. 在「变量」里核对列名、缺失值和分组编码。需要计分或筛选时，先在这里处理。
3. 打开「统计」选择方法，指定变量和参数，点击「计算」。查看报告时先核对有效样本量和变量顺序。
4. 在「分析记录」里勾选要保留的结果，点击「编排报告」导出 Word 或 Markdown。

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

常用函数可直接从 [`psychpen`](https://psychpen.leaf.place/docs/zh-CN/api/modules/psychpen/) 导入。各模块的导入路径、参数和返回值见 [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/)。
