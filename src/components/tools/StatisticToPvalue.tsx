import { useEffect, useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { setConversion, useUtility } from '../../hooks/useUtility'
import {
  conversionField,
  conversionMinimum,
  conversionResult,
  distributions,
  type Distribution,
  type ConversionInput,
} from '../../lib/calculates/conversion'
import { NumberInput, RadioGroup } from '../controls/Inputs'
import { Probability } from './Probability'

import '../../styles/probability.css'

function ConversionRow({
  distribution,
  inverse,
}: {
  distribution: Distribution
  inverse: boolean
}) {
  const tr = useText()
  const { id, symbol, tail, name, degrees } = distribution
  const initial = inverse ? (id === 'z' ? 0.5 : 0.05) : degrees === 2 || id === 'chi' ? 1 : 0
  const field = conversionField(distribution, inverse)
  const inputs = useUtility((s) => s.inputs[field]) ?? {
    value: initial,
    df1: degrees === 2 ? 1 : id === 'chi' ? 5 : 30,
    df2: 30,
  }
  const { value, df1, df2 } = inputs
  const min = conversionMinimum(distribution, inverse)
  const result = conversionResult(distribution, inverse, inputs) ?? '—'
  const target = useUtility((s) => (s.target?.field === field ? s.target : undefined))
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (target) row.current?.scrollIntoView({ block: 'nearest' })
  }, [target])
  function update(changes: Partial<ConversionInput>) {
    setConversion(field, { ...inputs, ...changes })
  }
  return (
    <div
      ref={row}
      role="group"
      aria-labelledby={field + '-label'}
      className={
        target
          ? 'conversion-row scroll-m-2 outline outline-offset-4 outline-[var(--accent)]'
          : 'conversion-row'
      }
    >
      <div className="conversion-heading">
        <h3 id={field + '-label'}>
          {tr(name, distribution.nameEn)} · {tr(tail, distribution.tailEn)}
        </h3>
        <output htmlFor={field}>
          {inverse ? symbol : 'p'} = {result}
        </output>
      </div>
      <div className="conversion-inputs">
        <label htmlFor={field}>{inverse ? 'p' : symbol}</label>
        <NumberInput
          id={field}
          value={value}
          min={min}
          max={inverse ? 1 : undefined}
          onChange={(v) => update({ value: v })}
          step={0.01}
          hideArrows
        />
        {degrees > 0 && (
          <>
            <label htmlFor={field + '-df1'}>{degrees === 2 ? 'df₁' : 'df'}</label>
            <NumberInput
              id={field + '-df1'}
              value={df1}
              min={1}
              onChange={(v) => update({ df1: v })}
              hideArrows
            />
          </>
        )}
        {degrees === 2 && (
          <>
            <label htmlFor={field + '-df2'}>df₂</label>
            <NumberInput
              id={field + '-df2'}
              value={df2}
              min={1}
              onChange={(v) => update({ df2: v })}
              hideArrows
            />
          </>
        )}
      </div>
      {result === '—' && (
        <p role="alert">
          {value === null || df1 === null || df2 === null
            ? tr('请补全输入。', 'Complete all fields.')
            : df1 < 1 || df2 < 1
              ? tr('自由度至少为 1。', 'Use at least 1 degree of freedom.')
              : inverse
                ? tr('p 值须在 0 至 1 之间。', 'Enter a p-value from 0 to 1.')
                : min === 0 && value < 0
                  ? tr('统计量不能为负。', 'Enter a nonnegative statistic.')
                  : tr('输入超出可计算范围。', 'The input is outside the supported range.')}
        </p>
      )}
    </div>
  )
}

function ConversionTable() {
  const tr = useText()

  return (
    <div className="conversion">
      {[false, true].map((inverse) => (
        <section key={String(inverse)} className="conversion-panel">
          <h2>
            {inverse
              ? tr('P 值转统计量', 'P value to statistic')
              : tr('统计量转 P 值', 'Statistic to p value')}
          </h2>
          {distributions.map((distribution) => (
            <ConversionRow key={distribution.id} distribution={distribution} inverse={inverse} />
          ))}
        </section>
      ))}
    </div>
  )
}

export function StatisticToPvalue() {
  const tr = useText()
  const target = useUtility((s) => s.target)
  const explorer = useUtility((s) => s.explorer)
  const [view, setView] = useState({ table: !!target, explorer })
  const table = view.explorer === explorer && view.table
  if (target && !table) setView({ table: true, explorer })
  return (
    <div className="probability-tool">
      <div className="probability-switch">
        <RadioGroup
          aria-label={tr('换算方式', 'Conversion mode')}
          options={[
            { value: false, label: tr('概率分布图', 'Distribution plot') },
            { value: true, label: tr('统计量与 p 值换算', 'Statistics and p-values') },
          ]}
          value={table}
          onChange={(choice) => {
            useUtility.setState({ target: undefined })
            setView({ table: choice, explorer })
          }}
        />
      </div>
      {table ? <ConversionTable /> : <Probability />}
    </div>
  )
}
