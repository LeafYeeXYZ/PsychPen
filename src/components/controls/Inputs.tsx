import { Eye, EyeOff, X } from 'lucide-react'
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'

import { useText } from '../../hooks/useLanguage'
import { useControl } from './Form'

type TextProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'ref'> & {
  value?: string
  type?: 'text' | 'password' | 'color'
  allowClear?: boolean
  onPressEnter?: () => void
}

export function Input({
  type = 'text',
  value,
  onChange,
  disabled,
  className = '',
  allowClear,
  onPressEnter,
  ...props
}: TextProps) {
  const tr = useText()
  const control = useControl()
  const { field, attributes } = control
  const [reveal, setReveal] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const current = typeof field?.value === 'string' ? field.value : (value ?? '')
  const password = type === 'password'
  const inactive = disabled || control.disabled
  const editor = (
    <input
      {...props}
      {...attributes}
      ref={input}
      className={type === 'color' ? className : `text-control ${className}`}
      type={password && reveal ? 'text' : type}
      value={current}
      disabled={inactive}
      onChange={(event) => {
        field?.update(event.currentTarget.value)
        onChange?.(event)
      }}
      onKeyDown={(event) => {
        props.onKeyDown?.(event)
        if (
          onPressEnter &&
          event.key === 'Enter' &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== 229
        ) {
          event.preventDefault()
          onPressEnter()
        }
      }}
    />
  )
  if (!password && !allowClear) return editor
  return (
    <div className="text-with-button">
      {editor}
      {password && (
        <button
          type="button"
          disabled={inactive}
          aria-label={reveal ? tr('隐藏密钥', 'Hide API key') : tr('显示密钥', 'Show API key')}
          onClick={() => setReveal(!reveal)}
        >
          {reveal ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      )}
      {allowClear && current && (
        <button
          type="button"
          disabled={inactive}
          aria-label={tr('清空', 'Clear')}
          onClick={() => {
            field?.update('')
            input.current?.focus()
          }}
        >
          <X size={15} aria-hidden />
        </button>
      )}
    </div>
  )
}

export function TextArea(props: ComponentProps<'textarea'>) {
  const { field, attributes, disabled } = useControl()
  return (
    <textarea
      {...props}
      {...attributes}
      className="text-control"
      value={typeof field?.value === 'string' ? field.value : ''}
      disabled={disabled}
      onChange={(event) => field?.update(event.currentTarget.value)}
    />
  )
}

type NumberProps = Pick<
  ComponentProps<'input'>,
  'aria-label' | 'disabled' | 'className' | 'placeholder' | 'id'
> & {
  value?: number | null
  onChange?: (value: number | null) => void
  integer?: boolean
  min?: number
  max?: number
  step?: number
  hideArrows?: boolean
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  integer,
  step,
  hideArrows,
  className = '',
  disabled,
  ...props
}: NumberProps) {
  const tr = useText()
  const { field, attributes, store, disabled: busy } = useControl()
  const key = field?.key
  const current = field ? field.value : value
  useLayoutEffect(() => {
    if (!key || !store) return
    const kind = integer ? tr('整数', 'an integer') : tr('数值', 'a number')
    const message =
      min !== undefined && max !== undefined
        ? tr('请输入 {0} 至 {1} 的{2}', 'Enter {2} between {0} and {1}.', min, max, kind)
        : min !== undefined
          ? tr('请输入不小于 {0} 的{1}', 'Enter {1} greater than or equal to {0}.', min, kind)
          : max !== undefined
            ? tr('请输入不大于 {0} 的{1}', 'Enter {1} less than or equal to {0}.', max, kind)
            : tr('请输入有效的{0}', 'Enter {0}.', kind)
    return store.numeric(key, { type: integer ? 'integer' : 'number', min, max, message })
  }, [integer, min, max, store, key, tr])

  return (
    <input
      {...props}
      {...attributes}
      className={`text-control ${hideArrows ? 'no-arrows' : ''} ${className}`}
      type="number"
      min={min}
      max={max}
      step={step ?? (integer ? 1 : 'any')}
      value={typeof current === 'number' && Number.isFinite(current) ? current : ''}
      disabled={busy || disabled}
      onChange={(event) => {
        const raw = event.currentTarget
        const number = raw.valueAsNumber
        const valid = Number.isFinite(number)
        field?.update(valid || raw.validity.badInput ? number : undefined)
        onChange?.(valid ? number : null)
      }}
      onBlur={(event) => {
        if (field || !onChange) return
        const n = event.currentTarget.valueAsNumber
        if (!Number.isFinite(n)) return
        const clean = Math.max(
          min ?? -Infinity,
          Math.min(max ?? Infinity, integer ? Math.round(n) : n),
        )
        if (n !== clean) onChange(clean)
      }}
    />
  )
}

export function Checkbox({
  checked,
  children,
  onChange,
}: Pick<ComponentProps<'input'>, 'checked' | 'children' | 'onChange'>) {
  const { field, attributes, disabled } = useControl()
  return (
    <label className="check-control">
      <input
        {...attributes}
        type="checkbox"
        checked={Boolean(field ? field.value : checked)}
        disabled={disabled}
        onChange={(event) => {
          field?.update(event.currentTarget.checked)
          onChange?.(event)
        }}
      />
      <span>{children}</span>
    </label>
  )
}

export function Switch({
  checked,
  onChange,
  ...props
}: {
  'aria-label': string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <input
      {...props}
      type="checkbox"
      role="switch"
      aria-checked={checked}
      className="toggle-control"
      checked={checked}
      onChange={(event) => onChange(event.currentTarget.checked)}
    />
  )
}

export function RadioGroup<T extends string | boolean>({
  options,
  value,
  onChange,
  'aria-label': label,
}: {
  options: { value: T; label: ReactNode }[]
  value?: T
  onChange?: (choice: T) => void
  'aria-label'?: string
}) {
  const { field, attributes, disabled } = useControl()
  const group = useId()
  const current = field ? field.value : value
  return (
    <div
      className="radio-control"
      role="radiogroup"
      aria-label={label}
      aria-labelledby={label ? undefined : field?.labelId}
      aria-required={attributes['aria-required']}
      aria-invalid={attributes['aria-invalid']}
      aria-describedby={attributes['aria-describedby']}
    >
      {options.map((choice, i) => (
        <label key={String(choice.value)}>
          <input
            type="radio"
            name={group}
            id={i === 0 ? field?.id : undefined}
            value={String(choice.value)}
            checked={current === choice.value}
            disabled={disabled}
            onChange={() => {
              field?.update(choice.value)
              onChange?.(choice.value)
            }}
          />
          <span>{choice.label}</span>
        </label>
      ))}
    </div>
  )
}
