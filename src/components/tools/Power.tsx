import { Form, InputNumber } from 'antd'

import { useAnalysisState } from '../../hooks/useAnalysis'
import {
  powerReport,
  powerModes,
  powerKinds,
  effectNames,
  type PowerOptions,
} from '../../lib/calculates/power'
import { AnalysisForm, Choice, IntegerField } from '../statistics/AnalysisForm'

function Decimal({
  name,
  label,
  min = 0,
  max,
  step = 0.01,
}: {
  name: string
  label: string
  min?: number
  max: number
  step?: number
}) {
  return (
    <Form.Item
      name={name}
      label={label}
      rules={[{ required: true, type: 'number', min, max, message: '请填写有效数值' }]}
      preserve={false}
    >
      <InputNumber className="w-full!" min={min} max={max} step={step} />
    </Form.Item>
  )
}
function Fields() {
  const kind = Form.useWatch<PowerOptions['kind']>('kind') ?? 'independent'
  const mode = Form.useWatch<PowerOptions['mode']>('mode') ?? 'size'
  return (
    <>
      {kind !== 'regression' && kind !== 'anova' && (
        <Choice
          name="alternative"
          label="检验方向"
          options={{ two: '双尾', one: '单尾（按事前方向）' }}
        />
      )}
      {kind === 'anova' && <IntegerField name="groups" label="组数" min={2} max={100} />}
      {kind === 'regression' && (
        <>
          <IntegerField
            name="predictors"
            label="完整模型预测变量数（不含截距）"
            min={1}
            max={500}
          />
          <IntegerField name="tested" label="新增预测变量数" min={1} max={500} />
        </>
      )}
      <Decimal name="alpha" label="显著性水平 α" min={0.000001} max={0.999999} />
      {mode !== 'sensitivity' && (
        <Decimal
          name="effect"
          label={'效应量 · ' + effectNames[kind]}
          max={kind === 'correlation' ? 0.999999 : 100}
          min={0.000001}
          step={0.05}
        />
      )}
      {mode !== 'power' && (
        <Decimal name="target" label="目标检验力 1 − β" min={0.000001} max={0.999999} step={0.05} />
      )}
      {mode !== 'size' && (
        <IntegerField
          name="number"
          label={kind === 'independent' || kind === 'anova' ? '每组有效人数' : '有效样本量'}
          min={2}
          max={1000000}
        />
      )}
      {mode === 'size' && <Decimal name="loss" label="预计流失率（%）" max={99.99} step={1} />}
    </>
  )
}
export function Power() {
  const version = useAnalysisState((s) => s.version)
  return (
    <AnalysisForm<PowerOptions>
      key={version}
      calculate={powerReport}
      defaults={{
        kind: 'independent',
        mode: 'size',
        alpha: 0.05,
        target: 0.8,
        alternative: 'two',
        groups: 3,
        predictors: 4,
        tested: 1,
        loss: 0,
      }}
      note="无需导入数据。请根据已有研究或研究目标指定效应量。"
    >
      <Choice name="kind" label="研究设计" options={powerKinds} />
      <Choice name="mode" label="计算目标" options={powerModes} />
      <Fields />
    </AnalysisForm>
  )
}
