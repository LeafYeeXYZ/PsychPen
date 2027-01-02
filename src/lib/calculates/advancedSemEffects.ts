import { tx } from '../locale'
import * as pub from '../publication/table'
import { cells, correction, estimateHeaders, fitTable, type Analysis } from './advancedSemTables'
import { reportLabel } from './reportLabel'

export function mimicReport({ result }: Analysis<'mimic'>, total: number) {
  const { estimator, effects, anchors, dif, difference } = result
  const predictor = tx('预测变量', 'Predictor')
  const factorHeader = tx('因子', 'Factor')
  const columns = [...estimateHeaders(), tx('标准化 β', 'Standardized β'), 'SE (β)', '95% CI (β)']
  const { table, tables } = pub.createTables()
  const parts = [
    tx('## 多指标多原因模型 (MIMIC)', '## Multiple indicators and multiple causes (MIMIC)'),
  ]
  if (dif.length) {
    parts.push(
      tx('### 一致性差异项目功能 (DIF)', '### Uniform differential item functioning (DIF)'),
      tx(
        '在潜变量水平相同、其他预测变量不变时，直接效应表示预测变量每增加一个单位，题目反应的期望变化。',
        'Each direct effect is the expected change in item response per unit increase in the predictor, holding the latent traits and other predictors constant.',
      ),
      estimator === 'WLSMV'
        ? tx(
            '有序题的效应以潜在连续反应为单位，不能直接解释为类别概率的变化。',
            'For ordinal items, effects refer to underlying continuous responses. They do not measure changes in category probabilities.',
          )
        : '',
      table(
        tx('一致性差异项目功能', 'Uniform DIF'),
        [predictor, tx('题目', 'Item'), ...columns, 'Holm p'],
        dif.map((d) => [
          d.cause,
          d.item,
          ...cells(d),
          pub.estimate(d.standardized),
          pub.estimate(d.standardizedSE),
          pub.bounds(...d.standardizedCI),
          pub.probability(d.holm),
        ]),
      ),
      tx(
        'Holm 校正覆盖表中所有直接效应检验。',
        'Holm adjustment covers all direct effects in the table.',
      ),
    )
    if (difference && Number.isFinite(difference.p))
      parts.push(
        tx(
          '联合检验考察将上述直接效应同时固定为零是否使拟合变差。{0}',
          'The joint test assesses whether fixing all these direct effects to zero worsens fit.{0}',
          correction(estimator),
        ),
        table(
          tx('联合差异检验', 'Joint difference test'),
          ['Δχ²', 'Δdf', 'p'],
          [[pub.value(difference.chi), difference.df, pub.probability(difference.p)]],
        ),
      )
    else parts.push(tx('无法计算联合差异检验。', 'The joint difference test is unavailable.'))
  }
  parts.push(
    tx('### 预测变量与潜变量的关系', '### Predictors of latent factors'),
    table(
      tx('预测变量与潜变量的关系', 'Predictors of latent factors'),
      [predictor, factorHeader, ...columns],
      effects.map((v) => [
        v.cause,
        v.factor,
        ...cells(v),
        pub.estimate(v.standardized),
        pub.estimate(v.standardizedSE),
        pub.bounds(...v.standardizedCI),
      ]),
    ),
    tx(
      '锚题的直接效应固定为零。潜变量回归系数的解释取决于这一假设。所有 95% 区间均为逐项区间。',
      'Direct effects on anchor items are fixed to zero. Interpretation of the latent regressions depends on this assumption. All 95% intervals are pointwise.',
    ),
    table(
      tx('锚题', 'Anchor items'),
      [predictor, factorHeader, tx('锚题', 'Anchor items')],
      anchors.map(({ cause, factor, items }) => [cause, factor, items.join(tx('、', ', '))]),
    ),
    ...fitTable(table, result, total),
  )
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}

export function interactionReport({ options, result }: Analysis<'interaction'>, total: number) {
  const { predictor, moderator, mediator, outcome, stage } = options
  const { model, interaction, index, probes, products } = result
  const from = mediator && stage === 'second' ? mediator : predictor
  const to = reportLabel(mediator && stage !== 'second' ? mediator : outcome)
  const w = reportLabel(moderator)
  const { table, tables } = pub.createTables()
  const parts = [
    tx('## 潜变量交互', '## Latent interaction'),
    tx(
      '交互系数表示 {0} 每增加一个单位，{1} → {2} 的斜率改变多少。',
      'The interaction coefficient gives the change in the {1} → {2} slope per unit increase in {0}.',
      w,
      reportLabel(from),
      to,
    ),
    table(
      tx('路径系数', 'Path coefficients'),
      [tx('路径', 'Path'), ...estimateHeaders()],
      [
        interaction,
        ...model.parameters.filter((p) => p.op === '~' && p.label !== 'interaction'),
      ].map((p) => [p.rhs + ' → ' + p.lhs, ...cells(p)]),
    ),
    tx('### 简单斜率', '### Simple slopes'),
    tx(
      '{0} 以中心化后的标记指标为单位，0 对应均值。条件效应的标准误和逐项 95% 区间采用 Delta 法。',
      'Values of {0} use centered marker units, with zero at the mean. Conditional effects use delta-method standard errors and pointwise 95% intervals.',
      w,
    ),
    table(
      tx('简单斜率', 'Simple slopes'),
      [moderator, ...estimateHeaders()],
      probes.map((probe) => [pub.estimate(probe.value), ...cells(probe.slope)]),
    ),
  ]
  if (mediator && index) {
    parts.push(
      tx('### 条件间接效应', '### Conditional indirect effects'),
      [predictor, mediator, outcome].map(reportLabel).join(' → '),
      table(
        tx('条件间接效应', 'Conditional indirect effects'),
        [moderator, ...estimateHeaders()],
        probes.flatMap((probe) =>
          probe.indirect ? [[pub.estimate(probe.value), ...cells(probe.indirect)]] : [],
        ),
      ),
      tx(
        '有调节的中介指数表示 {0} 每增加一个单位，间接效应改变多少。',
        'The index of moderated mediation gives the change in the indirect effect per unit increase in {0}.',
        w,
      ),
      table(
        tx('有调节的中介指数', 'Index of moderated mediation'),
        [tx('调节变量', 'Moderator'), ...estimateHeaders()],
        [[moderator, ...cells(index)]],
      ),
    )
  }
  parts.push(
    ...fitTable(table, model, total),
    tx('### 配对乘积指标', '### Matched product indicators'),
    tx(
      '配对题目各自中心化后相乘，再将乘积中心化。标准误将这些乘积指标视作观测变量。',
      'Each pair of centered items is multiplied and the product is centered again. Standard errors treat the resulting products as observed variables.',
    ),
    table(
      tx('配对乘积指标', 'Matched product indicators'),
      [from, moderator, tx('乘积指标', 'Product indicator')],
      products.map(({ first, second, product }) => [first, second, product]),
    ),
  )
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}
