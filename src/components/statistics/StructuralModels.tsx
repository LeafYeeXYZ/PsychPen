import { Button, Form, Select } from 'antd'
import { X } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { conditionalReport, stageNames } from '../../lib/calculates/conditional'
import { structuralReport } from '../../lib/calculates/structural'
import type { StructuralOptions } from '../../lib/calculates/structuralModel'
import { AnalysisForm, BlockList, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'
import { ModeratorFields } from './RegressionModels'

export function ModeratedMediation() {
  return (
    <AnalysisForm
      calculate={conditionalReport}
      defaults={{ stage: 'first', kind: 'continuous', B: 5000, seed: 2026 }}
      note="模型 7 调节第一段路径，模型 14 调节第二段。控制变量进入两条方程。连续 W 默认为均值及上下一个标准差。"
    >
      <Choice name="stage" label="受调节的路径" options={stageNames} />
      <VariableField name="x" label="自变量 X" />
      <VariableField name="m" label="中介变量 M" />
      <VariableField name="y" label="因变量 Y" />
      <Choice
        name="kind"
        label="调节变量类型"
        options={{ continuous: '连续变量', categorical: '二分类变量' }}
      />
      <ModeratorFields />
      <VariableField name="controls" label="控制变量" multiple optional />
      <IntegerField name="B" label="Bootstrap 抽样次数" min={100} max={100000} step={100} />
      <Seed />
    </AnalysisForm>
  )
}

function EquationList() {
  const columns = useData((s) => s.dataCols)
  const observed = columns.filter((c) => c.type === '等距或等比数据').map((c) => c.name)
  const factors = Form.useWatch<StructuralOptions['factors']>('factors') ?? []
  const equations = Form.useWatch<StructuralOptions['equations']>('equations') ?? []
  const items = new Set(factors.flatMap((f) => f.items ?? []))
  const names = [...new Set(factors.map((f) => f?.name?.trim()).filter(Boolean))]
  const collision = names.find((n) => columns.some((c) => c.name === n))
  const options = [
    ...names.map((v) => ({ value: v, label: v + '（潜变量）' })),
    ...observed
      .filter((v) => !items.has(v) && !names.includes(v))
      .map((value) => ({ value, label: value })),
  ]
  const residuals = [
    ...new Set([...items, ...equations.map((eq) => eq?.outcome).filter(Boolean)]),
  ].map((value) => ({ value, label: value }))
  return (
    <>
      {collision && (
        <p role="alert" className="mb-2 text-sm">
          潜变量 {collision} 和数据列重名，请修改因子名。
        </p>
      )}
      <strong className="mb-1 block text-sm">结构方程</strong>
      <p className="mb-3 text-xs leading-5 text-[var(--muted)]">
        每个因变量写一条方程。例如中介模型先用 X 预测 M，再用 X 和 M 预测 Y。
      </p>
      <Form.List name="equations">
        {(fields, { add, remove }) => (
          <div className="mb-5 flex flex-col gap-2">
            {fields.map(({ name, key }, i) => (
              <div key={key} className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
                <div className="mb-1 flex items-center justify-between gap-1">
                  <strong className="text-sm">方程 {i + 1}</strong>
                  {fields.length > 1 && (
                    <Button
                      type="text"
                      aria-label={`删除方程 ${i + 1}`}
                      icon={<X size={15} />}
                      onClick={() => remove(name)}
                    />
                  )}
                </div>
                <Form.Item
                  name={[name, 'outcome']}
                  className="mb-2!"
                  rules={[
                    { required: true, message: '请选择因变量' },
                    {
                      validator: (_, v: string) =>
                        v && (!options.some((o) => o.value === v) || collision === v)
                          ? Promise.reject(new Error('请核对变量名'))
                          : Promise.resolve(),
                    },
                  ]}
                >
                  <Select
                    aria-label={`方程 ${i + 1} 的因变量`}
                    allowClear
                    showSearch
                    placeholder="因变量"
                    options={options}
                  />
                </Form.Item>
                <Form.Item
                  name={[name, 'predictors']}
                  className="mb-1!"
                  rules={[
                    { type: 'array', min: 1, required: true, message: '请选择预测变量' },
                    {
                      validator: (_, vs?: string[]) =>
                        vs?.some((v) => !options.some((o) => o.value === v) || collision === v)
                          ? Promise.reject(new Error('请核对变量名'))
                          : Promise.resolve(),
                    },
                  ]}
                >
                  <Select
                    mode="multiple"
                    aria-label={`方程 ${i + 1} 的预测变量`}
                    placeholder="由哪些变量预测"
                    allowClear
                    options={options.filter((o) => o.value !== equations[name]?.outcome)}
                  />
                </Form.Item>
              </div>
            ))}
            <Button type="dashed" block onClick={() => add({ predictors: [] })}>
              添加方程
            </Button>
          </div>
        )}
      </Form.List>
      <Form.List name="covariances">
        {(fields, { add, remove }) => (
          <div className="mb-5 flex flex-col gap-2">
            {fields.map(({ key, name }, i) => (
              <div className="flex items-start gap-1" key={key}>
                <Form.Item
                  name={name}
                  className="mb-0! min-w-0 flex-1"
                  rules={[{ required: true, type: 'array', len: 2, message: '请选择两个变量' }]}
                >
                  <Select
                    mode="multiple"
                    aria-label={`残差相关 ${i + 1}`}
                    allowClear
                    maxCount={2}
                    options={residuals}
                    placeholder="两个指标或内生变量"
                  />
                </Form.Item>
                <Button
                  icon={<X size={15} />}
                  aria-label={`删除残差相关 ${i + 1}`}
                  type="text"
                  onClick={() => remove(name)}
                />
              </div>
            ))}
            <Button type="dashed" block onClick={() => add([])}>
              添加残差相关
            </Button>
          </div>
        )}
      </Form.List>
    </>
  )
}

function Estimation() {
  const form = Form.useFormInstance<StructuralOptions>()
  const estimator = Form.useWatch<string>('estimator')
  const times = Form.useWatch<number>('B')
  const ordinal = estimator === 'WLSMV'
  return (
    <>
      <Form.Item name="estimator" label="估计方法" rules={[{ required: true }]}>
        <Select
          options={[
            { value: 'MLR', label: 'MLR · 稳健极大似然' },
            { value: 'ML', label: 'ML · 极大似然' },
            { value: 'WLSMV', label: 'WLSMV · 有序测量指标' },
          ]}
          onChange={(value) => {
            if (value !== 'ML') form.setFieldValue('B', 0)
            if (value === 'WLSMV') form.setFieldsValue({ missing: 'listwise', group: undefined })
          }}
        />
      </Form.Item>
      <div hidden={ordinal}>
        <Choice
          name="missing"
          label="缺失值处理"
          options={{ listwise: '整行删除', fiml: 'FIML · 全信息极大似然' }}
        />
        <VariableField name="group" label="多组路径比较" optional kind="group" />
      </div>
      {ordinal && (
        <p className="mb-3 text-xs">有序指标仅支持单组整行删除，其他观测变量按连续量尺估计。</p>
      )}
      {estimator === 'ML' && (
        <>
          <IntegerField
            name="B"
            label="Bootstrap 次数（0 关闭，至少 100 次）"
            min={0}
            max={10000}
            step={100}
          />
          {times > 0 && <Seed />}
        </>
      )}
    </>
  )
}
export function Structural() {
  return (
    <AnalysisForm
      calculate={structuralReport}
      defaults={{
        factors: [],
        equations: [{ outcome: '', predictors: [] }],
        covariances: [],
        estimator: 'MLR',
        missing: 'listwise',
        B: 0,
        seed: 2026,
      }}
      note="自动列出间接路径。多组潜变量模型假设载荷等价。ML 可另算 Bootstrap 区间，重拟合可能需要数分钟，可随时取消。"
    >
      <strong className="mb-1 block text-sm">测量模型（可选）</strong>
      <p className="mb-3 text-xs leading-5 text-[var(--muted)]">
        只分析观测变量时，直接填写下方方程。每个潜变量至少两个指标，第一个载荷固定为 1。
      </p>
      <BlockList factors optional />
      <EquationList />
      <Estimation />
    </AnalysisForm>
  )
}
