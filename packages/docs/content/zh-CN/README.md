# 快速开始

## 网页应用

进入[应用主页](https://psychpen.leaf.place/)后，点击「导入数据」或「公开数据集」可在 PsychPen 打开数据；未导入数据时也可在「[工具](tools.md)」页使用样本量计算、统计量-显著性互转等工具。

- 「[变量](variables.md)」页可进行变量转换、缺失值定义和插补等数据操作。
- 「[统计](statistics.md)」页可选择需要的统计方法进行计算。
- 「[绘图](plots.md)」页可绘制散点图、分布图、构成图等统计图表。

可将统计结果和图表加入[统计报告](reports.md#编排报告)，导出为 Word 或 Markdown。

## AI 助手

网页应用内置 [AI 助手](assistant.md)，可用对话的方式操作 PsychPen 进行数据处理、统计分析和图表绘制操作，并对结果进行解读。

未来 PsychPen 还将提供 [WebMCP](https://webmachinelearning.github.io/webmcp/) 支持，方便外部 Agent 调用 PsychPen 的各项能力。

## 统计库

PsychPen 使用 ES 模块，可在 Node.js 22 及以上版本或兼容 ES2023 的浏览器中运行。部分统计方法使用 WebAssembly SIMD 加速，不支持时自动降级到 JavaScript。

```sh
npm install psychpen
```

```js
import { readFile } from 'node:fs/promises'

import { cfa } from 'psychpen'
import { readCsv } from 'psychpen/sheet'

const { rows } = await readCsv(await readFile('survey.csv'))
const result = cfa(rows, { factors: { stress: ['a', 'b', 'c', 'd'] } })

console.log(result)
```

所有 API 都拥有完整的文档注释，详见 [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/)。
