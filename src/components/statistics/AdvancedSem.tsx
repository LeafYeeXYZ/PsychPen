import type { SemModel } from 'psychpen/sem'
import { useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { semSettings } from '../../lib/calculates/advancedSem'
import { advancedSemReport } from '../../lib/calculates/advancedSemReport'
import { checkColumns } from '../../lib/checkers'
import { Field, useFormStore, useWatch } from '../controls/Form'
import { TextArea } from '../controls/Inputs'
import { FieldAction } from '../widgets/FieldAction'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm } from './AnalysisForm'
import { ExtendedSemBuilder } from './ExtendedSemBuilder'
import { MeasurementBuilder } from './MeasurementBuilder'

function example(items: string[], compare: boolean) {
  let factor = 'F'
  while (items.includes(factor)) factor += '1'
  const first: SemModel = { name: 'M1', estimator: 'ML', factors: { [factor]: items } }
  const models = [first]
  if (compare)
    models.push({
      ...first,
      name: 'M2',
      terms: items.slice(1, 3).map((rhs) => ({ lhs: factor, op: '=~', rhs, label: 'a' })),
    })
  return JSON.stringify(models, null, 2)
}

function ModelEditor() {
  const tr = useText()
  const form = useFormStore()
  const [items, setItems] = useState<string[]>([])
  const columns = useData((s) => s.dataCols)
  const moments = useWatch<string>('moments')
  const models = useWatch<string>('models')
  const fill = (compare: boolean) => form.setFieldValue('models', example(items, compare))
  return (
    <>
      <MeasurementBuilder />
      <ExtendedSemBuilder />
      <details className="mb-4" open={!models}>
        <summary className="cursor-pointer font-semibold">
          {tr('用数据列生成示例', 'Build an example from columns')}
        </summary>
        <p className="field-note">
          {tr(
            '依次选择至少三个指标。首个载荷固定为 1。等值模型将第二、三个载荷设为相等。点击已选列可移除。',
            'Choose at least three indicators in order. The first loading is fixed to 1. The constrained model equates loadings 2 and 3. Click a selected column to remove it.',
          )}
        </p>
        <VariableSelect
          kind="numeric"
          aria-label={tr('添加示例指标', 'Add an example indicator')}
          placeholder={tr('添加指标', 'Add indicator')}
          onChange={(item) => {
            if (!items.includes(item)) setItems([...items, item])
          }}
        />
        <div className="my-2 flex flex-wrap gap-1">
          {items.map((item) => (
            <FieldAction
              key={item}
              aria-label={tr('移除 {0}', 'Remove {0}', item)}
              onClick={() => setItems(items.filter((v) => v !== item))}
            >
              {item} ×
            </FieldAction>
          ))}
        </div>
        {models && (
          <p className="field-note">
            {tr('生成示例会替换下方模型。', 'Generating an example replaces the models below.')}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <FieldAction disabled={items.length < 3} onClick={() => fill(false)}>
            {tr('单因子模型', 'One factor')}
          </FieldAction>
          <FieldAction disabled={items.length < 3} onClick={() => fill(true)}>
            {tr('比较自由和等值载荷', 'Compare free and equal loadings')}
          </FieldAction>
        </div>
      </details>
      <Field
        name="models"
        label={tr('模型（JSON 数组）', 'Models (JSON array)')}
        rules={[
          {
            required: true,
            check: (value, read) => {
              const sample = read('moments')
              try {
                const { numeric, groups } = semSettings({
                  models: String(value),
                  moments: typeof sample === 'string' ? sample : undefined,
                })
                checkColumns(columns, numeric, groups)
              } catch (error) {
                return error instanceof Error ? error.message : tr('请检查输入', 'Check the input.')
              }
            },
          },
        ]}
        extra={tr(
          '比较时使用相同的观测变量、估计方法和均值结构。带 kind 的模型每次拟合一个。',
          'For comparisons, keep the observed variables, estimator and mean structure identical. Fit one model with kind at a time.',
        )}
      >
        <TextArea
          rows={13}
          spellCheck={false}
          style={{ fontFamily: 'monospace' }}
          placeholder={example(['x', 'y', 'z'], false)}
        />
      </Field>
      <details className="mb-4">
        <summary className="cursor-pointer font-semibold">
          {tr('参数写法', 'Parameter syntax')}
        </summary>
        <p className="field-note">
          {tr(
            '单因子示例未设 kind。要估计 x 和 y 的残差协方差，在 terms 中加入 {"lhs":"x","op":"~~","rhs":"y"}。使用 "kind":"cfa" 时，改用 "residuals":[["x","y"]]。',
            'The single-factor example omits kind. To estimate the residual covariance of x and y, add {"lhs":"x","op":"~~","rhs":"y"} to terms. With "kind":"cfa", use "residuals":[["x","y"]].',
          )}
        </p>
        <p className="field-note">
          {tr(
            'estimator 默认为 MLR，全部指标为有序题时可选 WLSMV。用 "scaling":"variance" 固定因子方差（内生因子固定残差方差），用 "orthogonal":true 取消外生因子间的默认协方差。ESEM 使用连续指标，可选一个连续结果变量 outcome。',
            'The default estimator is MLR. Choose WLSMV for ordinal indicators. Set "scaling":"variance" to fix factor variances (disturbance variances for endogenous factors). Set "orthogonal":true to omit automatic covariances between exogenous factors. ESEM accepts continuous indicators and one optional continuous outcome.',
          )}
        </p>
        <p className="field-note">
          {tr(
            '在 terms 中用 =~ 指定载荷，~ 指定回归，~~ 指定方差或协方差，~1 指定均值或截距（省略 rhs），| 指定阈值（rhs 为 t1、t2 等）。',
            'In terms, use =~ for loadings, ~ for regressions, ~~ for variances or covariances, ~1 for means or intercepts (omit rhs), and | for thresholds (rhs is t1, t2, etc.).',
          )}
        </p>
        <code className="block break-all">
          {'{"lhs":"y","op":"~","rhs":"x","label":"a","start":0.3}'}
        </code>
        <p className="field-note">
          {tr(
            '重复 label 表示相等。固定参数只填 fixed，省略 label 和 start。用 defined 定义派生参数，用 wald 联合检验各表达式是否为零。',
            'Repeat a label for equality. Fixed terms use fixed alone, without label or start. Use defined for derived parameters and wald to jointly test expressions against zero.',
          )}
        </p>
        <code className="block break-all">{'"defined":{"ab":"a*b"},"wald":["a-b"]'}</code>
        <p className="field-note">
          {tr(
            'ML 或 MLR 拟合时可用 constraints 将参数标签设为其他标签的函数。下例将 c 约束为 a 与 b 的乘积。defined 仅在拟合后计算。',
            'For ML or MLR, use constraints to fit a labeled parameter as a function of other labels. Here c equals the product of a and b during fitting. Definitions in defined are evaluated after fitting.',
          )}
        </p>
        <code className="block break-all">{'"constraints":{"c":"a*b"}'}</code>
        <p className="field-note">
          {tr(
            '纵向等价性可用 release 指定非参照波次的列名。二阶等价性还须在每项填写 group 标签，item 可填题目或一阶因子名。每个因子保留至少两个锚指标。',
            'For longitudinal invariance, specify columns from nonreference waves in release. For second-order invariance, include a group label in each entry and use an item or first-order factor name for item. Keep at least two anchors per factor.',
          )}
        </p>
        <code className="block break-all">
          {'"release":[{"item":"x3","parameter":"intercept"}]'}
        </code>
      </details>
      <details className="mb-4" open={!!moments}>
        <summary className="cursor-pointer font-semibold">
          {moments?.trim()
            ? tr('正在使用协方差矩阵', 'Using a covariance matrix')
            : tr('改用协方差矩阵', 'Use a covariance matrix')}
        </summary>
        <Field
          name="moments"
          label={tr('样本矩（可选，JSON）', 'Sample moments (optional, JSON)')}
          extra={tr(
            '填写后仅使用样本矩，须选 ML。协方差默认除以 n−1，若除以 n 请设 divisor 为 n。均值模型另填 means。清空后恢复原始数据。',
            'Filling this field replaces the data rows and requires ML. Covariances default to n−1. Set divisor to n for ML covariances. Include means for a mean structure. Clear to use data rows again.',
          )}
        >
          <TextArea
            rows={5}
            spellCheck={false}
            style={{ fontFamily: 'monospace' }}
            placeholder={
              '{"variables":["x","y","z"],"covariance":[[1,0.5,0.4],[0.5,1,0.5],[0.4,0.5,1]],"n":200}'
            }
          />
        </Field>
      </details>
    </>
  )
}

export function AdvancedSem() {
  return (
    <AnalysisForm calculate={advancedSemReport}>
      <ModelEditor />
    </AnalysisForm>
  )
}
