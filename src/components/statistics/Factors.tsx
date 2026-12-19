import { Checkbox, Form, Radio, Select } from 'antd'

import { extractionLabels, rotationLabels } from '../../lib/calculates/analysisOptions'
import { cfaReport } from '../../lib/calculates/cfaReport'
import { efaReport, possibleFactors } from '../../lib/calculates/efaReport'
import { AnalysisForm, BlockList, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function FactorCounts() {
  const items = Form.useWatch<string[]>('variables')
  const options = possibleFactors(items?.length ?? 0).map((value) => ({
    value,
    label: `${value} 个因子`,
  }))
  return (
    <>
      <Form.Item name="factors" label="提取因子数">
        <Select
          options={options}
          allowClear
          placeholder="由平行分析建议"
          notFoundContent="请先选择至少三个题目"
        />
      </Form.Item>
      <Form.Item name="compare" label="同时比较其他因子数">
        <Select
          options={options}
          mode="multiple"
          allowClear
          placeholder="可选"
          notFoundContent="请先选择至少三个题目"
        />
      </Form.Item>
    </>
  )
}
export function EFA() {
  return (
    <AnalysisForm
      calculate={efaReport}
      defaults={{
        ordinal: false,
        extraction: 'minres',
        rotation: 'geominQ',
        iterations: 100,
        seed: 2026,
      }}
      note="至少选择三道题。有序题按数值顺序编码，各题最多八级。首次使用需联网加载 psych，数据在本地计算。"
    >
      <VariableField label="题目变量" name="variables" multiple placeholder="选择同一量表的题目" />
      <Form.Item name="ordinal" label="题目类型">
        <Radio.Group
          options={[
            { value: false, label: '连续题' },
            { value: true, label: '有序题' },
          ]}
        />
      </Form.Item>
      <FactorCounts />
      <Choice name="extraction" label="提取方法" options={extractionLabels} />
      <Choice name="rotation" label="旋转方法" options={rotationLabels} />
      <IntegerField name="iterations" label="平行分析模拟次数" min={10} max={1000} step={10} />
      <Seed />
    </AnalysisForm>
  )
}

function CfaSettings() {
  const estimator = Form.useWatch<string>('estimator')
  const group = Form.useWatch<string>('group')
  const factors = Form.useWatch<unknown[]>('factors')
  const form = Form.useFormInstance()
  return (
    <>
      {factors?.length > 1 && (
        <Form.Item name="compare" valuePropName="checked">
          <Checkbox>同时拟合单因子竞争模型</Checkbox>
        </Form.Item>
      )}
      <Form.Item name="estimator" label="估计方法">
        <Select
          onChange={(value) => {
            if (value === 'WLSMV') form.setFieldValue('missing', 'listwise')
          }}
          options={[
            { value: 'MLR', label: 'MLR · 稳健极大似然' },
            { value: 'ML', label: 'ML · 极大似然' },
            { value: 'WLSMV', label: 'WLSMV · 有序题' },
          ]}
        />
      </Form.Item>
      <Form.Item name="missing" label="缺失值处理">
        <Select
          options={[
            { value: 'listwise', label: '整行删除' },
            { value: 'fiml', label: 'FIML · 全信息极大似然', disabled: estimator === 'WLSMV' },
          ]}
        />
      </Form.Item>
      <VariableField
        name="group"
        label="多组测量等价性"
        optional
        kind="group"
        placeholder="选择分组变量（可选）"
      />
      {group && (
        <Choice
          name="invariance"
          label="依次检验至"
          options={{
            configural: '形态等价',
            metric: estimator === 'WLSMV' ? '弱等价 · 阈值和载荷' : '弱等价 · 载荷',
            scalar: '强等价 · 截距',
            strict: '严格等价 · 残差',
          }}
        />
      )}
      {group && estimator === 'WLSMV' && (
        <p className="mb-2 text-xs leading-5 text-[var(--muted)]">
          有序题多组分析需加载
          semTools。含二分类题时请选形态、强或严格等价，阈值、载荷和截距需联合约束。
        </p>
      )}
    </>
  )
}
export function CFA() {
  return (
    <AnalysisForm
      calculate={cfaReport}
      defaults={{
        factors: [
          { name: 'F1', items: [] },
          { name: 'F2', items: [] },
        ],
        compare: false,
        estimator: 'MLR',
        missing: 'listwise',
        invariance: 'strict',
      }}
      note="每个题目只归属一个因子。首次使用需联网加载 lavaan。大样本 FIML 或多组比较可能需要数分钟，可随时取消。"
    >
      <BlockList factors />
      <CfaSettings />
    </AnalysisForm>
  )
}
