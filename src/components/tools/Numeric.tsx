import { Field } from '../controls/Form'
import { NumberInput } from '../controls/Inputs'

export function Numeric({
  name,
  label,
  min,
  max,
  integer,
}: {
  name: string | (string | number)[]
  label: string
  min?: number
  max?: number
  integer?: boolean
}) {
  return (
    <Field name={name} label={label} rules={[{ required: true }]}>
      <NumberInput min={min} max={max} integer={integer} hideArrows />
    </Field>
  )
}
