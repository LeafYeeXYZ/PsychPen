import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'

import { changeAt, fieldKey, FormStore, pathOf, type Name, type Rule } from './formStore'

interface FormState {
  store: FormStore
  disabled: boolean
  change: (name: Name, value: unknown) => void
}
const Current = createContext<FormState | null>(null)
const List = createContext<string | undefined>(undefined)

export function useForm<T extends object>(initial?: Partial<T>) {
  return useState(() => new FormStore<T>(initial))[0]
}

function useCurrent() {
  const state = useContext(Current)
  if (!state) throw new Error('Field requires a form.')
  return state
}

export function useFormStore() {
  return useCurrent().store
}

export function useFormDisabled() {
  return useContext(Current)?.disabled ?? false
}

export function useWatch<T extends object, K extends keyof T & string>(
  name: K,
  form: FormStore<T>,
): T[K] | undefined
export function useWatch<T = unknown>(name: Name, form?: FormStore, fallback?: T): T | undefined
export function useWatch(name: Name, form?: FormStore, fallback?: unknown) {
  const current = useContext(Current)
  const store = form ?? current?.store
  if (!store) throw new Error('Missing form for watched field.')
  return useSyncExternalStore(store.subscribe, () => store.read(name)) ?? fallback
}

export function Watch({
  name,
  children,
}: {
  name: string
  children: (value: unknown) => ReactNode
}) {
  return children(useWatch(name))
}

// Keep temporary builder controls out of the parent form's validation and saved settings.
export function DraftFields({ store, children }: { store: FormStore; children: ReactNode }) {
  const disabled = useFormDisabled()
  function change(name: Name, value: unknown) {
    if (!disabled) store.setFieldValue(name, value)
  }
  return <Current value={{ store, disabled, change }}>{children}</Current>
}

type FormProps<T extends object> = {
  children: ReactNode
  form?: FormStore<T>
  initialValues?: Partial<T>
  disabled?: boolean
  onFinish: (values: T) => void
  onValuesChange?: (changes: Partial<T>) => void
}

export function Form<T extends object>({
  children,
  form,
  initialValues,
  disabled = false,
  onFinish,
  onValuesChange,
}: FormProps<T>) {
  const [store] = useState(() => form ?? new FormStore<T>(initialValues))
  function change(name: Name, value: unknown) {
    if (disabled) return
    store.setFieldValue(name, value)
    onValuesChange?.(changeAt(name, value))
  }
  return (
    <Current value={{ store, disabled, change }}>
      <form
        className="workspace-form"
        autoComplete="off"
        noValidate
        aria-busy={disabled}
        onSubmit={(event) => {
          event.preventDefault()
          if (disabled) return
          const element = event.currentTarget
          const values = store.validate()
          if (values) onFinish(values)
          else
            queueMicrotask(() => {
              const first = element.querySelector<HTMLElement>('[aria-invalid="true"]')
              if (!first) return
              const input = first.querySelector<HTMLElement>('input,select,textarea') ?? first
              for (
                let parent = input.parentElement;
                parent && parent !== element;
                parent = parent.parentElement
              )
                if (parent instanceof HTMLDetailsElement) parent.open = true
              input.focus({ preventScroll: true })
              input.scrollIntoView({ block: 'nearest' })
            })
        }}
      >
        {children}
      </form>
    </Current>
  )
}

type Binding = {
  id: string
  name: string
  key: string
  value: unknown
  update: (value: unknown) => void
  required: boolean
  invalid: boolean
  labelId?: string
  describedBy?: string
}
const Control = createContext<Binding | null>(null)
export function useControl() {
  const field = useContext(Control)
  const state = useContext(Current)
  const disabled = state?.disabled ?? false
  const attributes = field
    ? {
        id: field.id,
        name: field.name,
        'aria-required': field.required || undefined,
        'aria-invalid': field.invalid || undefined,
        'aria-describedby': field.describedBy,
      }
    : {}
  return { field, attributes, disabled, store: state?.store }
}

function useRegistration(name: Name, rules: readonly Rule[], clear: boolean) {
  const { store } = useCurrent()
  const key = fieldKey(name)
  useLayoutEffect(() => {
    store.register(key, { name, rules })
  })
  useLayoutEffect(() => () => store.unregister(key, clear), [store, key, clear])
  return useSyncExternalStore(store.subscribe, () => store.error(key))
}

type FieldProps = {
  name?: Name
  label?: ReactNode
  children: ReactNode
  rules?: readonly Rule[]
  compact?: boolean
  extra?: ReactNode
  className?: string
  clearOnUnmount?: boolean
}

export function Field({ name, ...props }: FieldProps) {
  if (name === undefined)
    return (
      <fieldset className={`form-field ${props.className ?? ''}`}>
        {props.label && <legend>{props.label}</legend>}
        {props.children}
        {props.extra && <small className="field-help">{props.extra}</small>}
      </fieldset>
    )
  return <BoundField {...props} name={name} />
}

function BoundField({
  name,
  label,
  children,
  rules = [],
  compact,
  extra,
  className = '',
  clearOnUnmount = false,
}: FieldProps & { name: Name }) {
  const { change } = useCurrent()
  const list = useContext(List)
  const path = list === undefined ? pathOf(name) : [list, ...pathOf(name)]
  const value = useWatch(path)
  const id = useId()
  const issue = useRegistration(path, rules, clearOnUnmount)
  const required = rules.some((rule) => rule.required)
  const describedBy =
    [issue && id + '-error', extra && id + '-hint'].filter(Boolean).join(' ') || undefined
  return (
    <div className={`form-field${compact ? ' compact-field' : ''} ${className}`}>
      {label && (
        <label className="field-label" id={id + '-label'} htmlFor={id}>
          {required && <span aria-hidden="true">*</span>}
          {label}
        </label>
      )}
      <Control
        value={{
          id,
          key: fieldKey(path),
          name: path.join('.'),
          value,
          update: (v) => change(path, v),
          required,
          invalid: !!issue,
          labelId: label ? id + '-label' : undefined,
          describedBy,
        }}
      >
        {children}
      </Control>
      {issue && (
        <div className="field-error" role="alert" id={id + '-error'}>
          {issue}
        </div>
      )}
      {extra && (
        <small className="field-help" id={id + '-hint'}>
          {extra}
        </small>
      )}
    </div>
  )
}

type Row = { name: number; key: string }
type Actions = {
  add: (value: unknown) => void
  remove: (index: number) => void
  move: (from: number, to: number) => void
}

export function FieldList({
  name,
  children,
}: {
  name: string
  children: (fields: Row[], actions: Actions) => ReactNode
}) {
  const { change } = useCurrent()
  const values = useWatch<unknown[]>(name) ?? []
  useRegistration(name, [], false)
  const [keys, setKeys] = useState<string[]>([])
  // A programmatic refill can add rows after a deletion or reorder.
  const [revision, setRevision] = useState(0)
  const rows = values.map((_, index) => ({
    name: index,
    key: keys[index] ?? `${revision}-${index}`,
  }))
  const edit = (from: number, to?: number, value?: unknown) => {
    const changed = [...values]
    const ids = rows.map((row) => row.key)
    const insert = from === -1
    const key = insert ? `new-${revision}` : ids.splice(from, 1)[0]
    setRevision(revision + 1)
    const item = insert ? value : changed.splice(from, 1)[0]
    if (to !== undefined) {
      ids.splice(to, 0, key)
      changed.splice(to, 0, item)
    }
    setKeys(ids)
    change(name, changed)
  }
  return (
    <List value={name}>
      {children(rows, {
        add: (value) => edit(-1, values.length, value),
        remove: (from) => edit(from),
        move: (from, to) => edit(from, to),
      })}
    </List>
  )
}
