import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../hooks/useNav'
import { setConversion, useUtility } from '../hooks/useUtility'
import { conversionField, conversionResult, distributions } from '../lib/calculates/conversion'
import { initialDemo, samplingRows, updateDemo } from '../lib/calculates/distributionDemo'
import { tx } from '../lib/locale'
import { Funcs } from './enum'
import { convertStatistic, showDistribution } from './utilities'

function open(page: TOOLS_VIEW_SUB_PAGES_LABELS) {
  useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
}

function convert(raw: unknown) {
  const { distribution: id, from, value, df1, df2 } = convertStatistic.schema.parse(raw)
  const distribution = distributions.find((item) => item.id === id)
  if (!distribution) throw new Error('未找到指定分布')
  const { degrees, symbol } = distribution
  const name = tx(distribution.name, distribution.nameEn),
    tail = tx(distribution.tail, distribution.tailEn)
  if (degrees === 0 && (df1 !== undefined || df2 !== undefined))
    throw new Error('标准正态分布无须自由度')
  if (degrees === 1 && (df1 === undefined || df2 !== undefined)) throw new Error('此分布仅需要 df1')
  if (degrees === 2 && (df1 === undefined || df2 === undefined))
    throw new Error('F 分布需要 df1 和 df2')
  const inverse = from === 'p'
  const input = { value, df1: df1 ?? 1, df2: df2 ?? 1 }
  const result = conversionResult(distribution, inverse, input)
  if (!result) throw new Error('换算值超出范围，p 须在 0 到 1 之间，F 和卡方统计量须非负')
  open(TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE)
  setConversion(conversionField(distribution, inverse), input, true)
  const df = degrees === 2 ? `，df₁ = ${df1}，df₂ = ${df2}` : degrees === 1 ? `，df = ${df1}` : ''
  return `${name}（${tail}${df}）\n\n${inverse ? 'p' : symbol} = ${value}，${inverse ? symbol : 'p'} = ${result}`
}

function demonstrate(raw: unknown) {
  const { distribution, ...changes } = showDistribution.schema.parse(raw)
  const student = distribution === 't'
  if (!student && (changes.df !== undefined || changes.display !== undefined))
    throw new Error('仅 t 分布演示可指定自由度和展示统计量')
  const page = student
    ? TOOLS_VIEW_SUB_PAGES_LABELS.T_DISTRIBUTION
    : TOOLS_VIEW_SUB_PAGES_LABELS.NORMAL_DISTRIBUTION
  const current = useUtility.getState().demo
  const samePage = current && Boolean(current.population.df) === student
  const demo = updateDemo(samePage ? current : initialDemo(student), {
    ...changes,
    running:
      changes.running ?? (changes.samples || changes.reset ? false : samePage ? undefined : true),
  })
  open(page)
  useUtility.setState({ demo })
  const label = student ? (demo.scores ? 't 值' : '样本均值') : '观测值'
  const status = demo.running ? '动态抽样中' : '已暂停'
  const rows = samplingRows(demo.summary, demo.population).map(
    ([key, value]) => `| ${key} | ${value} |`,
  )
  return `${page}（${label}），${status}，每半秒 ${demo.speed} 次。以下为本次操作时的模拟结果。\n\n| 统计量 | 数值 |\n| --- | ---: |\n${rows.join('\n')}`
}

export function executeUtility(
  fn: typeof Funcs.CONVERT_STATISTIC | typeof Funcs.SHOW_DISTRIBUTION,
  raw: unknown,
): string {
  return fn === Funcs.CONVERT_STATISTIC ? convert(raw) : demonstrate(raw)
}
