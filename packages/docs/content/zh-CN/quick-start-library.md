[快速开始（网页应用）](README.md) · [English](../quick-start-library.md) · [npm](https://www.npmjs.com/package/psychpen)

# 快速开始（统计库）

PsychPen 使用 ES 模块，可在 Node.js 20 及以上版本或兼容 ES2023 的浏览器中运行。

```sh
npm install psychpen
```

用 `describe` 计算一列得分的均值和样本标准差。

```js
import { describe } from 'psychpen'

const { mean, sd } = describe([72, 78, 84])
console.log(mean, sd)
```

常用函数可直接从 [`psychpen`](https://psychpen.leaf.place/docs/zh-CN/api/modules/psychpen/) 导入。各模块的导入路径、参数和返回值见 [API 参考](api.md)。
