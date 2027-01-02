import { corr } from 'psychpen/descriptive'
import { p2t } from 'psychpen/distributions'
import {
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
} from 'psychpen/regression'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { modelDetails } from '../publication/linear'
import * as pub from '../publication/table'
import { formatCoefficient } from '../utils'
import type { MultiLinearOptions } from './analysisOptions'
import { sampleSize } from './analysisResult'
import { numericColumns } from './groups'
import { robustDiagnostics, parametersTable, residualChart } from './regressionReports'
import { reportLabel } from './reportLabel'

const selection = {
  'stepwise-fwd': {
    direction: 'forward',
    get label() {
      return tx('向前选择', 'Forward selection')
    },
  },
  'stepwise-bwd': {
    direction: 'backward',
    get label() {
      return tx('向后剔除', 'Backward elimination')
    },
  },
  'stepwise-both': {
    direction: 'both',
    get label() {
      return tx('双向选择', 'Bidirectional stepwise')
    },
  },
} as const

function sequenceTable(
  fit: LinearRegressionSequential,
  names: string[],
  sample: string,
): pub.ResultTable {
  return {
    id: 'comparison',
    title: tx('序列多元线性回归模型', 'Sequential multiple regression'),
    sample,
    n: fit.model.dfT + 1,
    headers: [
      tx('模型', 'Model'),
      tx('参数', 'Parameter'),
      tx('模型 df₁, df₂', 'Model df₁, df₂'),
      tx('模型 F', 'Model F'),
      tx('模型 p', 'Model p'),
      'R²',
      tx('调整 R²', 'Adjusted R²'),
      'ΔR²',
      tx('增量 F', 'F change'),
      tx('增量 p', 'p for change'),
    ],
    rows: fit.models.map((m, i) => [
      i + 1,
      { kind: 'coefficients', values: [...m.coefficients] },
      pub.compound([m.dfR, m.dfE], ['df1', 'df2'], m.dfR + ', ' + m.dfE),
      pub.value(m.F),
      pub.probability(m.p),
      pub.bounded(m.r2),
      pub.bounded(m.r2adj),
      pub.bounded(fit.r2Changes[i]),
      pub.value(fit.fChanges[i]),
      pub.probability(fit.pChanges[i]),
    ]),
    notes: [
      tx(
        'b0 为截距，b1 起按 {0} 的顺序进入。每步与上一步比较，第一步与仅含截距的模型比较。增量检验的自由度为 1 和本步残差自由度，未作多重校正。',
        'b0 is the intercept. Predictors enter in this order: {0}. Each step is compared with the previous model, starting with the intercept-only model. Change tests use 1 and the current residual degrees of freedom, without adjustment across steps.',
        names.join(tx('、', ', ')),
      ),
    ],
  }
}

function fitRegression(
  method: MultiLinearOptions['method'],
  predictors: number[][],
  outcome: number[],
) {
  if (method === 'sequence') return new LinearRegressionSequential(predictors, outcome)
  if (method === 'standard') {
    try {
      return new LinearRegressionStandard(predictors, outcome)
    } catch (cause) {
      throw new Error(
        tx(
          '标准多元线性回归无法拟合，请检查自变量共线性及有效样本量',
          'Check collinearity and the number of complete cases.',
        ),
        { cause },
      )
    }
  }
  return new LinearRegressionStepwise(predictors, outcome, selection[method].direction)
}

function fitReport(rows: DataRow[], { x, y, method }: MultiLinearOptions) {
  if (!x.length) throw new Error(tx('请选择自变量', 'Choose predictors'))
  if (x.includes(y) || new Set(x).size !== x.length)
    throw new Error(tx('自变量和因变量有重复', 'Choose distinct predictors and outcome.'))
  const [outcome, ...samples] = numericColumns(rows, [y, ...x])
  if (outcome.length < x.length + 2)
    throw new Error(
      tx(
        '残差自由度不足，至少需要 {0} 条完整记录',
        'At least {0} complete cases are needed for residual degrees of freedom.',
        x.length + 2,
      ),
    )
  if ([outcome, ...samples].some((sample) => sample.every((v) => v === sample[0]))) {
    throw new Error(
      tx(
        '变量缺少变异，无法进行多元线性回归',
        'Multiple regression requires variation in each variable.',
      ),
    )
  }
  const predictors = outcome.map((_, i) => samples.map((column) => column[i]))
  const fit = fitRegression(method, predictors, outcome)
  const sequence = fit instanceof LinearRegressionSequential
  const model = sequence ? fit.model : fit
  const title =
    method === 'standard'
      ? tx('标准多元线性回归', 'Standard multiple regression')
      : method === 'sequence'
        ? tx('序列多元线性回归', 'Sequential multiple regression')
        : tx(
            '逐步多元线性回归 ({0})',
            'Stepwise multiple regression ({0})',
            selection[method].label,
          )
  const iv = x.map(reportLabel)
  const dv = reportLabel(y)
  const selected =
    model instanceof LinearRegressionStepwise ? model.selectedVariables : iv.map((_, i) => i)
  const excluded = iv.filter((_, i) => !selected.includes(i))
  const names = selected.map((index, i) => `“${iv[index]}” (x${i + 1})`)
  const included = selected.length
    ? tx('以{0}预测“{1}”', 'Predicting “{1}” from {0}', names.join(tx('、', ', ')), dv)
    : tx(
        '没有自变量入选，“{0}”的最终模型仅含截距',
        'No predictors were selected. The final model for “{0}” includes only an intercept',
        dv,
      )
  const dropped = excluded.length
    ? tx(
        '逐步回归剔除了{0}。',
        'Stepwise selection excluded {0}.',
        excluded.map((name) => `“${name}”`).join(tx('、', ', ')),
      )
    : ''
  // Center predictors with large offsets to avoid cancellation when evaluating the equation.
  const centered = selected.some(
    (j) => Math.abs(fit.ivMeans[j]) * Math.sqrt(Number.EPSILON) > fit.ivStds[j],
  )
  const equation = [
    formatCoefficient(centered ? fit.calc(fit.ivMeans) : model.coefficients[0]),
    ...selected.map((j, i) => {
      const slope = model.coefficients[i + 1]
      const origin = centered ? fit.ivMeans[j] : 0
      const term = origin
        ? `(x${i + 1} ${origin < 0 ? '+' : '−'} ${formatCoefficient(Math.abs(origin))})`
        : `x${i + 1}`
      return `${slope < 0 ? '−' : '+'} ${formatCoefficient(Math.abs(slope))} × ${term}`
    }),
  ].join(' ')
  const warning =
    model.SSe === 0
      ? tx(
          '\n\n> 模型完全拟合，标准误和检验结果以“—”标示。',
          '\n\n> Perfect fit. Standard errors and tests are shown as “—”.',
        )
      : ''
  const hypothesis = selected.length
    ? `${selected.map((_, i) => `b${i + 1}`).join(' = ')} = 0`
    : '—'
  const sample = tx(
    '{0}。因变量为“{1}”。按所有候选变量的完整记录拟合。{2}',
    '{0}. Outcome: “{1}”. Complete cases across all candidate predictors. {2}',
    title,
    y,
    excluded.length
      ? tx(
          '未入选变量为{0}。',
          'Excluded predictors: {0}.',
          x.filter((_, i) => !selected.includes(i)).join(tx('、', ', ')),
        )
      : '',
  )
  const n = outcome.length
  const testNote = model.dfR
    ? tx(
        '模型检验的自由度为 {0} 和 {1}，系数检验使用残差自由度 {1}。',
        'The model F test uses {0} and {1} degrees of freedom. Coefficient t tests use {1} residual degrees of freedom.',
        model.dfR,
        model.dfE,
      )
    : tx(
        '仅含截距的模型无整体检验。截距检验的自由度为 {0}。',
        'The intercept-only model has no omnibus test. The intercept test uses {0} degrees of freedom.',
        model.dfE,
      )
  const selectionNote =
    model instanceof LinearRegressionStepwise
      ? tx(
          '逐步筛选阈值为 .05。检验和区间未考虑变量筛选的影响。',
          'The stepwise selection threshold is .05. Tests and intervals do not account for variable selection.',
        )
      : ''
  const parameters: pub.ResultTable = {
    id: 'model',
    title: tx('模型参数与检验', 'Model parameters and tests'),
    sample,
    n,
    headers: [
      tx('参数', 'Parameter'),
      'B',
      tx('标准误', 'SE'),
      'H₀',
      tx('F 或 t', 'F or t'),
      'p',
      'R²',
      tx('调整 R²', 'Adjusted R²'),
    ],
    rows: [
      [
        tx('模型', 'Model'),
        '—',
        '—',
        hypothesis,
        model.dfR ? pub.value(model.F) : '—',
        model.dfR ? pub.probability(model.p) : '—',
        pub.bounded(model.r2),
        pub.bounded(model.r2adj),
      ],
      ...model.coefficients.map((value, i) => [
        'b' + i + ' (' + (i === 0 ? tx('截距', 'Intercept') : x[selected[i - 1]]) + ')',
        pub.estimate(value),
        model.SSe === 0 ? '—' : pub.estimate(model.standardErrors[i]),
        'b' + i + ' = 0',
        pub.value(model.tValues[i]),
        pub.probability(model.pValues[i]),
        '—',
        '—',
      ]),
    ],
    notes: [
      testNote,
      ...(selectionNote ? [selectionNote] : []),
      ...(warning ? [warning.replace(/^\s*> /, '')] : []),
    ],
  }
  if (!model.dfR) {
    const half = p2t(0.05, model.dfE) * model.standardErrors[0]
    const intercept = model.coefficients[0]
    parameters.headers.push('95% CI')
    parameters.rows[0].push('—')
    parameters.rows[1].push(pub.bounds(intercept - half, intercept + half))
    parameters.confidence = 95
  }
  const details = modelDetails(model, sample)
  const summary: pub.ResultTable = {
    id: 'summary',
    title: tx('变量描述统计', 'Variable summaries'),
    sample,
    n,
    headers: [
      tx('变量', 'Variable'),
      tx('均值', 'Mean'),
      tx('标准差', 'Standard deviation'),
      tx('与Y相关系数', 'Correlation with Y'),
    ],
    rows: [
      ...x.map((name, i) => {
        const position = selected.indexOf(i)
        const label = position < 0 ? tx('已剔除', 'Excluded') : 'x' + (position + 1)
        return [
          name + ' (' + label + ')',
          pub.value(fit.ivMeans[i]),
          pub.value(fit.ivStds[i]),
          pub.bounded(corr(samples[i], outcome)),
        ]
      }),
      [y + ' (y)', pub.value(fit.dvMean), pub.value(fit.dvStd), 1],
    ],
  }
  const comparison = sequence ? sequenceTable(fit, x, sample) : undefined
  const tables = [...(comparison ? [comparison] : []), parameters, details, summary]
  const report =
    [
      '## ' + title,
      tx(
        '{0}{1}。{2}{3}',
        '{0}{1}. {2}{3}',
        sampleSize(outcome.length, rows.length),
        included,
        dropped,
        warning,
      ),
      ...(comparison
        ? [
            tx('### 序列比较', '### Model comparisons'),
            pub.tableMarkdown(comparison),
            ...(comparison.notes ?? []).map(reportLabel),
          ]
        : []),
      `y = ${equation}`,
      ...(centered
        ? [
            tx(
              '方程按自变量均值中心化，参数表展示原始截距。',
              'Predictors are mean-centered in the equation. The table gives the original intercept.',
            ),
          ]
        : []),
      '### ' + parameters.title,
      testNote,
      ...(selectionNote ? [selectionNote] : []),
      pub.tableMarkdown(parameters),
      '### ' + details.title,
      pub.tableMarkdown(details),
      '### ' + summary.title,
      pub.tableMarkdown(summary),
    ].join('\n\n') + '\n'
  return { report, tables, sample, model, selected, predictors, outcome }
}

export function multiLinearAnalysis(rows: DataRow[], options: MultiLinearOptions) {
  const { report, tables, sample, model, selected, predictors, outcome } = fitReport(rows, options)
  if (!selected.length) return { report, tables }
  const final =
    model instanceof LinearRegressionStandard
      ? model
      : new LinearRegressionStandard(
          predictors.map((row) => selected.map((i) => row[i])),
          outcome,
        )
  const names = selected.map((i) => options.x[i])
  const estimates = parametersTable(final, names, sample)
  const diagnostics = robustDiagnostics(final, names, sample)
  return {
    tables: [...tables, estimates, ...diagnostics.tables],
    report: tx(
      '{0}\n## 最终模型诊断\n\n{1}\n\n{2}',
      '{0}\n## Final model diagnostics\n\n{1}\n\n{2}',
      report,
      pub.tableMarkdown(estimates),
      diagnostics.report,
    ),
    chart: residualChart(final),
  }
}
