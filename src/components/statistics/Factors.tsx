import { X } from 'lucide-react'
import type { CfaPreparationOptions } from 'psychpen/sem'
import { useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { cfaReport, releaseLabels } from '../../lib/calculates/cfaReport'
import { sortGroupLabels } from '../../lib/calculates/groups'
import type { DataRow } from '../../types'
import { Field, FieldList, useFormStore, useWatch } from '../controls/Form'
import { Checkbox } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { FieldAction } from '../widgets/FieldAction'
import { AnalysisForm, BlockList, Choice, VariableField } from './AnalysisForm'

export { EFA } from './Exploratory'

function cfaChoices(
  rows: DataRow[],
  group: string,
  factors: CfaPreparationOptions['factors'] | undefined,
  ordinal: boolean,
  fiml: boolean,
) {
  const items = [...new Set((factors ?? []).flatMap((f) => f.items ?? []))]
  const labels = new Set<string>()
  const categories = new Map<string, Set<number>>()
  if (ordinal) for (const item of items) categories.set(item, new Set())
  let numeric = true
  for (const row of rows) {
    const value = row[group]
    if (value == null) continue
    if (
      items.length &&
      !(fiml
        ? items.some((k) => Number.isFinite(row[k]))
        : items.every((k) => Number.isFinite(row[k])))
    )
      continue
    labels.add(String(value))
    if (typeof value !== 'number') numeric = false
    if (labels.size > 20) break
    for (const [item, levels] of categories) {
      const score = row[item]
      if (levels.size < 8 && typeof score === 'number') levels.add(score)
    }
  }
  const groups = sortGroupLabels(labels, numeric).map((value) => ({ label: value, value }))
  return { items, groups, categories }
}

function PartialInvariance({ group, ordinal }: { group: string; ordinal: boolean }) {
  const tr = useText()
  const form = useFormStore()
  const rows = useData((s) => s.dataRows)
  const factors = useWatch<CfaPreparationOptions['factors']>('factors')
  const release = useWatch<CfaPreparationOptions['release']>('release')
  const reference = useWatch<string>('referenceGroup')
  const level = useWatch<string>('invariance')
  const fiml = useWatch<string>('missing') === 'fiml'
  const { items, groups, categories } = useMemo(
    () => cfaChoices(rows, group, factors, ordinal, fiml),
    [factors, rows, group, ordinal, fiml],
  )
  if (groups.length > 20)
    return <p className="field-note">{tr('最多支持 20 组', 'Choose up to 20 groups')}</p>
  const names = releaseLabels(tr)
  const targets = groups.filter((g) => g.value !== (reference ?? groups[0]?.value))
  const parameters = Object.entries(names).map(([value, label]) => ({
    value,
    label,
    disabled:
      (value === 'threshold' && !ordinal) ||
      (value === 'intercept' && level === 'metric') ||
      (value === 'residual' && level !== 'strict'),
  }))
  return (
    <>
      <Field name="referenceGroup" label={tr('参照组', 'Reference group')}>
        <Select
          allowClear
          options={groups}
          placeholder={tr('默认使用首个有效组', 'First valid group by default')}
        />
      </Field>
      {level !== 'configural' && (
        <FieldList name="release">
          {(fields, { add, remove }) => (
            <div className="mb-4 flex flex-col gap-2">
              {fields.map(({ name, key }) => {
                const selected = release?.[name]?.item
                const count = selected ? categories.get(selected)?.size : undefined
                const fixedLoading = ordinal
                  ? count === 2
                  : factors?.some((f) => f.items?.[0] === selected)
                return (
                  <div key={key} className="border border-[var(--rule)] px-3 py-2">
                    <div className="mb-1 flex items-center gap-1">
                      <strong className="mr-auto text-sm">
                        {tr('释放约束 {0}', 'Release constraint {0}', name + 1)}
                      </strong>
                      <FieldAction
                        aria-label={tr('删除约束设置 {0}', 'Remove release {0}', name + 1)}
                        icon={<X size={15} />}
                        onClick={() => remove(name)}
                      />
                    </div>
                    <Field
                      name={[name, 'group']}
                      label={tr('组别', 'Group')}
                      rules={[{ required: true }]}
                    >
                      <Select options={targets} />
                    </Field>
                    <Field
                      name={[name, 'item']}
                      label={tr('题目', 'Item')}
                      rules={[{ required: true }]}
                    >
                      <Select
                        searchable
                        options={items.map((value) => ({ label: value, value }))}
                        onChange={() =>
                          form.setFieldValue(['release', name, 'threshold'], undefined)
                        }
                      />
                    </Field>
                    <Field
                      name={[name, 'parameter']}
                      label={tr('参数', 'Parameter')}
                      rules={[{ required: true }]}
                    >
                      <Select
                        options={parameters.map((option) =>
                          option.value === 'loading' && fixedLoading
                            ? { ...option, disabled: true }
                            : option,
                        )}
                        onChange={() =>
                          form.setFieldValue(['release', name, 'threshold'], undefined)
                        }
                      />
                    </Field>
                    {ordinal && release?.[name]?.parameter === 'threshold' && (
                      <Field name={[name, 'threshold']} label={tr('阈值序号', 'Threshold number')}>
                        <Select
                          allowClear
                          placeholder={tr('全部阈值', 'All thresholds')}
                          options={Array.from({ length: (count ?? 1) - 1 }, (_, i) => ({
                            value: i + 1,
                            label: String(i + 1),
                          }))}
                        />
                      </Field>
                    )}
                  </div>
                )
              })}
              <FieldAction
                add
                disabled={!targets.length || !items.length}
                onClick={() => add(targets.length === 1 ? { group: targets[0].value } : {})}
              >
                {tr('释放约束', 'Release constraint')}
              </FieldAction>
              {fields.length > 0 && (
                <p className="field-note">
                  {tr(
                    '每个因子至少保留两道锚题。强等价时，锚题的载荷和截距须跨组相等。',
                    'Keep at least two anchor items per factor. Scalar invariance requires equal anchor loadings and intercepts across groups.',
                  )}
                  {ordinal
                    ? tr(
                        '多分类锚题至少保留两个相等阈值，二分类锚题保留唯一阈值。',
                        ' Retain at least two equal thresholds for polytomous anchors and the sole threshold for binary anchors.',
                      )
                    : tr('每个因子的首题载荷固定为 1。', ' Each first loading is fixed to 1.')}
                </p>
              )}
            </div>
          )}
        </FieldList>
      )}
    </>
  )
}

function CfaSettings() {
  const tr = useText()

  const estimator = useWatch<string>('estimator')
  const group = useWatch<string>('group')
  const factors = useWatch<unknown[]>('factors')
  const form = useFormStore()
  return (
    <>
      {(factors?.length ?? 0) > 1 && (
        <Field name="compare">
          <Checkbox>{tr('同时拟合单因子竞争模型', 'Compare with a one-factor model')}</Checkbox>
        </Field>
      )}
      <Field name="estimator" label={tr('估计方法', 'Estimator')}>
        <Select
          onChange={(value) => {
            if (value === 'WLSMV') form.setFieldValue('missing', 'listwise')
          }}
          options={[
            { value: 'MLR', label: tr('MLR · 稳健极大似然', 'MLR · Robust maximum likelihood') },
            { value: 'ML', label: tr('ML · 极大似然', 'ML · Maximum likelihood') },
            { value: 'WLSMV', label: tr('WLSMV · 有序题', 'WLSMV · Ordinal items') },
          ]}
        />
      </Field>
      <Field name="missing" label={tr('缺失值处理', 'Missing values')}>
        <Select
          options={[
            { value: 'listwise', label: tr('整行删除', 'Listwise deletion') },
            {
              value: 'fiml',
              label: tr('FIML · 全信息极大似然', 'FIML · Full information maximum likelihood'),
              disabled: estimator === 'WLSMV',
            },
          ]}
        />
      </Field>
      <VariableField
        name="group"
        label={tr('多组测量等价性', 'Multigroup invariance')}
        optional
        kind="group"
        placeholder={tr('选择分组变量（可选）', 'Select a grouping variable (optional)')}
      />
      {group && (
        <Choice
          name="invariance"
          label={tr('依次检验至', 'Test through')}
          options={{
            configural: tr('形态等价', 'Configural'),
            metric:
              estimator === 'WLSMV'
                ? tr('弱等价 · 阈值和载荷', 'Metric · Thresholds and loadings')
                : tr('弱等价 · 载荷', 'Metric · Loadings'),
            scalar: tr('强等价 · 截距', 'Scalar · Intercepts'),
            strict: tr('严格等价 · 残差', 'Strict · Residuals'),
          }}
        />
      )}
      {group && estimator === 'WLSMV' && (
        <p className="field-note">
          {tr(
            '含二分类题时请选形态、强或严格等价，阈值、载荷和截距需联合约束',
            'For binary items, choose configural, scalar or strict invariance. Thresholds, loadings and intercepts are constrained together',
          )}
        </p>
      )}
      {group && <PartialInvariance group={group} ordinal={estimator === 'WLSMV'} />}
    </>
  )
}
export function CFA() {
  const tr = useText()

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
      note={tr('每个题目只归属一个因子', 'Assign each item to one factor')}
    >
      <BlockList factors />
      <CfaSettings />
    </AnalysisForm>
  )
}
