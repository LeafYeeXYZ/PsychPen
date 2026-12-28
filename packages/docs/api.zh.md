从 [`psychpen`](modules/psychpen/) 导入常用方法。按名称搜索 `pearson` 等方法，查看 Parameters、Returns 和源码。

```sh
npm install psychpen
```

## 第一次调用

```ts
import { pearson } from 'psychpen/correlation'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]
const { r, p } = pearson(x, y)
```

两列观测按位置配对。这里 `r` 为 0.8，双侧检验的 `p` 约为 0.104。[查看 pearson](functions/correlation.pearson/)

## 按任务查找

- [描述统计](modules/descriptive/) · [直方图分箱](functions/descriptive.histogram/) · [拟合趋势线](functions/regression.fitTrend/)
- [均值检验](modules/tests/) · [方差分析](modules/anova/) · [秩检验](modules/ranks/)
- [线性回归](functions/regression.linearRegression/) · [中介分析](modules/mediation/) · [混合模型](modules/mixed/)
- [信度](modules/reliability/) · [因素分析](modules/factors/) · [结构方程](modules/sem/)
- [检验力与样本量](functions/power.power/)

[统计库用法和示例](/docs/library/) · [48 种统计方法](/docs/methods/)
