import { Form, Select } from 'antd'
import { X } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { conditionalAnalysis, stageNames } from '../../lib/calculates/conditional'
import { structuralReport } from '../../lib/calculates/structural'
import type { StructuralOptions } from '../../lib/calculates/structuralModel'
import { FieldAction } from '../widgets/FieldAction'
import { AnalysisForm, BlockList, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'
import { ModeratorFields } from './RegressionModels'

export function ModeratedMediation() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={conditionalAnalysis}
      defaults={{ stage: 'first', kind: 'continuous', B: 5000, seed: 2026 }}
      note={tr(
        '模型 7 调节第一段路径，模型 14 调节第二段。控制变量进入两条方程。连续 W 默认为均值及上下一个标准差',
        'Model 7 moderates the first path and model 14 the second. Covariates enter both equations. Continuous W defaults to the mean and ±1 SD.',
      )}
    >
      <Choice name="stage" label={tr('受调节的路径', 'Moderated path')} options={stageNames(tr)} />
      <VariableField name="x" label={tr('自变量 X', 'Predictor (X)')} />
      <VariableField name="m" label={tr('中介变量 M', 'Mediator (M)')} />
      <VariableField name="y" label={tr('因变量 Y', 'Outcome (Y)')} />
      <Choice
        name="kind"
        label={tr('调节变量类型', 'Moderator type')}
        options={{
          continuous: tr('连续变量', 'Continuous'),
          categorical: tr('二分类变量', 'Binary variable'),
        }}
      />
      <ModeratorFields />
      <VariableField name="controls" label={tr('控制变量', 'Controls')} multiple optional />
      <IntegerField
        name="B"
        label={tr('Bootstrap 抽样次数', 'Bootstrap samples')}
        min={100}
        max={100000}
        step={100}
      />
      <Seed />
    </AnalysisForm>
  )
}

function EquationList() {
  const tr = useText()

  const columns = useData((s) => s.dataCols)
  const observed = columns.filter((c) => c.type === '等距或等比数据').map((c) => c.name)
  const factors = Form.useWatch<StructuralOptions['factors']>('factors') ?? []
  const equations = Form.useWatch<StructuralOptions['equations']>('equations') ?? []
  const items = new Set(factors.flatMap((f) => f.items ?? []))
  const names = [...new Set(factors.map((f) => f?.name?.trim()).filter(Boolean))]
  const collision = names.find((n) => columns.some((c) => c.name === n))
  const options = [
    ...names.map((v) => ({ value: v, label: tr('{0}（潜变量）', '{0} (latent)', v) })),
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
          {tr('潜变量', 'Latent variable')} {collision}{' '}
          {tr('和数据列重名，请修改因子名', 'Choose a factor name distinct from the column names.')}
        </p>
      )}
      <strong className="mb-1 block text-sm">{tr('结构方程', 'Structural equations')}</strong>
      <p className="field-note">
        {tr(
          '每个因变量写一条方程。例如中介模型先用 X 预测 M，再用 X 和 M 预测 Y',
          'Enter one equation per outcome. For mediation, predict M from X, then Y from X and M.',
        )}
      </p>
      <Form.List name="equations">
        {(fields, { add, remove }) => (
          <div className="mb-5 flex flex-col gap-2">
            {fields.map(({ name, key }, i) => (
              <div key={key} className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
                <div className="mb-1 flex items-center justify-between gap-1">
                  <strong className="text-sm">
                    {tr('方程', 'Equation')} {i + 1}
                  </strong>
                  {fields.length > 1 && (
                    <FieldAction
                      aria-label={tr('删除方程 {0}', 'Delete equation {0}', i + 1)}
                      icon={<X size={15} />}
                      onClick={() => remove(name)}
                    />
                  )}
                </div>
                <Form.Item
                  name={[name, 'outcome']}
                  className="mb-2!"
                  rules={[
                    { required: true, message: tr('请选择因变量', 'Choose an outcome') },
                    {
                      validator: (_, v: string) =>
                        v && (!options.some((o) => o.value === v) || collision === v)
                          ? Promise.reject(
                              new Error(tr('请核对变量名', 'Check the variable names.')),
                            )
                          : Promise.resolve(),
                    },
                  ]}
                >
                  <Select
                    aria-label={tr('方程 {0} 的因变量', 'Outcome for equation {0}', i + 1)}
                    allowClear
                    showSearch
                    placeholder={tr('因变量', 'Outcome')}
                    options={options}
                  />
                </Form.Item>
                <Form.Item
                  name={[name, 'predictors']}
                  className="mb-1!"
                  rules={[
                    {
                      type: 'array',
                      min: 1,
                      required: true,
                      message: tr('请选择预测变量', 'Select predictors'),
                    },
                    {
                      validator: (_, vs?: string[]) =>
                        vs?.some((v) => !options.some((o) => o.value === v) || collision === v)
                          ? Promise.reject(
                              new Error(tr('请核对变量名', 'Check the variable names.')),
                            )
                          : Promise.resolve(),
                    },
                  ]}
                >
                  <Select
                    mode="multiple"
                    aria-label={tr('方程 {0} 的预测变量', 'Predictors for equation {0}', i + 1)}
                    placeholder={tr('由哪些变量预测', 'Predictors')}
                    allowClear
                    options={options.filter((o) => o.value !== equations[name]?.outcome)}
                  />
                </Form.Item>
              </div>
            ))}
            <FieldAction add onClick={() => add({ predictors: [] })}>
              {tr('添加方程', 'Add equation')}
            </FieldAction>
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
                  rules={[
                    {
                      required: true,
                      type: 'array',
                      len: 2,
                      message: tr('请选择两个变量', 'Choose two variables'),
                    },
                  ]}
                >
                  <Select
                    mode="multiple"
                    aria-label={tr('残差相关 {0}', 'Residual correlation {0}', i + 1)}
                    allowClear
                    maxCount={2}
                    options={residuals}
                    placeholder={tr('两个指标或内生变量', 'Two indicators or endogenous variables')}
                  />
                </Form.Item>
                <FieldAction
                  icon={<X size={15} />}
                  aria-label={tr('删除残差相关 {0}', 'Delete residual correlation {0}', i + 1)}
                  onClick={() => remove(name)}
                />
              </div>
            ))}
            <FieldAction add onClick={() => add([])}>
              {tr('添加残差相关', 'Add residual correlation')}
            </FieldAction>
          </div>
        )}
      </Form.List>
    </>
  )
}

function Estimation() {
  const tr = useText()

  const form = Form.useFormInstance<StructuralOptions>()
  const estimator = Form.useWatch<string>('estimator')
  const times = Form.useWatch<number>('B')
  const ordinal = estimator === 'WLSMV'
  return (
    <>
      <Form.Item name="estimator" label={tr('估计方法', 'Estimator')} rules={[{ required: true }]}>
        <Select
          options={[
            { value: 'MLR', label: tr('MLR · 稳健极大似然', 'MLR · Robust maximum likelihood') },
            { value: 'ML', label: tr('ML · 极大似然', 'ML · Maximum likelihood') },
            { value: 'WLSMV', label: tr('WLSMV · 有序测量指标', 'WLSMV · Ordinal indicators') },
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
          label={tr('缺失值处理', 'Missing values')}
          options={{
            listwise: tr('整行删除', 'Listwise deletion'),
            fiml: tr('FIML · 全信息极大似然', 'FIML · Full information maximum likelihood'),
          }}
        />
        <VariableField
          name="group"
          label={tr('多组路径比较', 'Compare paths across groups')}
          optional
          kind="group"
        />
      </div>
      {ordinal && (
        <p className="field-note">
          {tr(
            '有序指标仅支持单组整行删除，其他观测变量按连续量尺估计',
            'Ordinal indicators require a single group and listwise deletion. Other observed variables are treated as continuous.',
          )}
        </p>
      )}
      {estimator === 'ML' && (
        <>
          <IntegerField
            name="B"
            label={tr(
              'Bootstrap 次数（0 关闭，至少 100 次）',
              'Bootstrap samples (0 to disable, otherwise ≥ 100)',
            )}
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
  const tr = useText()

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
      note={tr(
        '自动列出间接路径。多组潜变量模型假设载荷等价。ML 可另算 Bootstrap 区间',
        'The report lists indirect paths. Multigroup latent models assume equal loadings. ML also supports bootstrap intervals.',
      )}
    >
      <strong className="mb-1 block text-sm">
        {tr('测量模型（可选）', 'Measurement model (optional)')}
      </strong>
      <p className="field-note">
        {tr(
          '只分析观测变量时，直接填写下方方程。每个潜变量至少两个指标，第一个载荷固定为 1',
          'For observed variables only, go straight to the equations. Each latent variable needs at least two indicators. The first loading is fixed at 1.',
        )}
      </p>
      <BlockList factors optional />
      <EquationList />
      <Estimation />
    </AnalysisForm>
  )
}
