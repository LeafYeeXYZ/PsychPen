import { Form, Radio, Select } from 'antd'
import { useEffect } from 'react'

import { useData } from '../../hooks/useData'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { longitudinalReport, multilevelReport } from '../../lib/calculates/mixed'
import { profileReport } from '../../lib/calculates/runProfiles'
import { AnalysisForm, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function Method() {
  return (
    <Choice
      label="估计方法"
      name="method"
      options={{ REML: '限制极大似然（REML）', ML: '极大似然（ML）' }}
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
  const form = Form.useFormInstance()
  const selected = Form.useWatch<string | undefined>(name, form)
  const stale = selected != null && !values.includes(selected)
  useEffect(() => {
    if (stale) form.setFieldValue(name, undefined)
  }, [form, name, stale])
  return (
    <Form.Item name={name} label={label} preserve={false}>
      <Select
        allowClear
        placeholder={hint}
        options={values.map((value) => ({ label: value, value }))}
      />
    </Form.Item>
  )
}
function GroupOptions({ long = false }: { long?: boolean }) {
  const group = Form.useWatch<string>('group')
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
    return <p className="field-note">组别最多支持 10 个水平。请将个人或班级编号填在 ID 栏。</p>
  return (
    <>
      <Subset
        key={group}
        name="reference"
        label="参照组"
        values={labels}
        hint="默认使用首个有效水平"
      />
      {long && (
        <Form.Item label="时间与组别交互" name="interaction" preserve={false}>
          <Radio.Group block buttonStyle="solid">
            <Radio.Button value={true}>分组估计变化</Radio.Button>
            <Radio.Button value={false}>各组共用变化</Radio.Button>
          </Radio.Group>
        </Form.Item>
      )}
    </>
  )
}
function RandomEffects() {
  const within = Form.useWatch<string[]>('within') ?? []
  const between = Form.useWatch<string[]>('between') ?? []
  const group = Form.useWatch<string>('group')
  const second = group ? [...between, group] : between
  if (!within.length && !between.length) return null
  return (
    <>
      <Choice
        label="数值预测变量的处理"
        name="center"
        options={{ decompose: '分解组内偏差与组均值', grand: '按总均值中心化', raw: '保留原始值' }}
      />
      {between.length > 0 && (
        <p className="field-note">
          除保留原始值外，二层数值变量按有效记录的总均值中心化。组内分解只用于一层变量。
        </p>
      )}
      {within.length > 0 && (
        <Subset name="slope" label="随机斜率" values={within} hint="留空只估计随机截距" />
      )}
      {within.length > 0 && second.length > 0 && (
        <fieldset className="model-section">
          <legend>跨层交互（可选）</legend>
          <Subset name="interaction" label="一层变量" values={within} hint="选择一层预测变量" />
          <Subset name="moderator" label="二层变量" values={second} hint="选择二层调节变量" />
        </fieldset>
      )}
    </>
  )
}
export function Multilevel() {
  return (
    <AnalysisForm
      calculate={multilevelReport}
      defaults={{ method: 'REML', center: 'decompose' }}
      note="仅选 ID 与因变量即可估计零模型和 ICC。二层变量在同一 ID 内须保持不变。首次计算需联网加载 nlme。"
    >
      <VariableField
        name="cluster"
        label="二层 ID"
        placeholder="如班级编号或学校编号"
        kind="group"
      />
      <VariableField name="y" label="连续因变量" />
      <VariableField
        name="within"
        label="一层数值预测变量"
        multiple
        optional
        placeholder="如学生的学习投入"
      />
      <VariableField
        name="between"
        label="二层数值预测变量"
        multiple
        optional
        placeholder="如班级人数"
      />
      <VariableField
        name="group"
        label="二层分类变量"
        kind="group"
        optional
        placeholder="如班级干预条件"
      />
      <GroupOptions />
      <RandomEffects />
      <Method />
    </AnalysisForm>
  )
}
export function Longitudinal() {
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
      note="使用长表，每行记录一次测量。缺少某个时点仍可保留其他有效观测。AR(1) 需要被试内不重复的整数时间。首次计算需联网加载 nlme。"
    >
      <VariableField name="subject" label="被试 ID" kind="group" />
      <VariableField name="y" label="连续因变量" />
      <VariableField name="time" label="测量时间" placeholder="选择数值时间列，如周次" />
      <Choice
        name="timeMode"
        label="时间效应"
        options={{ linear: '线性变化', factor: '各时点分别估计' }}
      />
      <VariableField name="group" label="被试间组别" kind="group" optional />
      <GroupOptions long />
      <VariableField name="controls" label="数值协变量" multiple optional />
      <Choice
        name="random"
        label="随机效应"
        options={{ intercept: '随机截距', slope: '随机截距与时间随机斜率' }}
      />
      <Choice
        name="residual"
        label="组内残差"
        options={{ independent: '相互独立', ar1: '一阶自回归 AR(1)' }}
      />
      <Method />
    </AnalysisForm>
  )
}
function DisplayClasses() {
  const form = Form.useFormInstance()
  const limit = Form.useWatch<number>('maxClasses', form)
  const selected = Form.useWatch<number>('selected', form)
  useEffect(() => {
    if (limit != null && selected > limit) form.setFieldValue('selected', undefined)
  }, [form, limit, selected])
  const max = limit ?? 4
  return (
    <Form.Item name="selected" label="展示的类别数">
      <Select
        allowClear
        placeholder="按最小 BIC 自动选择"
        options={Array.from({ length: Math.min(8, Math.max(0, max)) }, (_, i) => ({
          value: i + 1,
          label: i + 1 + ' 类',
        }))}
      />
    </Form.Item>
  )
}
export function Profiles() {
  return (
    <AnalysisForm
      calculate={profileReport}
      defaults={{ scale: 'z', variance: 'equal', maxClasses: 4, starts: 20, seed: 1234 }}
      note="每行一人，选择连续指标。比较从 1 类到指定上限的模型，类内协方差固定为零。请结合理论、类别规模与重复命中情况判断。"
    >
      <VariableField
        name="variables"
        label="剖面指标"
        multiple
        limit={30}
        placeholder="选择 2 至 30 个连续指标"
      />
      <Choice name="scale" label="指标量尺" options={{ z: '标准化（Z 分数）', raw: '原始值' }} />
      <Choice
        name="variance"
        label="同一指标在各类间的方差"
        options={{ equal: '相等', varying: '自由估计' }}
      />
      <div className="grid grid-cols-2 gap-3">
        <IntegerField name="maxClasses" label="候选类别上限" min={1} max={8} />
        <IntegerField name="starts" label="每个模型的起点数" min={2} max={100} />
      </div>
      <DisplayClasses />
      <Seed />
    </AnalysisForm>
  )
}
