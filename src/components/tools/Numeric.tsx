import { tx } from '../../lib/locale'
import { Field } from '../controls/Form'
import type { Rule } from '../controls/formStore'
import { NumberInput } from '../controls/Inputs'

export const positiveSD: Rule['check'] = (value) =>
  typeof value === 'number' && value <= 0 ? tx('标准差须大于 0', 'SD must be positive.') : undefined

export function independentSD(first: string | string[]): Rule['check'] {
  return (second, read) =>
    second === 0 && read(first) === 0
      ? tx('两组标准差不能同时为 0', 'At least one SD must be positive.')
      : undefined
}

export function Numeric({
  name,
  label,
  min,
  max,
  integer,
  check,
}: {
  name: string | (string | number)[]
  label: string
  min?: number
  max?: number
  integer?: boolean
  check?: Rule['check']
}) {
  return (
    <Field name={name} label={label} rules={[{ required: true, check }]}>
      <NumberInput min={min} max={max} integer={integer} hideArrows />
    </Field>
  )
}
