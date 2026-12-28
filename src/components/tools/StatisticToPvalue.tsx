import { InputNumber } from 'antd'
import { useEffect, useRef } from 'react'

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
      className={
        target
          ? 'conversion-row scroll-m-2 outline outline-offset-4 outline-[var(--accent)]'
          : 'conversion-row'
      }
    >
      <div className="conversion-heading">
        <h3>
          {tr(name, distribution.nameEn)} · {tr(tail, distribution.tailEn)}
        </h3>
        <output htmlFor={field}>
          {inverse ? symbol : 'p'} = {result}
        </output>
      </div>
      <div className="conversion-inputs">
        <label htmlFor={field}>{inverse ? 'p' : symbol}</label>
        <InputNumber
          id={field}
          value={value}
          min={min}
          max={inverse ? 1 : undefined}
          onChange={(v) => update({ value: v })}
          step={0.01}
          controls={false}
        />
        {degrees > 0 && (
          <>
            <label htmlFor={field + '-df1'}>{degrees === 2 ? 'df₁' : 'df'}</label>
            <InputNumber
              id={field + '-df1'}
              value={df1}
              min={1}
              onChange={(v) => update({ df1: v })}
              controls={false}
            />
          </>
        )}
        {degrees === 2 && (
          <>
            <label htmlFor={field + '-df2'}>df₂</label>
            <InputNumber
              id={field + '-df2'}
              value={df2}
              min={1}
              onChange={(v) => update({ df2: v })}
              controls={false}
            />
          </>
        )}
      </div>
    </div>
  )
}

export function StatisticToPvalue() {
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
