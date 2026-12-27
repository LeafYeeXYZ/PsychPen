import { Input, InputNumber, Popconfirm, Select } from 'antd'
import { Check, Filter, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useData } from '../../hooks/useData'
import { showProcessing, useProcessing } from '../../hooks/useProcessing'
import { useStates } from '../../hooks/useStates'
import { submit } from '../../lib/actions'
import { compileExpression } from '../../lib/calculates/expression'
import { calculate, columnValue } from '../../lib/calculates/pipeline'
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
) {
  if (!expression) return null
  try {
    const evaluate = compileExpression(expression, cols, generator(seed))
    const results = rows.map((row, index) => {
      const value = evaluate(row)
      return compute ? columnValue(value, index) : value ? '保留' : '排除'
    })
    return { columns: evaluate.columns, results }
  } catch (error) {
    return { error: error instanceof Error ? error.message : '无法解析表达式' }
  }
}

function ExpressionEditor({ compute }: { compute: boolean }) {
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
    () => previewFormula(expression, dataCols, sample, compute, chosenSeed),
    [expression, dataCols, sample, compute, chosenSeed],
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
      ? column + ' + "组"'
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
        message?.success('已生成变量「' + name.trim() + '」')
        setName('')
      } else {
        await setFilterExpression(formula, formula ? chosenSeed : 2026)
        message?.success(formula ? '已更新筛选条件' : '已清除筛选条件')
      }
    } catch (error) {
      message?.error(error instanceof Error ? error.message : '数据处理失败')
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
              <label htmlFor="column-name">新变量名</label>
              <Input
                id="column-name"
                disabled={disabled}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="请输入新变量名"
                status={conflict ? 'error' : undefined}
              />
              {conflict && <p role="alert">该变量已存在，请换一个名称</p>}
            </div>
          ) : (
            <div>
              <h2>当前筛选</h2>
              <p>
                {dataRows.length} 行保留，{(data?.length ?? 0) - dataRows.length} 行排除
              </p>
              {filterExpression && <Expression value={filterExpression} />}
            </div>
          )}
          <div>
            <label htmlFor="variable-picker">插入变量</label>
            <Select
              id="variable-picker"
              className="w-full"
              disabled={disabled}
              placeholder="搜索变量，插入到光标处"
              value={null}
              showSearch={{ optionFilterProp: 'value' }}
              onChange={insert}
              options={dataCols.map(({ name: variable }) => ({ value: variable, label: variable }))}
            />
          </div>
          <div>
            <label htmlFor="formula">{compute ? '计算' : '过滤'}表达式</label>
            <textarea
              id="formula"
              rows={4}
              ref={input}
              disabled={disabled}
              spellCheck={false}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={compute ? '请输入计算表达式' : '请输入过滤表达式(留空则不过滤)'}
            />
            {preview?.error && <p role="alert">{preview.error}</p>}
          </div>
          {random && (
            <div>
              <label htmlFor="formula-seed">随机种子</label>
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
                title="生成新变量"
                description="将结果写入全部数据行，后续修改原变量不会同步更新"
                okText="生成"
                cancelText="取消"
                onConfirm={() => submit(setDisabled, apply, expression)}
                disabled={invalid}
              >
                <button type="button" className="action-button primary" disabled={invalid}>
                  {busy ? (
                    <Activity label="正在生成" variant="inline" />
                  ) : (
                    <>
                      <Check size={16} aria-hidden />
                      生成变量
                    </>
                  )}
                </button>
              </Popconfirm>
            ) : (
              <>
                <button type="submit" className="action-button primary" disabled={invalid}>
                  {busy ? (
                    <Activity label="正在筛选" variant="inline" />
                  ) : (
                    <>
                      <Filter size={16} aria-hidden />
                      应用筛选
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
                    清除筛选
                  </button>
                )}
              </>
            )}
          </div>
        </form>
      </FormPanel>
      <div className="component-result variable-view">
        <section className="formula-guide">
          <h2>表达式预览</h2>
          {expression ? (
            <Expression value={expression} />
          ) : (
            <p>输入表达式后，在这里核对前 {sample.length} 行的结果</p>
          )}
          {preview?.results && (
            <div className="overflow-auto">
              <table>
                <thead>
                  <tr>
                    <th>行</th>
                    {preview.columns.map((c) => (
                      <th key={c.name}>{c.name}</th>
                    ))}
                    <th>{compute ? name.trim() || '计算结果' : '筛选结果'}</th>
                  </tr>
                </thead>
                <tbody>
                  {sample.map((row, index) => (
                    <tr key={index}>
                      <td>{index + 1}</td>
                      {preview.columns.map((c) => (
                        <td key={c.name}>{displayValue(row[c.name], '缺失')}</td>
                      ))}
                      <td>{displayValue(preview.results[index], '缺失')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h2>{compute ? '如何计算' : '如何筛选'}</h2>
          <p>
            {compute
              ? '返回数值或文本。引用的变量有缺失时，新值也为缺失。'
              : '结果为真时保留该行。引用的变量有缺失时，该行会被排除。'}
            计算和预览均基于筛选前的完整数据
          </p>
          <p>
            用 <code>:::变量名:::</code> 引用一列。支持四则运算、比较、逻辑运算、三元条件和{' '}
            <code>Math</code> 数学函数
          </p>
          <p>
            可用的列统计量有 <code>min</code>、<code>max</code>、<code>mean</code>、<code>std</code>
            、<code>mode</code> 和 <code>q1</code> 至 <code>q3</code>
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
            <span>{text ? '替换为示例' : '填入示例'}</span>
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
