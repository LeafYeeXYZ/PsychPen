import { useEffect } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { longitudinalReport, multilevelReport } from '../../lib/calculates/mixed'
import { profileReport } from '../../lib/calculates/runProfiles'
import { dateSeed } from '../../lib/utils'
import { Field, useFormStore, useWatch } from '../controls/Form'
import { RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function Method() {
  const tr = useText()

  return (
    <Choice
      label={tr('估计方法', 'Estimator')}
      name="method"
      options={{
        REML: tr('限制极大似然（REML）', 'Restricted maximum likelihood (REML)'),
        ML: tr('极大似然（ML）', 'Maximum likelihood (ML)'),
      }}
    />
  )
}
function Subset({
  name,
  label,
  values,
  hint,
}: {
  name: string
  label: string
  values: string[]
  hint: string
}) {
  const form = useFormStore()
  const selected = useWatch<string | undefined>(name, form)
  const stale = selected != null && !values.includes(selected)
  useEffect(() => {
    if (stale) form.setFieldValue(name, undefined)
  }, [form, name, stale])
  return (
    <Field name={name} label={label} clearOnUnmount>
      <Select
        allowClear
        placeholder={hint}
        options={values.map((value) => ({ label: value, value }))}
      />
    </Field>
  )
}
function GroupOptions({ long = false }: { long?: boolean }) {
  const tr = useText()

  const group = useWatch<string>('group')
  const rows = useData((s) => s.dataRows)
  if (!group) return null
  const levels = new Set<string>()
  let numeric = true
  for (const row of rows) {
    const value = row[group]
    if (value === undefined) continue
    if (typeof value !== 'number') numeric = false
    levels.add(String(value))
    if (levels.size > 10) break
  }
  const labels = sortGroupLabels(levels, numeric)
  if (labels.length > 10)
    return (
      <p className="field-note">
        {tr(
          '组别最多支持 10 个水平。请将个人或班级编号填在 ID 栏',
          'Up to 10 groups. Put participant or class identifiers in the ID field',
        )}
      </p>
    )
  return (
    <>
      <Subset
        key={group}
        name="reference"
        label={tr('参照组', 'Reference group')}
        values={labels}
        hint={tr('默认使用首个有效水平', 'First valid level by default')}
      />
      {long && (
        <Field
          label={tr('时间与组别交互', 'Time × group interaction')}
          name="interaction"
          clearOnUnmount
        >
          <RadioGroup
            options={[
              { value: true, label: tr('分组估计变化', 'Separate trends by group') },
              { value: false, label: tr('各组共用变化', 'Common trend across groups') },
            ]}
          />
        </Field>
      )}
    </>
  )
}
function RandomEffects() {
  const tr = useText()

  const within = useWatch<string[]>('within') ?? []
  const between = useWatch<string[]>('between') ?? []
  const group = useWatch<string>('group')
  const second = group ? [...between, group] : between
  if (!within.length && !between.length) return null
  return (
    <>
      <Choice
        label={tr('数值预测变量的处理', 'Numeric predictors')}
        name="center"
        options={{
          decompose: tr('分解组内偏差与组均值', 'Separate within-group deviations and group means'),
          grand: tr('按总均值中心化', 'Grand-mean center'),
          raw: tr('保留原始值', 'Keep raw values'),
        }}
      />
      {between.length > 0 && (
        <p className="field-note">
          {tr(
            '除保留原始值外，二层数值变量按有效记录的总均值中心化。组内分解只用于一层变量',
            'Centering uses the grand mean for level 2. Only level-1 predictors can be decomposed',
          )}
        </p>
      )}
      {within.length > 0 && (
        <Subset
          name="slope"
          label={tr('随机斜率', 'Random slope')}
          values={within}
          hint={tr('留空只估计随机截距', 'Leave blank for a random intercept only')}
        />
      )}
      {within.length > 0 && second.length > 0 && (
        <fieldset className="model-section">
          <legend>{tr('跨层交互（可选）', 'Cross-level interaction (optional)')}</legend>
          <Subset
            name="interaction"
            label={tr('一层变量', 'Level-1 variable')}
            values={within}
            hint={tr('选择一层预测变量', 'Choose a level-1 predictor')}
          />
          <Subset
            name="moderator"
            label={tr('二层变量', 'Level-2 variable')}
            values={second}
            hint={tr('选择二层调节变量', 'Choose a level-2 moderator')}
          />
        </fieldset>
      )}
    </>
  )
}
export function Multilevel() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={multilevelReport}
      defaults={{ method: 'REML', center: 'decompose' }}
      note={tr(
        '仅选 ID 与因变量即可估计零模型和 ICC。二层变量在同一 ID 内须保持不变。',
        'For the null model and ICC, select only the ID and outcome. Level-2 values must be constant within each ID.',
      )}
    >
      <VariableField
        name="cluster"
        label={tr('二层 ID', 'Level-2 ID')}
        placeholder={tr('如班级编号或学校编号', 'Class or school ID')}
        kind="group"
      />
      <VariableField name="y" label={tr('连续因变量', 'Continuous outcome')} />
      <VariableField
        name="within"
        label={tr('一层数值预测变量', 'Level-1 numeric predictors')}
        multiple
        optional
        placeholder={tr('如学生的学习投入', 'Student engagement')}
      />
      <VariableField
        name="between"
        label={tr('二层数值预测变量', 'Level-2 numeric predictors')}
        multiple
        optional
        placeholder={tr('如班级人数', 'Class size')}
      />
      <VariableField
        name="group"
        label={tr('二层分类变量', 'Level-2 categorical variable')}
        kind="group"
        optional
        placeholder={tr('如班级干预条件', 'Classroom intervention')}
      />
      <GroupOptions />
      <RandomEffects />
      <Method />
    </AnalysisForm>
  )
}
export function Longitudinal() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={longitudinalReport}
      defaults={{
        method: 'REML',
        random: 'intercept',
        residual: 'independent',
        timeMode: 'linear',
        interaction: true,
      }}
      note={tr(
        '使用长表，每行记录一次测量。缺少某个时点仍可保留其他有效观测。AR(1) 需要被试内不重复的整数时间。',
        'Use one row per observation. AR(1) requires distinct integer times within each participant.',
      )}
    >
      <VariableField name="subject" label={tr('被试 ID', 'Subject ID')} kind="group" />
      <VariableField name="y" label={tr('连续因变量', 'Continuous outcome')} />
      <VariableField
        name="time"
        label={tr('测量时间', 'Time')}
        placeholder={tr('选择数值时间列，如周次', 'Numeric time, e.g. week number')}
      />
      <Choice
        name="timeMode"
        label={tr('时间效应', 'Time effect')}
        options={{
          linear: tr('线性变化', 'Linear trend'),
          factor: tr('各时点分别估计', 'Estimate each occasion separately'),
        }}
      />
      <VariableField
        name="group"
        label={tr('被试间组别', 'Between-subjects group')}
        kind="group"
        optional
      />
      <GroupOptions long />
      <VariableField
        name="controls"
        label={tr('数值协变量', 'Numeric covariates')}
        multiple
        optional
      />
      <Choice
        name="random"
        label={tr('随机效应', 'Random effects')}
        options={{
          intercept: tr('随机截距', 'Random intercept'),
          slope: tr('随机截距与时间随机斜率', 'Random intercept and time slope'),
        }}
      />
      <Choice
        name="residual"
        label={tr('组内残差', 'Within-subject residuals')}
        options={{
          independent: tr('相互独立', 'Independent'),
          ar1: tr('一阶自回归 AR(1)', 'First-order autoregressive AR(1)'),
        }}
      />
      <Method />
    </AnalysisForm>
  )
}
function DisplayClasses() {
  const tr = useText()

  const form = useFormStore()
  const limit = useWatch<number>('maxClasses', form)
  const selected = useWatch<number>('selected', form)
  useEffect(() => {
    if (limit != null && selected != null && selected > limit)
      form.setFieldValue('selected', undefined)
  }, [form, limit, selected])
  const max = limit ?? 4
  return (
    <Field name="selected" label={tr('展示的类别数', 'Classes to display')}>
      <Select
        allowClear
        placeholder={tr('按最小 BIC 自动选择', 'Choose the lowest BIC')}
        options={Array.from({ length: Math.min(8, Math.max(0, max)) }, (_, i) => ({
          value: i + 1,
          label: tr('{0} 类', 'Classes: {0}', i + 1),
        }))}
      />
    </Field>
  )
}
export function Profiles() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={profileReport}
      defaults={{ scale: 'z', variance: 'equal', maxClasses: 4, starts: 20, seed: dateSeed() }}
      note={tr(
        '每行一人，选择连续指标。比较从 1 类到指定上限的模型，类内协方差固定为零',
        'Use one row per person. Models range from one class to the selected maximum, with zero within-class covariances',
      )}
    >
      <VariableField
        name="variables"
        label={tr('剖面指标', 'Profile indicators')}
        multiple
        limit={30}
        placeholder={tr('选择 2 至 30 个连续指标', 'Select 2–30 continuous indicators')}
      />
      <Choice
        name="scale"
        label={tr('指标量尺', 'Indicator scale')}
        options={{
          z: tr('标准化（Z 分数）', 'Standardize (z-scores)'),
          raw: tr('原始值', 'Raw values'),
        }}
      />
      <Choice
        name="variance"
        label={tr('同一指标在各类间的方差', 'Indicator variances across classes')}
        options={{ equal: tr('相等', 'Equal'), varying: tr('自由估计', 'Freely estimated') }}
      />
      <div className="grid grid-cols-2 gap-3">
        <IntegerField
          name="maxClasses"
          label={tr('候选类别上限', 'Maximum classes')}
          min={1}
          max={8}
        />
        <IntegerField name="starts" label={tr('随机起点数', 'Random starts')} min={2} max={100} />
      </div>
      <DisplayClasses />
      <Seed />
    </AnalysisForm>
  )
}
