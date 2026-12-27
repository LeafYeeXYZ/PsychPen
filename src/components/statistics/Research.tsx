import { Form, InputNumber, Select } from 'antd'

import { useData } from '../../hooks/useData'
import {
  partialCorrelation,
  compareCorrelations,
  shapiroReport,
  mcnemarReport,
} from '../../lib/calculates/associations'
import { ancovaReport, manovaReport } from '../../lib/calculates/generalLinear'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { logisticKinds, logisticReport } from '../../lib/calculates/logistic'
import { itemReport, kappaReport, iccReport } from '../../lib/calculates/measurement'
import { welchAnalysis } from '../../lib/calculates/robustAnova'
import { rocReport } from '../../lib/calculates/roc'
import { AnalysisForm, Choice, Correction, VariableField } from './AnalysisForm'

export function WelchAnova() {
  return (
    <AnalysisForm
      calculate={welchAnalysis}
      note="允许组间方差不同，自动报告 Games–Howell 事后比较。"
    >
      <VariableField name="value" label="因变量" />
      <VariableField name="group" kind="group" label="分组变量" />
    </AnalysisForm>
  )
}
export function Ancova() {
  return (
    <AnalysisForm
      calculate={ancovaReport}
      defaults={{ correction: 'holm' }}
      note="各组须有独立观测。选择一个协变量时，同时估计共同取值范围内三个位置的组间差异。"
    >
      <VariableField name="value" label="因变量（如后测）" />
      <VariableField name="group" kind="group" label="组别" />
      <VariableField name="controls" label="协变量（如前测）" multiple />
      <Correction />
    </AnalysisForm>
  )
}
export function Manova() {
  return (
    <AnalysisForm calculate={manovaReport} note="至少两个因变量。加入协变量后进行 MANCOVA。">
      <VariableField name="variables" label="因变量" multiple />
      <VariableField name="group" kind="group" label="组别" />
      <VariableField name="controls" label="协变量" multiple optional />
    </AnalysisForm>
  )
}
export function Shapiro() {
  return (
    <AnalysisForm
      calculate={shapiroReport}
      note="各列单独排除缺失值。按组分析时请选择一个数值列。每组须有 3 至 5000 个有效值。"
    >
      <VariableField name="variables" label="数值变量" multiple />
      <VariableField name="group" kind="group" label="分组变量" optional />
    </AnalysisForm>
  )
}
export function PartialCorrelation() {
  return (
    <AnalysisForm
      calculate={partialCorrelation}
      defaults={{ correction: 'holm' }}
      note="同一组控制变量用于所有相关系数。分类协变量请先建立虚拟变量。"
    >
      <VariableField name="variables" label="相关变量（至少两列）" multiple />
      <VariableField name="controls" label="控制变量" multiple />
      <Correction />
    </AnalysisForm>
  )
}
export function CorrelationDifference() {
  return (
    <AnalysisForm
      calculate={compareCorrelations}
      note="用 Fisher z 比较两个独立组的 Pearson 相关。每组至少四对观测。"
    >
      <VariableField name="x" label="变量 X" />
      <VariableField name="y" label="变量 Y" />
      <VariableField name="group" kind="group" label="分组变量" />
    </AnalysisForm>
  )
}
export function McNemar() {
  return (
    <AnalysisForm
      calculate={mcnemarReport}
      note="同一对象的两次二分类记录，每行一人，两列使用同一套编码。"
    >
      <VariableField name="variables" label="两次配对测量" kind="group" multiple limit={2} />
    </AnalysisForm>
  )
}
export function Kappa() {
  return (
    <AnalysisForm
      calculate={kappaReport}
      defaults={{ weight: 'none' }}
      note="两列类别编码须一致。加权方式适用于按等级编码的数值。"
    >
      <VariableField
        name="variables"
        label="两位评分者的分类结果"
        kind="group"
        multiple
        limit={2}
      />
      <Choice
        name="weight"
        label="权重"
        options={{
          none: '未加权 · 名义类别',
          linear: '线性 · 有序类别',
          quadratic: '二次 · 有序类别',
        }}
      />
    </AnalysisForm>
  )
}
export function ICC() {
  return (
    <AnalysisForm
      calculate={iccReport}
      note="每行一名评分对象，按列选择评分。报告单人和平均评分的六种 ICC 及区间。"
    >
      <VariableField name="variables" label="各评分者或测量时点" multiple />
    </AnalysisForm>
  )
}
function ReverseItems() {
  const variables = Form.useWatch<string[]>('variables') ?? []
  return (
    <Form.Item name="reverse" label="反向题">
      <Select
        mode="multiple"
        allowClear
        placeholder="仅选择尚未反向计分的题目"
        options={variables.map((v) => ({ label: v, value: v }))}
      />
    </Form.Item>
  )
}
export function Items() {
  return (
    <AnalysisForm
      calculate={itemReport}
      defaults={{ lower: 1, upper: 5 }}
      note="一次选择一个分量表。客观题先按 0 / 1 计分并更改上下限。反向计分仅用于本次报告。"
    >
      <VariableField name="variables" label="分量表题目" multiple />
      <ReverseItems />
      <div className="grid grid-cols-2 gap-2">
        <Form.Item name="lower" label="最低分" rules={[{ required: true }]}>
          <InputNumber className="w-full!" />
        </Form.Item>
        <Form.Item name="upper" label="最高分" rules={[{ required: true }]}>
          <InputNumber className="w-full!" />
        </Form.Item>
      </div>
    </AnalysisForm>
  )
}
function Level({ field }: { field: 'y' | 'factor' }) {
  const column = Form.useWatch<string>(field)
  const rows = useData((s) => s.dataRows)
  const values = column ? rows.map((r) => r[column]).filter((x) => x !== undefined) : []
  const levels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  const event = field === 'y'
  if (!column) return null
  return (
    <Form.Item
      name={event ? 'event' : 'reference'}
      label={event ? '目标事件' : '分类预测变量的参照组'}
      preserve={false}
    >
      <Select
        allowClear
        placeholder={event ? '默认使用第二个有效水平' : '默认使用首个有效水平'}
        options={levels.map((value) => ({ label: value, value }))}
      />
    </Form.Item>
  )
}
function EventLevel() {
  const kind = Form.useWatch<string>('kind')
  return kind === 'binary' ? <Level field="y" /> : null
}
export function Logistic() {
  return (
    <AnalysisForm
      calculate={logisticReport}
      defaults={{ kind: 'binary' }}
      note="至少选择一项预测变量。有序模型按数值升序，多项模型以第一个有效水平为参照。"
    >
      <Choice name="kind" label="模型" options={logisticKinds} />
      <VariableField name="y" label="分类结果" kind="group" />
      <EventLevel />
      <VariableField name="x" label="数值预测变量" multiple optional />
      <VariableField name="factor" label="分类预测变量" kind="group" optional />
      <Level field="factor" />
    </AnalysisForm>
  )
}
export function ROC() {
  return (
    <AnalysisForm
      calculate={rocReport}
      defaults={{ direction: 'high' }}
      note="选定目标事件及判定方向。自动报告最大 Youden 指数对应的阈值。"
    >
      <VariableField name="y" label="实际类别（二分类）" kind="group" />
      <Level field="y" />
      <VariableField name="score" label="预测分数" />
      <Choice
        name="direction"
        label="判为阳性的方向"
        options={{ high: '分数 ≥ 阈值', low: '分数 ≤ 阈值' }}
      />
      <Form.Item name="cutoff" label="另行比较的阈值">
        <InputNumber placeholder="可选" className="w-full!" />
      </Form.Item>
    </AnalysisForm>
  )
}
