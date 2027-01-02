import { distributionProbability } from 'psychpen/distributions'

import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../hooks/useNav'
import { setConversion, showDemo, useUtility } from '../hooks/useUtility'
import { conversionField, conversionResult, distributions } from '../lib/calculates/conversion'
import { initialDemo, samplingRows, updateDemo } from '../lib/calculates/distributionDemo'
import { showHypothesis } from '../lib/calculates/hypothesis'
import { eventText } from '../lib/calculates/probability'
import { showSimulation } from '../lib/calculates/simulation'
import { tx } from '../lib/locale'
import { menuName } from '../lib/menu'
import { Funcs } from './enum'
import {
  convertStatistic,
  showDistribution,
  exploreDistribution,
  samplingTool,
  hypothesisTool,
} from './utilities'

function open(page: TOOLS_VIEW_SUB_PAGES_LABELS) {
  useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
}

function convert(raw: unknown) {
  const { distribution: id, from, value, df1, df2 } = convertStatistic.schema.parse(raw)
  const distribution = distributions.find((item) => item.id === id)
  if (!distribution) throw new Error(tx('未找到指定分布', 'Distribution not found.'))
  const { degrees, symbol } = distribution
  const name = tx(distribution.name, distribution.nameEn),
    tail = tx(distribution.tail, distribution.tailEn)
  if (degrees === 0 && (df1 !== undefined || df2 !== undefined))
    throw new Error(
      tx('标准正态分布无须自由度', 'The standard normal distribution takes no degrees of freedom.'),
    )
  if (degrees === 1 && (df1 === undefined || df2 !== undefined))
    throw new Error(tx('此分布仅需要 df1', 'Provide only df1 for this distribution.'))
  if (degrees === 2 && (df1 === undefined || df2 === undefined))
    throw new Error(tx('F 分布需要 df1 和 df2', 'Provide df1 and df2 for the F distribution.'))
  const inverse = from === 'p'
  const input = { value, df1: df1 ?? 1, df2: df2 ?? 1 }
  const result = conversionResult(distribution, inverse, input)
  if (!result)
    throw new Error(
      tx(
        '换算值超出范围，p 须在 0 到 1 之间，F 和卡方统计量须非负',
        'Use a p-value between 0 and 1 and a nonnegative F or chi-square statistic.',
      ),
    )
  open(TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE)
  setConversion(conversionField(distribution, inverse), input, true)
  const df =
    degrees === 2
      ? tx('，df₁ = {0}，df₂ = {1}', ', df₁ = {0}, df₂ = {1}', df1, df2)
      : degrees === 1
        ? tx('，df = {0}', ', df = {0}', df1)
        : ''
  return tx(
    '{0}（{1}{2}）\n\n{3} = {4}，{5} = {6}',
    '{0} ({1}{2})\n\n{3} = {4}, {5} = {6}',
    name,
    tail,
    df,
    inverse ? 'p' : symbol,
    value,
    inverse ? symbol : 'p',
    result,
  )
}

function demonstrate(raw: unknown) {
  const { distribution, ...changes } = showDistribution.schema.parse(raw)
  const student = distribution === 't'
  if (!student && (changes.df !== undefined || changes.display !== undefined))
    throw new Error(
      tx(
        '仅 t 分布演示可指定自由度和展示统计量',
        'Only the t distribution takes df and display settings.',
      ),
    )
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
  showDemo({ demo })
  const label = student
    ? demo.scores
      ? tx('t 值', 't statistic')
      : tx('样本均值', 'Sample mean')
    : tx('观测值', 'Observation')
  const status = demo.running ? tx('动态抽样中', 'sampling') : tx('已暂停', 'paused')
  const rows = samplingRows(demo.summary, demo.population).map(
    ([key, value]) => `| ${key} | ${value} |`,
  )
  return tx(
    '{0}（{1}），{2}，每半秒 {3} 次，种子 {5}。\n\n| 统计量 | 数值 |\n| --- | ---: |\n{4}',
    '{0} ({1}), {2}, {3} draws per half second, seed {5}\n\n| Statistic | Value |\n| --- | ---: |\n{4}',
    menuName(page),
    label,
    status,
    demo.speed,
    rows.join('\n'),
    demo.seed,
  )
}

export function executeUtility(
  fn:
    | typeof Funcs.CONVERT_STATISTIC
    | typeof Funcs.SHOW_DISTRIBUTION
    | typeof Funcs.DISTRIBUTION_PROBABILITY
    | typeof Funcs.SAMPLING_SIMULATION
    | typeof Funcs.HYPOTHESIS,
  raw: unknown,
): string {
  switch (fn) {
    case Funcs.CONVERT_STATISTIC:
      return convert(raw)
    case Funcs.SHOW_DISTRIBUTION:
      return demonstrate(raw)
    case Funcs.SAMPLING_SIMULATION:
      return showSimulation(samplingTool.schema.parse(raw))
    case Funcs.HYPOTHESIS:
      return showHypothesis(hypothesisTool.schema.parse(raw))
    case Funcs.DISTRIBUTION_PROBABILITY: {
      const explorer = exploreDistribution.schema.parse(raw)
      const { distribution, query } = explorer
      const result = distributionProbability(distribution, query)
      open(TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE)
      useUtility.setState({ explorer, target: undefined })
      return eventText(result, query.region)
    }
  }
}
