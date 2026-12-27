import { Form, Input, Select } from 'antd'

import { useData } from '../../hooks/useData'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { multipleMediationAnalysis } from '../../lib/calculates/multipleMediation'
import { blockReport, moderationReport } from '../../lib/calculates/regressionReports'
import { AnalysisForm, BlockList, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

export function BlockRegression() {
  return (
    <AnalysisForm
      calculate={blockReport}
      defaults={{ blocks: [[], []] }}
      note="每步保留此前的自变量。所有模型使用相同的完整记录"
    >
      <VariableField name="y" label="因变量 Y" />
      <BlockList />
    </AnalysisForm>
  )
}

export function ModeratorFields() {
  const kind = Form.useWatch<string>('kind')
  const w = Form.useWatch<string>('w')
  const rows = useData((s) => s.dataRows)
  const categorical = kind === 'categorical'
  const values = categorical && w ? rows.map((row) => row[w]).filter((v) => v !== undefined) : []
  const levels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  return (
    <>
      <VariableField name="w" label="调节变量 W" kind={categorical ? 'group' : 'numeric'} />
      {!categorical && (
        <Form.Item name="points" label="W 探查点（可选，原始量尺）" preserve={false}>
          <Input placeholder="用逗号分隔，如 1, 3, 5" allowClear />
        </Form.Item>
      )}
      {categorical && (
        <Form.Item name="reference" label="参照组" preserve={false}>
          <Select
            allowClear
            showSearch
            placeholder="默认使用首个有效组"
            options={levels.map((v) => ({ value: v, label: v }))}
          />
        </Form.Item>
      )}
    </>
  )
}

export function Moderation() {
  return (
    <AnalysisForm
      calculate={moderationReport}
      defaults={{ kind: 'continuous' }}
      note="自动中心化连续的 X、W，生成交互项。连续 W 报告 Johnson–Neyman 区间，默认取均值及上下一个标准差，分类 W 按组报告简单斜率"
    >
      <VariableField name="x" label="自变量 X" />
      <VariableField name="y" label="因变量 Y" />
      <Choice
        name="kind"
        label="调节变量类型"
        options={{ continuous: '连续变量', categorical: '分类变量' }}
      />
      <ModeratorFields />
      <VariableField name="controls" label="控制变量" multiple optional />
    </AnalysisForm>
  )
}

export function MultipleMediation() {
  return (
    <AnalysisForm
      calculate={multipleMediationAnalysis}
      defaults={{ model: 'parallel', B: 5000, seed: 2026 }}
      note="单个中介也可加入控制变量。分组时自动比较各组效应之差。首次使用需联网加载 lavaan，数据在本地计算"
    >
      <VariableField name="x" label="自变量 X" />
      <VariableField name="y" label="因变量 Y" />
      <Choice
        name="model"
        label="中介模型"
        options={{ parallel: '并行中介', serial: '链式中介（按选择顺序）' }}
      />
      <VariableField
        name="mediators"
        label="中介变量 M"
        multiple
        placeholder="按路径先后顺序选择"
      />
      <VariableField name="controls" label="控制变量" multiple optional />
      <VariableField name="group" label="分组变量" kind="group" optional />
      <IntegerField name="B" label="Bootstrap 抽样次数" min={100} max={100000} step={100} />
      <Seed />
    </AnalysisForm>
  )
}
