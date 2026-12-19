import { InputNumber } from 'antd'
import { useState } from 'react'

import {
  criticalValues,
  distributions,
  probability,
  type Distribution,
} from '../../lib/calculates/conversion'

function format(value: number) {
  if (value === Infinity) return '+∞'
  if (value === -Infinity) return '−∞'
  if (!Number.isFinite(value)) return '—'
  if (value !== 0 && Math.abs(value) < 1e-6) return value.toExponential(4)
  return value.toFixed(6)
}

function ConversionRow({
  distribution,
  inverse,
}: {
  distribution: Distribution
  inverse: boolean
}) {
  const { id, symbol, tail, name, degrees } = distribution
  const initial = inverse ? (id === 'z' ? 0.5 : 0.05) : degrees === 2 || id === 'chi' ? 1 : 0
  const [value, setValue] = useState<number | null>(initial)
  const [df1, setDf1] = useState<number | null>(degrees === 2 ? 1 : id === 'chi' ? 5 : 30)
  const [df2, setDf2] = useState<number | null>(30)
  const min = inverse || symbol === 'χ²' || symbol === 'F' ? 0 : undefined
  const valid =
    value !== null &&
    (min === undefined || value >= min) &&
    (!inverse || value <= 1) &&
    df1 !== null &&
    df1 >= 1 &&
    df2 !== null &&
    df2 >= 1
  const result = !valid
    ? '—'
    : inverse
      ? criticalValues(id, value, df1, df2).map(format).join('，')
      : format(probability(id, value, df1, df2))
  const field = (inverse ? 'p' : 's') + '-' + id
  return (
    <div className="conversion-row">
      <div className="conversion-heading">
        <h3>
          {name} · {tail}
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
          onChange={setValue}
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
              onChange={setDf1}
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
              onChange={setDf2}
              controls={false}
            />
          </>
        )}
      </div>
    </div>
  )
}

export function StatisticToPvalue() {
  return (
    <div className="conversion">
      {[false, true].map((inverse) => (
        <section key={String(inverse)} className="conversion-panel">
          <h2>{inverse ? 'P 值转统计量' : '统计量转 P 值'}</h2>
          {distributions.map((distribution) => (
            <ConversionRow key={distribution.id} distribution={distribution} inverse={inverse} />
          ))}
        </section>
      ))}
    </div>
  )
}
