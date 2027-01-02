import type { SemComparison, SemFit, SemModel, SemTerm } from 'psychpen/sem'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import type { AdvancedSemSettings } from './advancedSem'
import { interactionReport, mimicReport } from './advancedSemEffects'
import { invarianceReport } from './advancedSemInvariance'
import { cells, correction, estimateHeaders, fitMetrics, sampleNote } from './advancedSemTables'
import type { AdvancedSemResult } from './advancedSemTask'
import { coefficient } from './analysisResult'
import { justIdentified, type ModelTable } from './latentReport'
import { measurementName, measurementReport } from './measurementReport'
import { reportLabel } from './reportLabel'
import { runAdvancedSem } from './runLatent'

type Fit = AdvancedSemResult['models'][number]
type Comparison = SemComparison['comparisons'][number]

function comparisonLabel({ reason, method }: Comparison) {
  switch (reason) {
    case 'different-structure':
      return tx('模型结构不同', 'Different structures')
    case 'equal-df':
      return tx('自由度相同', 'Same df')
    case 'not-nested':
      return tx('未确认嵌套', 'Nesting unconfirmed')
    case 'boundary':
      return tx('参数在边界上', 'Boundary constraint')
    case 'improper':
      return tx('不恰当解', 'Improper solution')
    case 'unidentified':
      return tx('识别异常', 'Check identification')
    case 'invalid-correction':
      return tx('校正无效', 'Invalid correction')
    case 'worse-fit':
      return tx('较少约束的模型拟合更差', 'Less restricted model fits worse')
    default:
      return method === 'ML'
        ? tx('似然比', 'Likelihood ratio')
        : tx('{0} 校正', 'Adjusted {0}', method)
  }
}

function differences(table: ModelTable, comparisons: Comparison[], estimator: SemFit['estimator']) {
  const ordinal = estimator === 'WLSMV'
  const method = comparisons.find((c) => c.method)?.method
  return [
    tx('### 模型比较', '### Model comparisons'),
    table(
      tx('模型比较', 'Model comparisons'),
      [
        tx('模型差值', 'Model difference'),
        tx('确认嵌套', 'Nesting confirmed'),
        tx('检验或省略原因', 'Test or reason omitted'),
        'Δχ²',
        'Δdf',
        'p',
        'ΔCFI',
        'ΔTLI',
        'ΔRMSEA',
        'ΔSRMR',
        ...(ordinal ? [] : ['ΔAIC', 'ΔBIC']),
      ],
      comparisons.map((c) => [
        c.second + ' − ' + c.first,
        c.nested ? tx('是', 'Yes') : tx('否', 'No'),
        comparisonLabel(c),
        pub.estimate(c.chi ?? NaN),
        c.df ?? '—',
        pub.probability(c.p ?? NaN),
        pub.estimate(c.deltaCfi),
        pub.estimate(c.deltaTli),
        pub.estimate(c.deltaRmsea),
        pub.estimate(c.deltaSrmr),
        ...(ordinal ? [] : [pub.value(c.deltaAic ?? NaN), pub.value(c.deltaBic ?? NaN)]),
      ]),
    ),
    tx(
      'ΔCFI 为负或 ΔRMSEA 为正，表示该项拟合变差。',
      'A negative ΔCFI or positive ΔRMSEA indicates worse fit on that index.',
    ) +
      (ordinal
        ? ''
        : tx(
            'AIC 或 BIC 越低，该准则越支持该模型。',
            ' Lower AIC or BIC favors a model under that criterion.',
          )),
    method
      ? tx(
          '嵌套模型的差异检验考察增加约束是否使拟合变差。{0}',
          'For nested models, the difference test assesses whether added constraints worsen fit.{0}',
          correction(method),
        )
      : '',
  ]
}

function term({ lhs, op, rhs = '' }: Pick<SemTerm, 'lhs' | 'op' | 'rhs'>) {
  switch (op) {
    case '=~':
      return tx('载荷 {0} → {1}', 'Loading {0} → {1}', lhs, rhs)
    case '~':
      return tx('回归 {0} → {1}', 'Regression {0} → {1}', rhs, lhs)
    case '~~':
      return lhs === rhs ? tx('方差 {0}', 'Variance {0}', lhs) : lhs + ' ↔ ' + rhs
    case '~1':
      return tx('均值或截距 {0}', 'Mean or intercept {0}', lhs)
    case '|':
      return tx('阈值 {0} · {1}', 'Threshold {0} · {1}', lhs, rhs)
  }
}

function estimates(table: ModelTable, model: Fit, spec?: SemModel) {
  const headers = estimateHeaders()
  const parts = [
    tx('#### 参数估计', '#### Parameter estimates'),
    spec
      ? tx(
          '标签相同的参数取值相等。↔ 表示协方差，内生变量的方差和协方差均指残差。',
          'Parameters sharing a label have equal values. ↔ denotes covariance. For endogenous variables, variances and covariances refer to residuals.',
        )
      : tx(
          '指标和结果变量的方差指残差方差。',
          'Variances of indicators and outcomes refer to residuals.',
        ),
    table(
      tx('参数估计', 'Parameter estimates'),
      [tx('参数', 'Parameter'), ...(spec ? [tx('标签', 'Label')] : []), ...headers],
      model.parameters.map((v) => [
        term(v),
        ...(spec ? [v.label || '—'] : []),
        ...(v.fixed ? [pub.estimate(v.estimate), tx('固定', 'Fixed'), '—', '—', '—'] : cells(v)),
      ]),
    ),
  ]
  if (model.constraints?.length)
    parts.push(
      tx('#### 拟合时的参数约束', '#### Constraints imposed during fitting'),
      tx(
        '模型在估计时强制满足下列等式。派生参数在拟合后计算，不改变模型拟合。',
        'The fitted estimates satisfy these equalities. Defined parameters are calculated afterward and do not affect fit.',
      ),
      table(
        tx('拟合时的参数约束', 'Constraints imposed during fitting'),
        [tx('约束', 'Constraint'), tx('估计值', 'Estimate')],
        model.constraints.map(({ label, expression, estimate }) => [
          label + ' = ' + expression,
          pub.estimate(estimate),
        ]),
      ),
    )
  if (model.defined?.length)
    parts.push(
      tx('#### 派生参数', '#### Defined parameters'),
      tx(
        '标准误和置信区间采用 Delta 法。',
        'Standard errors and confidence intervals use the delta method.',
      ),
      table(
        tx('派生参数', 'Defined parameters'),
        [tx('参数', 'Parameter'), ...headers],
        model.defined.map((v) => {
          const formula = spec?.defined?.[v.name]
          return [formula ? v.name + ' = ' + formula : v.name, ...cells(v)]
        }),
      ),
    )
  if (model.wald && spec?.wald) {
    const { chi, df, p } = model.wald
    parts.push(
      tx('#### Wald 联合检验', '#### Joint Wald test'),
      table(
        tx('Wald 联合检验', 'Joint Wald test'),
        [tx('原假设', 'Null hypothesis'), 'χ²', 'df', 'p'],
        [
          [
            spec.wald.map((v) => v + ' = 0').join(tx('，', ', ')),
            pub.value(chi),
            df,
            pub.probability(p),
          ],
        ],
      ),
    )
  }
  return parts
}

function diagnostics(table: ModelTable, model: Fit) {
  const { scores, modifications, implied, residuals, standardizedResiduals, omitted } =
    model.diagnostics
  const parts: string[] = []
  if (omitted === 'size')
    parts.push(
      tx(
        '模型过大，已省略修正指数与相等约束 Score 检验。',
        'This model is too large for modification indices and equality score tests.',
      ),
    )
  if (scores?.length)
    parts.push(
      tx('#### 相等约束的 Score 检验', '#### Score tests for equality constraints'),
      tx(
        '每行仅释放一项，保留其余约束。若仅两项共用标签，释放任一项的检验等价，只列参数表中的第二项。',
        'Each row frees one parameter while retaining all other constraints. When only two parameters share a label, either release gives the same test, so only the second parameter is listed.',
      ),
      table(
        tx('相等约束的 Score 检验', 'Score tests for equality constraints'),
        [tx('释放参数', 'Released parameter'), tx('标签', 'Label'), 'χ²', 'df', 'p'],
        scores.map((s) => [term(s), s.label, pub.value(s.chi), s.df, pub.probability(s.p)]),
      ),
    )
  if (modifications?.length)
    parts.push(
      tx('#### 修正指数', '#### Modification indices'),
      tx(
        'MI 近似表示单独释放一个固定参数后 χ² 的降幅（<i>df</i> = 1），EPC 表示参数的预期变化。残差协方差的 EPC 按残差标准差标准化。',
        'MI approximates the drop in χ² when one fixed parameter is freed (<i>df</i> = 1). EPC estimates the change in that parameter. Standardized EPCs for residual covariances use residual standard deviations.',
      ),
      table(
        tx('修正指数', 'Modification indices'),
        [tx('固定参数', 'Fixed parameter'), 'MI', 'p', 'EPC', tx('标准化 EPC', 'Standardized EPC')],
        modifications.map((m) => [
          term(m),
          pub.value(m.mi),
          pub.probability(m.p),
          pub.estimate(m.epc),
          pub.estimate(m.standardizedEpc),
        ]),
      ),
    )
  const names = model.variables
  const matrix = (title: string, values: number[][]) =>
    table(
      title,
      [tx('变量', 'Variable'), ...names],
      values.map((row, i) => [names[i], ...row.map((v) => pub.estimate(v))]),
    )
  parts.push(
    tx('#### 模型隐含协方差矩阵', '#### Model-implied covariance matrix'),
    matrix(tx('模型隐含协方差矩阵', 'Model-implied covariance matrix'), implied),
    tx('#### 残差矩阵', '#### Residual matrix'),
    tx(
      '残差为样本协方差减去模型隐含协方差。正值表示模型低估了该项。',
      'Residuals equal sample covariances minus model-implied covariances. Positive values indicate underestimation.',
    ),
    matrix(tx('残差矩阵', 'Residual matrix'), residuals),
    tx('#### 标准化残差矩阵', '#### Standardized residual matrix'),
    tx(
      '每个残差除以两个变量的样本标准差之积。',
      'Each residual is divided by the product of the two sample standard deviations.',
    ),
    matrix(tx('标准化残差矩阵', 'Standardized residual matrix'), standardizedResiduals),
  )
  return parts
}

export async function advancedSemReport(
  rows: DataRow[],
  options: AdvancedSemSettings,
  signal: AbortSignal,
) {
  const { models, comparisons, specs, measurement, rotation, extension } = await runAdvancedSem(
    rows,
    options,
    signal,
  )
  if (extension) {
    switch (extension.kind) {
      case 'interaction':
        return interactionReport(extension, rows.length)
      case 'mimic':
        return mimicReport(extension, rows.length)
      case 'longitudinal':
      case 'secondOrderInvariance':
        return invarianceReport(extension, rows.length)
    }
  }
  const { table, tables } = pub.createTables()
  const { estimator, n } = models[0]
  const ordinal = estimator === 'WLSMV'
  const metrics = fitMetrics(estimator)
  const modelName = (name: string) =>
    measurement && name === measurement.kind ? measurementName(measurement.kind) : name
  const parts = [
    tx('## 自定义模型与诊断 (SEM)', '## Custom models and diagnostics (SEM)'),
    tx('### 模型拟合', '### Model fit'),
    table(
      tx('模型拟合', 'Model fit'),
      [tx('模型', 'Model'), tx('状态', 'Status'), ...metrics.headers],
      models.map(({ name, fit, diagnostics: d, converged }) => [
        modelName(name),
        !converged
          ? tx('未收敛', 'Not converged')
          : !d.identified
            ? tx('识别异常', 'Check identification')
            : !d.proper
              ? tx('不恰当解', 'Improper solution')
              : fit.df === 0
                ? tx('恰好识别', 'Just identified')
                : tx('收敛', 'Converged'),
        ...metrics.values(fit),
      ]),
    ),
    models.some(({ fit }) => fit.df === 0) ? justIdentified() : '',
    options.moments?.trim()
      ? tx(
          '采用 {0} 拟合样本协方差矩阵，<i>N</i> = {1}。',
          '{0} fit to the sample covariance matrix, <i>N</i> = {1}.',
          estimator,
          n,
        )
      : sampleNote(estimator, n, rows.length),
    estimator === 'ML'
      ? ''
      : rotation
        ? tx('报告校正 χ² 和缩放拟合指标。', 'The report shows adjusted χ² and scaled fit indices.')
        : tx(
            '报告校正 χ² 和缩放拟合指标。修正指数与相等约束 Score 检验仅适用于 ML。',
            'The report shows adjusted χ² and scaled fit indices. Modification indices and equality score tests are available only for ML.',
          ),
    ordinal
      ? tx(
          '矩阵描述各有序指标的潜在连续反应，其总方差固定为 1。',
          'Matrices refer to the continuous responses underlying ordinal indicators, each with total variance fixed to 1.',
        )
      : tx(
          '残差计算使用分母为 <i>N</i> 的样本协方差。',
          'Sample covariances for residuals use <i>N</i> as the divisor.',
        ),
    tx(
      '各检验的 <i>p</i> 值未作多重比较校正，95% 置信区间为逐项区间。',
      'The <i>p</i> values are unadjusted for multiple testing. The 95% confidence intervals are pointwise.',
    ),
    ...(comparisons.length ? differences(table, comparisons, estimator) : []),
  ]
  for (const [i, model] of models.entries()) {
    const { heywood, identified, proper } = model.diagnostics
    const name = modelName(model.name)
    const modelTable: ModelTable = (title, headers, data) =>
      table(models.length > 1 ? name + ' · ' + title : title, headers, data)
    parts.push(
      '### ' + reportLabel(name),
      model.maxGradient === undefined
        ? ''
        : tx(
            '{0}，{1}，最大绝对梯度为 {2}。',
            '{0}, {1}, maximum absolute gradient {2}.',
            model.converged ? tx('已收敛', 'Converged') : tx('未收敛', 'Not converged'),
            identified
              ? tx('局部可识别', 'locally identified')
              : tx('局部识别异常', 'local identification in doubt'),
            coefficient(model.maxGradient),
          ),
      !model.converged || !identified
        ? tx(
            '> 模型未收敛或局部识别异常，参数估计与区间不可靠。',
            '> Estimates and intervals are unreliable when convergence or local identification fails.',
          )
        : '',
      heywood.length
        ? tx(
            '> Heywood 情况。{0} 的方差或残差方差非正，请检查模型设定。',
            '> Heywood case. Check the specification for nonpositive variances or residual variances of {0}.',
            heywood.map(reportLabel).join(tx('、', ', ')),
          )
        : !proper
          ? tx(
              '> 模型出现不恰当解，请检查残差协方差与因子相关。',
              '> Improper solution. Check residual covariances and factor correlations.',
            )
          : '',
      model.constraints?.length
        ? tx(
            '最大绝对梯度仅针对独立自由参数。施加表达式约束时，不报告修正指数或相等约束 Score 检验。',
            'The maximum absolute gradient refers to independent free parameters. Modification indices and equality score tests are unavailable with expression constraints.',
          )
        : '',
      ...(measurement ? measurementReport(modelTable, measurement.kind, measurement.validity) : []),
      measurement?.validity &&
        specs[i].terms?.some(
          (t) => t.op === '~~' && t.lhs !== t.rhs && model.variables.includes(t.lhs),
        )
        ? tx(
            '相关残差计入组合得分的总方差。此时不报告基于独立残差的 H。',
            'Correlated residuals contribute to composite score variance. H is omitted because it assumes independent residuals.',
          )
        : '',
      rotation
        ? tx(
            '探索因子正交，方差为 1。载荷和回归系数按 {0} 旋转后的原始单位报告。Delta 法标准误反映所选局部旋转解的不确定性。',
            'Exploratory factors are orthogonal with unit variances. Loadings and slopes use original units after {0} rotation. Delta-method standard errors apply locally at the selected rotation optimum.',
            rotation === 'varimax' ? 'Varimax' : 'Bi-quartimin',
          )
        : '',
      rotation && model.parameters.some((p) => p.op === '~')
        ? tx(
            '回归与测量部分联合估计，结果变量不参与旋转。',
            'The regression and measurement block were estimated jointly. The outcome is excluded from the rotation criterion.',
          )
        : '',
      ...estimates(modelTable, model, specs[i]),
      ...diagnostics(modelTable, model),
    )
  }
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}
