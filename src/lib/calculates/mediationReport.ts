import { generator } from '../random'
import { SimpleMediationModel } from '../statistics/mediation/simple'
import { markP, markS } from '../utils'
import { reportLabel } from './reportLabel'

export type MediationInput = {
  x: string
  m: string
  y: string
  B: number
  seed?: number
  N: number
  xData: number[]
  mData: number[]
  yData: number[]
}
export function buildMediationReport(config: MediationInput): string {
  const { B, N, xData, mData, yData } = config
  const [x, m, y] = [config.x, config.m, config.y].map(reportLabel)
  const model = new SimpleMediationModel(xData, mData, yData)
  const seed = config.seed ?? 2026
  const bs = model.bootstrap(B, 0.05, generator(seed))
  const es = model.effectSize
  const includeZero = bs.ab[0] <= 0 && bs.ab[1] >= 0
  const opposing = model.cPrime * model.ab < 0
  const unstable = bs.c[0] <= 0 && bs.c[1] >= 0
  const caution =
    opposing || unstable
      ? `> ${opposing ? '直接效应与间接效应方向相反，可能相互抵消。' : ''}${unstable ? '总效应的置信区间包含零。' : ''}请优先报告间接效应及其区间，避免将 ab/c 解释为中介百分比。`
      : ''
  return `
## 1 简单中介效应模型

以“${x}”为自变量，“${m}”为中介变量，“${y}”为因变量构建简单中介效应模型，样本量为 ${N}。置信区间通过 Bootstrap 百分位法获得，剔除共线或无变异的重抽样后，有效抽样次数为 ${B}，随机种子为 ${seed}。中介效应的置信区间${includeZero ? '包含零' : '不包含零'}，中介效应${includeZero ? '不显著' : '显著'}。

结果如表 1 所示.

> 表 1 - 简单中介效应模型

| 参数 | 值 | 统计量 (t) | 显著性 (p) | 95%置信区间 |
| :---: | :---: | :---: | :---: | :---: |
| c (x 对 y 的总效应) | ${markS(model.c)} | ${markS(model.cT, model.cP)} | ${markP(model.cP)} | [${markS(bs.c[0])}, ${markS(bs.c[1])}] |
| c' (控制 m 后 x 对 y 的效应 / x 对 y 的直接效应) | ${markS(model.cPrime)} | ${markS(model.cPrimeT, model.cPrimeP)} | ${markP(model.cPrimeP)} | [${markS(bs.cPrime[0])}, ${markS(bs.cPrime[1])}] |
| a (x 对 m 的效应) | ${markS(model.a)} | ${markS(model.aT, model.aP)} | ${markP(model.aP)} | [${markS(bs.a[0])}, ${markS(bs.a[1])}] |
| b (控制 x 后 m 对 y 的效应) | ${markS(model.b)} | ${markS(model.bT, model.bP)} | ${markP(model.bP)} | [${markS(bs.b[0])}, ${markS(bs.b[1])}] |
| ab (x 对 y 的中介效应) | ${markS(model.ab)} | - | - | [${markS(bs.ab[0])}, ${markS(bs.ab[1])}] |

## 2 中介效应的效应量

${caution}

结果如表 2 所示.

> 表 2 - 中介效应的效应量

| 方法 | 结果 |
| :---: | :---: |
| P<sub>M</sub> = ab / c (中介效应占总效应的比例) | ${opposing || unstable || !Number.isFinite(es.PM) ? '—' : markS(es.PM)} |
| R<sub>M</sub> = ab / c' (中介效应与直接效应之比) | ${Number.isFinite(es.RM) ? markS(es.RM) : '—'} |
| v<sup>2</sup> = a<sup>2</sup>b<sup>2</sup> | ${markS(es.v2)} |
| 标准化的 ab | ${markS(es.standarizedAB())} |
	`
}
