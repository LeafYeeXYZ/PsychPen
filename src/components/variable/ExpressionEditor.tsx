import { Input, InputNumber, Popconfirm, Select } from 'antd'
import { Check, Filter, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { showProcessing, useProcessing } from '../../hooks/useProcessing'
import { useStates } from '../../hooks/useStates'
import { submit } from '../../lib/actions'
import { compileExpression } from '../../lib/calculates/expression'
import { calculate, columnValue } from '../../lib/calculates/pipeline'
import type { Translate } from '../../lib/locale'
import { generator } from '../../lib/random'
import { displayValue, yieldToPaint } from '../../lib/utils'
import type { DataRow, Variable } from '../../types'
import { Activity } from '../widgets/Activity'
import { Expression } from '../widgets/Expression'
import { FormPanel } from '../widgets/FormPanel'

function previewFormula(
  expression: string,
  cols: Variable[],
  rows: DataRow[],
  compute: boolean,
  seed: number,
  tr: Translate,
) {
  if (!expression) return null
  try {
    const evaluate = compileExpression(expression, cols, generator(seed))
    const results = rows.map((row, index) => {
      const value = evaluate(row)
      return compute
        ? columnValue(value, index)
        : value
          ? tr('保留', 'Keep')
          : tr('排除', 'Exclude')
    })
    return { columns: evaluate.columns, results }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : tr('无法解析表达式', 'Invalid expression'),
    }
  }
}

function ExpressionEditor({ compute }: { compute: boolean }) {
  const tr = useText()

  const {
    data,
    dataCols,
    dataRows,
    unfiltered,
    isLargeData,
    filterExpression,
    study,
    addNewVar,
    setFilterExpression,
  } = useData()
  const disabled = useStates((s) => s.disabled)
  const setDisabled = useStates((s) => s.setDisabled)
  const message = useStates((s) => s.messageApi)
  const [name, setName] = useState('')
  const [text, setText] = useState(compute ? '' : filterExpression)
  const savedSeed = compute ? 2026 : (study?.recipe.seed ?? 2026)
  const [seed, setSeed] = useState<number | null>(savedSeed)
  const random = /Math\s*\.\s*random\s*\(/.test(text)
  const chosenSeed = random ? (seed ?? -1) : 2026
  const busy = useProcessing()
  const frame = useRef<number | undefined>(undefined)
  useEffect(
    () => () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    },
    [],
  )
  const input = useRef<HTMLTextAreaElement>(null)
  const expression = text.trim()
  const conflict = name.trim() && dataCols.some((c) => c.name === name.trim())
  const sample = useMemo(() => {
    const rows =
      unfiltered ??
      (data && data.length !== dataRows.length ? calculate(dataCols, data).dataRows : dataRows)
    return rows.slice(0, 5)
  }, [data, dataCols, dataRows, unfiltered])
  const preview = useMemo(
    () => previewFormula(expression, dataCols, sample, compute, chosenSeed, tr),
    [expression, dataCols, sample, compute, chosenSeed, tr],
  )
  const invalid =
    disabled ||
    !!preview?.error ||
    (compute
      ? !expression || !name.trim() || !!conflict
      : expression === filterExpression && (!random || chosenSeed === savedSeed))
  const numeric = dataCols.find((c) => c.mean !== undefined)
  const column = ':::' + (numeric ?? dataCols[0])?.name + ':::'
  const example = numeric
    ? compute
      ? column + ' - mean(' + column + ')'
      : column + ' >= mean(' + column + ')'
    : compute
      ? tr('{0} + "组"', '{0} + " group"', column)
      : column + ' !== ""'

  function insert(value: string) {
    const el = input.current
    if (!el) return
    const ref = ':::' + value + ':::'
    const cursor = el.selectionStart + ref.length
    setText(text.slice(0, el.selectionStart) + ref + text.slice(el.selectionEnd))
    if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined
      if (input.current !== el) return
      el.focus()
      el.setSelectionRange(cursor, cursor)
    })
  }

  async function apply(formula: string) {
    const loading = showProcessing()
    try {
      if (isLargeData) await yieldToPaint()
      if (compute) {
        await addNewVar(name, formula, chosenSeed)
        message?.success(tr('已生成变量「{0}」', 'Created “{0}”', name.trim()))
        setName('')
      } else {
        await setFilterExpression(formula, formula ? chosenSeed : 2026)
        message?.success(
          formula ? tr('已更新筛选条件', 'Filter updated') : tr('已清除筛选条件', 'Filter cleared'),
        )
      }
    } catch (error) {
      message?.error(
        error instanceof Error ? error.message : tr('数据处理失败', 'Data processing failed'),
      )
    } finally {
      loading()
    }
  }

  return (
    <div className="component-main">
      <FormPanel>
        <form
          className="formula-form"
          autoComplete="off"
          onSubmit={(event) => {
            event.preventDefault()
            if (!compute && !invalid) submit(setDisabled, apply, expression)
          }}
        >
          {compute ? (
            <div>
              <label htmlFor="column-name">{tr('新变量名', 'New variable name')}</label>
              <Input
                id="column-name"
                disabled={disabled}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={tr('请输入新变量名', 'Enter a variable name')}
                status={conflict ? 'error' : undefined}
              />
              {conflict && (
                <p role="alert">
                  {tr(
                    '该变量已存在，请换一个名称',
                    'This variable already exists. Choose a new name.',
                  )}
                </p>
              )}
            </div>
          ) : (
            <div>
              <h2>{tr('当前筛选', 'Current filter')}</h2>
              <p>
                {tr(
                  '保留 {0} 行，排除 {1} 行',
                  'Kept: {0} · Excluded: {1}',
                  dataRows.length,
                  (data?.length ?? 0) - dataRows.length,
                )}
              </p>
              {filterExpression && <Expression value={filterExpression} />}
            </div>
          )}
          <div>
            <label htmlFor="variable-picker">{tr('插入变量', 'Insert variable')}</label>
            <Select
              id="variable-picker"
              className="w-full"
              disabled={disabled}
              placeholder={tr('搜索变量，插入到光标处', 'Search and insert at the cursor')}
              value={null}
              showSearch={{ optionFilterProp: 'value' }}
              onChange={insert}
              options={dataCols.map(({ name: variable }) => ({ value: variable, label: variable }))}
            />
          </div>
          <div>
            <label htmlFor="formula">
              {compute
                ? tr('计算表达式', 'Calculation expression')
                : tr('筛选表达式', 'Filter expression')}
            </label>
            <textarea
              id="formula"
              rows={4}
              ref={input}
              disabled={disabled}
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={
                compute
                  ? tr('请输入计算表达式', 'Enter a formula')
                  : tr(
                      '请输入过滤表达式(留空则不过滤)',
                      'Enter a condition or leave blank to clear',
                    )
              }
            />
            {preview?.error && <p role="alert">{preview.error}</p>}
          </div>
          {random && (
            <div>
              <label htmlFor="formula-seed">{tr('随机种子', 'Random seed')}</label>
              <InputNumber
                id="formula-seed"
                className="w-full"
                value={seed}
                onChange={setSeed}
                min={0}
                max={2147483647}
                precision={0}
                disabled={disabled}
              />
            </div>
          )}
          <div className="form-actions">
            {compute ? (
              <Popconfirm
                title={tr('生成新变量', 'Create variable')}
                description={tr(
                  '将结果写入全部数据行，后续修改原变量不会同步更新',
                  'Store the result for every row. Later edits to source columns leave these values unchanged.',
                )}
                okText={tr('生成', 'Create')}
                cancelText={tr('取消', 'Cancel')}
                onConfirm={() => submit(setDisabled, apply, expression)}
                disabled={invalid}
              >
                <button type="button" className="action-button primary" disabled={invalid}>
                  {busy ? (
                    <Activity label={tr('正在生成', 'Creating')} variant="inline" />
                  ) : (
                    <>
                      <Check size={16} aria-hidden />
                      {tr('生成变量', 'Create variable')}
                    </>
                  )}
                </button>
              </Popconfirm>
            ) : (
              <>
                <button type="submit" className="action-button primary" disabled={invalid}>
                  {busy ? (
                    <Activity label={tr('正在筛选', 'Filtering')} variant="inline" />
                  ) : (
                    <>
                      <Filter size={16} aria-hidden />
                      {tr('应用筛选', 'Apply filter')}
                    </>
                  )}
                </button>
                {filterExpression && (
                  <button
                    type="button"
                    className="action-button"
                    disabled={disabled}
                    onClick={() => submit(setDisabled, apply, '')}
                  >
                    <X size={16} aria-hidden />
                    {tr('清除筛选', 'Clear filter')}
                  </button>
                )}
              </>
            )}
          </div>
        </form>
      </FormPanel>
      <div className="component-result variable-view">
        <section className="formula-guide">
          <h2>{tr('表达式预览', 'Expression preview')}</h2>
          {expression ? (
            <Expression value={expression} />
          ) : (
            <p>
              {tr(
                '输入表达式后可预览前 {0} 行',
                'Enter an expression to preview up to {0} rows.',
                sample.length,
              )}
            </p>
          )}
          {preview?.results && (
            <div className="overflow-auto">
              <table>
                <thead>
                  <tr>
                    <th>{tr('行', 'rows')}</th>
                    {preview.columns.map((c) => (
                      <th key={c.name}>{c.name}</th>
                    ))}
                    <th>
                      {compute
                        ? name.trim() || tr('计算结果', 'Result')
                        : tr('筛选结果', 'Filter result')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sample.map((row, index) => (
                    <tr key={index}>
                      <td>{index + 1}</td>
                      {preview.columns.map((c) => (
                        <td key={c.name}>{displayValue(row[c.name], tr('缺失', 'Missing'))}</td>
                      ))}
                      <td>{displayValue(preview.results[index], tr('缺失', 'Missing'))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h2>
            {compute ? tr('如何计算', 'Calculate a variable') : tr('如何筛选', 'Filter rows')}
          </h2>
          <p>
            {compute
              ? tr(
                  '返回数值或文本。引用的变量有缺失时，新值也为缺失。',
                  'Return a number or text. Missing inputs produce a missing result. ',
                )
              : tr(
                  '结果为真时保留该行。引用的变量有缺失时，该行会被排除。',
                  'Keep rows where the expression is true. Missing inputs exclude the row. ',
                )}
            {tr(
              '计算和预览均基于筛选前的数据',
              'Calculations and previews use the data before filtering.',
            )}
          </p>
          <p>
            {tr('用', 'Use')} <code>{tr(':::变量名:::', ':::column name:::')}</code>{' '}
            {tr(
              '引用一列。支持四则运算、比较、逻辑运算、三元条件和',
              'to reference a column. Use arithmetic, comparison, logical and ternary operators or',
            )}{' '}
            <code>Math</code> {tr('数学函数', 'functions.')}
          </p>
          <p>
            {tr('列统计量', 'Column statistics')} <code>min, max, mean, std, mode, q1, q2, q3</code>
          </p>
          <button
            type="button"
            className="formula-example"
            disabled={disabled}
            onClick={() => {
              setText(example)
              input.current?.focus()
            }}
          >
            <span>
              {text ? tr('替换为示例', 'Replace with example') : tr('填入示例', 'Insert example')}
            </span>
            <code>{example}</code>
          </button>
        </section>
      </div>
    </div>
  )
}

export function ComputeVar() {
  return <ExpressionEditor compute />
}
export function DataFilter() {
  const activeFilter = useData((state) => state.filterExpression)
  return <ExpressionEditor key={activeFilter} compute={false} />
}
