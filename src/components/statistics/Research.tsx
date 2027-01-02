import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import {
  partialAnalysis,
  correlationComparison,
  shapiroReport,
  mcnemarReport,
} from '../../lib/calculates/associations'
import { ancovaReport, manovaReport } from '../../lib/calculates/generalLinear'
import { predictionLevels } from '../../lib/calculates/groups'
import { logisticKinds, logisticReport } from '../../lib/calculates/logistic'
import { itemReport, kappaReport, iccReport } from '../../lib/calculates/measurement'
import { welchAnalysis } from '../../lib/calculates/robustAnova'
import { rocReport } from '../../lib/calculates/roc'
import { Field, useWatch } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { CorrelationFields } from '../widgets/TestInputs'
import { AnalysisForm, Choice, Correction, VariableField } from './AnalysisForm'

export function WelchAnova() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={welchAnalysis}
      note={tr(
        '允许组间方差不同，自动报告 Games–Howell 事后比较',
        'Uses unequal variances and Games–Howell comparisons',
      )}
    >
      <VariableField name="value" label={tr('因变量', 'Outcome')} />
      <VariableField name="group" kind="group" label={tr('分组变量', 'Grouping variable')} />
    </AnalysisForm>
  )
}
export function Ancova() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={ancovaReport}
      defaults={{ correction: 'holm' }}
      note={tr(
        '各组须有独立观测。选择一个协变量时，同时估计共同取值范围内三个位置的组间差异',
        'Use independent observations. With one covariate, groups are compared at three points in their shared range',
      )}
    >
      <VariableField name="value" label={tr('因变量（如后测）', 'Outcome (e.g. posttest)')} />
      <VariableField name="group" kind="group" label={tr('组别', 'Group')} />
      <VariableField
        name="controls"
        label={tr('协变量（如前测）', 'Covariates (e.g. pretest)')}
        multiple
      />
      <Correction />
    </AnalysisForm>
  )
}
export function Manova() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={manovaReport}
      note={tr(
        '至少两个因变量。加入协变量后进行 MANCOVA',
        'Select at least two outcomes. Adding covariates fits a MANCOVA',
      )}
    >
      <VariableField name="variables" label={tr('因变量', 'Outcome')} multiple />
      <VariableField name="group" kind="group" label={tr('组别', 'Group')} />
      <VariableField name="controls" label={tr('协变量', 'Covariates')} multiple optional />
    </AnalysisForm>
  )
}
export function Shapiro() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={shapiroReport}
      note={tr(
        '各列单独排除缺失值。按组分析时请选择一个数值列。每组须有 3 至 5000 个有效值',
        'Each variable excludes missing values separately. For grouped data, choose one numeric column with 3–5,000 valid values per group',
      )}
    >
      <VariableField name="variables" label={tr('数值变量', 'Numeric variables')} multiple />
      <VariableField
        name="group"
        kind="group"
        label={tr('分组变量', 'Grouping variable')}
        optional
      />
    </AnalysisForm>
  )
}
export function PartialCorrelation() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={partialAnalysis}
      defaults={{ correction: 'holm', missing: 'listwise' }}
      note={tr(
        '同一组控制变量用于所有相关系数。分类协变量请先建立虚拟变量',
        'All correlations use the same controls. Dummy-code categorical covariates first',
      )}
    >
      <VariableField
        name="variables"
        label={tr('相关变量（至少两列）', 'Variables to correlate (at least two)')}
        multiple
      />
      <VariableField name="controls" label={tr('控制变量', 'Controls')} multiple />
      <CorrelationFields />
    </AnalysisForm>
  )
}
function ComparisonFields() {
  const tr = useText()
  const design = useWatch<string>('design') ?? 'independent'
  return (
    <>
      <VariableField
        name="x"
        label={
          design === 'shared' ? tr('共享变量 X', 'Shared variable X') : tr('变量 X', 'Variable X')
        }
      />
      <VariableField name="y" label={tr('变量 Y', 'Variable Y')} />
      {design === 'independent' ? (
        <VariableField name="group" kind="group" label={tr('分组变量', 'Grouping variable')} />
      ) : (
        <>
          <VariableField name="z" label={tr('变量 Z', 'Variable Z')} />
          {design === 'distinct' && <VariableField name="w" label={tr('变量 W', 'Variable W')} />}
        </>
      )}
      <p className="field-note">
        {design === 'independent'
          ? tr(
              '用 Fisher z 比较两组的 Pearson 相关。每组至少四对观测',
              'Fisher’s z compares Pearson correlations across groups. Each group needs at least four pairs',
            )
          : design === 'shared'
            ? tr(
                'Williams t 检验比较 r(X, Y) 与 r(X, Z)，至少需要四条完整记录',
                'Williams’ t compares r(X, Y) and r(X, Z) using at least four complete cases',
              )
            : tr(
                'Dunn–Clark z 检验比较 r(X, Y) 与 r(Z, W)，适用于大样本',
                'Dunn–Clark z compares r(X, Y) and r(Z, W) in large samples',
              )}
      </p>
    </>
  )
}

export function CorrelationDifference() {
  const tr = useText()
  return (
    <AnalysisForm calculate={correlationComparison} defaults={{ design: 'independent' }}>
      <Choice
        name="design"
        label={tr('比较方式', 'Comparison')}
        options={{
          independent: tr('两独立组', 'Independent groups'),
          shared: tr('同一样本 · 共享一个变量', 'Same sample · One shared variable'),
          distinct: tr('同一样本 · 无共享变量', 'Same sample · No shared variables'),
        }}
      />
      <ComparisonFields />
    </AnalysisForm>
  )
}
export function McNemar() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={mcnemarReport}
      note={tr(
        '同一对象的两次二分类记录，每行一人，两列使用同一套编码',
        'Two binary measurements per person. Use the same coding for both columns',
      )}
    >
      <VariableField
        name="variables"
        label={tr('两次配对测量', 'Paired measurements')}
        kind="group"
        multiple
        limit={2}
      />
    </AnalysisForm>
  )
}
export function Kappa() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={kappaReport}
      defaults={{ weight: 'none' }}
      note={tr(
        '两列类别编码须一致。加权方式适用于按等级编码的数值',
        'Use the same category codes in both columns. Weighting requires ordered numeric codes.',
      )}
    >
      <VariableField
        name="variables"
        label={tr('两位评分者的分类结果', 'Classifications by two raters')}
        kind="group"
        multiple
        limit={2}
      />
      <Choice
        name="weight"
        label={tr('权重', 'Weight')}
        options={{
          none: tr('未加权 · 名义类别', 'Unweighted · Nominal'),
          linear: tr('线性 · 有序类别', 'Linear · Ordinal'),
          quadratic: tr('二次 · 有序类别', 'Quadratic · Ordinal'),
        }}
      />
    </AnalysisForm>
  )
}
export function ICC() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={iccReport}
      note={tr(
        '每行一名评分对象，按列选择评分。报告单人和平均评分的六种 ICC 及区间',
        'Select one column per rater and one row per subject. The report gives six single- and average-measure ICCs with confidence intervals.',
      )}
    >
      <VariableField
        name="variables"
        label={tr('各评分者或测量时点', 'Raters or time points')}
        multiple
      />
    </AnalysisForm>
  )
}
function ReverseItems() {
  const tr = useText()

  const variables = useWatch<string[]>('variables') ?? []
  return (
    <Field name="reverse" label={tr('反向题', 'Reverse-keyed items')}>
      <Select
        mode="multiple"
        allowClear
        placeholder={tr('仅选择尚未反向计分的题目', 'Items still to reverse')}
        options={variables.map((v) => ({ label: v, value: v }))}
      />
    </Field>
  )
}
export function Items() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={itemReport}
      defaults={{ lower: 1, upper: 5 }}
      note={tr(
        '一次选择一个分量表。客观题先按 0 / 1 计分并更改上下限。反向计分仅用于本次报告',
        'Select one subscale. For binary items, score 0 or 1 and adjust the bounds. Reverse scoring applies to this analysis only.',
      )}
    >
      <VariableField name="variables" label={tr('分量表题目', 'Subscale items')} multiple />
      <ReverseItems />
      <div className="grid grid-cols-2 gap-2">
        <Field name="lower" label={tr('最低分', 'Minimum score')} rules={[{ required: true }]}>
          <NumberInput className="w-full!" />
        </Field>
        <Field name="upper" label={tr('最高分', 'Maximum score')} rules={[{ required: true }]}>
          <NumberInput className="w-full!" />
        </Field>
      </div>
    </AnalysisForm>
  )
}
function Level({ field }: { field: 'y' | 'factor' }) {
  const tr = useText()

  const event = field === 'y'
  const name = event ? 'event' : 'reference'
  const selected = useWatch<string>(name)
  const column = useWatch<string>(field)
  const other = useWatch<string>(event ? 'factor' : 'y')
  const x = useWatch<string[]>('x')
  const score = useWatch<string>('score')
  const rows = useData((s) => s.dataRows)
  if (!column) return null
  const levels = predictionLevels(rows, column, score ? [score] : (x ?? []), other, event ? 2 : 30)
  const options = levels.map((value) => ({ label: value, value, disabled: false }))
  if (selected !== undefined && levels.length && !levels.includes(selected)) {
    options.unshift({
      label: tr('{0}（无有效记录）', '{0} (no complete cases)', selected),
      value: selected,
      disabled: true,
    })
  }
  return (
    <Field
      name={name}
      label={event ? tr('目标事件', 'Target event') : tr('分类预测变量的参照组', 'Reference group')}
      clearOnUnmount
    >
      <Select
        allowClear
        placeholder={tr('默认：{0}', 'Default: {0}', levels[event ? 1 : 0])}
        emptyText={
          event
            ? tr('需要两个有效水平', 'Two valid levels required')
            : tr('需要 2 至 30 个有效水平', '2–30 valid levels required')
        }
        options={options}
      />
    </Field>
  )
}
function EventLevel() {
  const kind = useWatch<string>('kind')
  return kind === 'binary' ? <Level field="y" /> : null
}
export function Logistic() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={logisticReport}
      defaults={{ kind: 'binary' }}
      note={tr(
        '至少选择一项预测变量。有序模型按数值升序，多项模型以排序后的首个水平为参照',
        'Select at least one predictor. Ordinal models use ascending numeric order. Multinomial models use the first level after sorting as the reference.',
      )}
    >
      <Choice name="kind" label={tr('模型', 'Model')} options={logisticKinds(tr)} />
      <VariableField name="y" label={tr('分类结果', 'Categorical outcome')} kind="group" />
      <EventLevel />
      <VariableField name="x" label={tr('数值预测变量', 'Numeric predictors')} multiple optional />
      <VariableField
        name="factor"
        label={tr('分类预测变量', 'Categorical predictors')}
        kind="group"
        optional
      />
      <Level field="factor" />
    </AnalysisForm>
  )
}
export function ROC() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={rocReport}
      defaults={{ direction: 'high' }}
      note={tr(
        '选定目标事件及判定方向。自动报告最大 Youden 指数对应的阈值',
        'Choose the target event and direction. The report includes the cutoff that maximizes Youden’s index.',
      )}
    >
      <VariableField
        name="y"
        label={tr('实际类别（二分类）', 'Observed class (binary)')}
        kind="group"
      />
      <Level field="y" />
      <VariableField name="score" label={tr('预测分数', 'Prediction score')} />
      <Choice
        name="direction"
        label={tr('判为阳性的方向', 'Positive when')}
        options={{
          high: tr('分数 ≥ 阈值', 'Score ≥ cutoff'),
          low: tr('分数 ≤ 阈值', 'Score ≤ cutoff'),
        }}
      />
      <Field name="cutoff" label={tr('另行比较的阈值', 'Additional cutoff to compare')}>
        <NumberInput placeholder={tr('可选', 'Optional')} className="w-full!" />
      </Field>
    </AnalysisForm>
  )
}
