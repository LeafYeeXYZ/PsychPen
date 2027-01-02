import { Columns3, Check } from 'lucide-react'
import { useMemo, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { dummyValues, indicatorName, prepareDummy } from '../../lib/calculates/dummy'
import { labelsFor } from '../../lib/study/fields'
import { Choose, ResultGrid, StudySelect, useConfirmChange } from '../study/shared'

export function DummyCoding() {
  const tr = useText()
  const rows = useData((s) => s.data)
  const cols = useData((s) => s.dataCols)
  const fields = useData((s) => s.study?.fields)
  const { ask, disabled, dialog } = useConfirmChange()
  const [name, select] = useState(() => cols.find((c) => c.dummy)?.name ?? '')
  const [base, setBase] = useState<string>()
  const [custom, setPrefix] = useState<string>()
  const source = cols.find((c) => c.name === name && !c.derived)
  const reference = base ?? source?.dummy?.reference
  const prefix = custom ?? source?.dummy?.prefix ?? name
  const result = useMemo(() => {
    if (!source || !rows) return {}
    try {
      return { coding: dummyValues(rows, source, reference) }
    } catch (e) {
      return { issue: e instanceof Error ? e.message : tr('请核对类别', 'Check the categories.') }
    }
  }, [source, rows, reference, tr])
  const { coding } = result
  const preview = useMemo(() => {
    if (!source || !coding) return {}
    try {
      return { change: prepareDummy(cols, source, coding, prefix) }
    } catch (e) {
      return { issue: e instanceof Error ? e.message : tr('请核对列名', 'Check the column names.') }
    }
  }, [cols, source, coding, prefix, tr])
  const levels = [...(coding?.counts ?? [])]
  const missing = (rows?.length ?? 0) - levels.reduce((total, [, n]) => total + n, 0)
  const labels = labelsFor(fields?.find((f) => f.name === name))
  const display = (value: string) => (labels.has(value) ? value + ' · ' + labels.get(value) : value)
  const apply = source?.dummy
    ? tr('更新虚拟编码', 'Update coding')
    : tr('生成虚拟变量', 'Create dummy variables')
  const clear = tr('清除虚拟编码', 'Clear coding')
  const unchanged =
    source?.dummy && source.dummy.reference === coding?.reference && source.dummy.prefix === prefix
  function confirm(remove: boolean) {
    if (!source) return
    const change = remove ? prepareDummy(cols, source) : preview.change
    if (!change) return
    ask({
      label: remove ? clear : apply,
      body: <p>{change.summary}</p>,
      action: () => useData.getState().updateData(change.columns),
    })
  }
  return (
    <div className="component-main study-page">
      <section className="component-form">
        <div className="panel-heading">
          <h1>
            <Columns3 size={17} />
            {tr('虚拟编码', 'Dummy coding')}
          </h1>
        </div>
        <div className="study-form">
          <Choose
            title={tr('分类变量', 'Categorical variable')}
            value={name}
            cols={cols.filter((c) => !c.derived)}
            set={(next) => {
              select(next)
              setBase(undefined)
              setPrefix(undefined)
            }}
          />
          {coding && (
            <>
              <StudySelect
                title={tr('参照组', 'Reference category')}
                value={coding.reference}
                set={(value) => setBase(value)}
                search={levels.length > 12}
                choices={levels.map(([value]) => [value, display(value)])}
              />
              <label>
                {tr('列名前缀', 'Column prefix')}
                <input value={prefix} onChange={(event) => setPrefix(event.target.value)} />
              </label>
            </>
          )}
          {(result.issue || preview.issue) && (
            <p role="alert" className="sheet-warning">
              {result.issue || preview.issue}
            </p>
          )}
          <div className="study-commit">
            {source?.dummy && (
              <button
                type="button"
                className="action-button"
                disabled={disabled}
                onClick={() => confirm(true)}
              >
                {clear}
              </button>
            )}
            <button
              type="button"
              className="action-button primary"
              disabled={disabled || !preview.change || unchanged}
              onClick={() => confirm(false)}
            >
              <Check size={15} />
              {apply}
            </button>
          </div>
        </div>
      </section>
      <section className="study-content">
        <div className="study-title">
          <h2>{tr('编码预览', 'Coding preview')}</h2>
          {coding && (
            <span>
              {tr(
                '{0} 类 · {1} 列 · 缺失 {2} 行',
                'Categories: {0} · Columns: {1} · Missing: {2}',
                levels.length,
                coding.columns.size,
                missing,
              )}
            </span>
          )}
        </div>
        <p>
          {tr(
            '每个非参照类别生成一列，属于该类记为 1，其余记为 0。参照组各列均为 0，缺失行各列均留空。',
            'Each category except the reference gets a column. Members score 1 and others 0. The reference has all zeros. Missing values stay blank in every column.',
          )}
        </p>
        {coding && preview.change && (
          <ResultGrid
            key={name}
            head={[tr('类别', 'Category'), 'n', tr('虚拟变量', 'Dummy variable')]}
            total={levels.length}
            row={(i) => {
              const [value, n] = levels[i]
              return [
                display(value),
                n,
                value === coding.reference
                  ? tr('参照组', 'Reference')
                  : indicatorName(prefix, value),
              ]
            }}
          />
        )}
        <p>
          {tr(
            '按筛选和插值前的全部记录编码。修改缺失规则后，虚拟变量随之更新。',
            'Coding uses all rows before filtering and imputation and updates when missing codes change.',
          )}
        </p>
      </section>
      {dialog}
    </div>
  )
}
