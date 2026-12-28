Import common methods from [`psychpen`](modules/psychpen/) or use an individual module. Search for a function to inspect its signature, parameters and return type.

```sh
npm install psychpen
```

## First call

```ts
import { pearson } from 'psychpen/correlation'

const x = [1, 2, 3, 4, 5]
const y = [1, 3, 2, 5, 4]
const { r, p } = pearson(x, y)
```

Observations are paired by position. Here `r` is 0.8 and the two-sided `p` value is about 0.104. [See pearson](functions/correlation.pearson/)

## Browse by task

- [Descriptive statistics](modules/descriptive/) · [Histogram bins](functions/descriptive.histogram/) · [Trend lines](functions/regression.fitTrend/)
- [Mean tests](modules/tests/) · [ANOVA](modules/anova/) · [Rank tests](modules/ranks/)
- [Linear regression](functions/regression.linearRegression/) · [Mediation](modules/mediation/) · [Mixed models](modules/mixed/)
- [Reliability](modules/reliability/) · [Factor analysis](modules/factors/) · [Structural equations](modules/sem/)
- [Power and sample size](functions/power.power/)

[Library examples](/docs/en/library/) · [48 statistical methods](/docs/en/methods/)
