import { tx } from '../../lib/locale'

type Key = string | number
export type Name = Key | readonly Key[]
export type ReadField = (name: Name) => unknown

export interface Rule {
  required?: boolean
  whitespace?: boolean
  type?: 'integer' | 'number' | 'array'
  min?: number
  max?: number
  len?: number
  message?: string
  check?: (value: unknown, read: ReadField) => string | undefined
}

export function differentFrom(names: string[], message: string): Rule {
  return {
    check: (value, read) => {
      const selected = Array.isArray(value) ? value : [value]
      for (const name of names) {
        const other = read(name)
        if (
          Array.isArray(other) ? other.some((v) => selected.includes(v)) : selected.includes(other)
        )
          return message
      }
    },
  }
}

export const pathOf = (name: Name): readonly Key[] => (typeof name === 'object' ? name : [name])
export const fieldKey = (name: Name) => JSON.stringify(pathOf(name))

function hasKey(value: unknown, key: Key): value is Record<Key, unknown> {
  return value != null && typeof value === 'object' && Object.hasOwn(value, key)
}

function getAt(data: unknown, name: Name): unknown {
  let value = data
  for (const key of pathOf(name)) {
    if (!hasKey(value, key)) return undefined
    value = value[key]
  }
  return value
}

// Copy only the changed branch. Snapshots held by drafts and submitted reports
// must not change when the next field is edited.
function put(data: unknown, path: readonly Key[], value: unknown): object {
  const [key, ...rest] = path
  const item = rest.length ? put(getAt(data, key), rest, value) : value
  if (typeof key === 'number') {
    const items: unknown[] = Array.isArray(data) ? [...data] : []
    items[key] = item
    return items
  }
  return { ...(typeof data === 'object' ? data : {}), [key]: item }
}

export function changeAt(name: Name, value: unknown) {
  return put({}, pathOf(name), value)
}

function validate(value: unknown, rules: readonly Rule[], read: ReadField) {
  for (const rule of rules) {
    const missing =
      value == null ||
      value === '' ||
      (rule.whitespace && typeof value === 'string' && !value.trim()) ||
      (Array.isArray(value) && value.length === 0)
    if (missing) {
      if (rule.required) return rule.message ?? tx('请填写此项', 'Complete this field.')
      continue
    }
    const size = Array.isArray(value) ? value.length : typeof value === 'number' ? value : undefined
    if (
      (rule.type === 'array' && !Array.isArray(value)) ||
      (rule.type === 'number' && !Number.isFinite(value)) ||
      (rule.type === 'integer' && !Number.isInteger(value)) ||
      (rule.min !== undefined && (size === undefined || size < rule.min)) ||
      (rule.max !== undefined && (size === undefined || size > rule.max)) ||
      (rule.len !== undefined && size !== rule.len)
    )
      return rule.message ?? tx('请核对取值', 'Check this value.')
    const issue = rule.check?.(value, read)
    if (issue) return issue
  }
}

interface FieldSpec {
  name: Name
  rules: readonly Rule[]
}

export class FormStore<T extends object = object> {
  private values: object
  private readonly initial: Partial<T>
  private readonly numbers = new Map<string, Rule>()
  private readonly fields = new Map<string, FieldSpec>()
  private readonly listeners = new Set<() => void>()
  private readonly errors = new Map<string, string>()

  constructor(values: Partial<T> = {}) {
    this.initial = values
    this.values = values
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private emit() {
    for (const update of this.listeners) update()
  }
  numeric(key: string, rule: Rule) {
    this.numbers.set(key, rule)
    return () => {
      this.numbers.delete(key)
    }
  }
  private issue(key: string, field: FieldSpec) {
    const value = this.read(field.name)
    const constraints = this.numbers.get(key)
    return (
      validate(value, field.rules, this.read) ??
      (constraints && validate(value, [constraints], this.read))
    )
  }
  register(key: string, spec: FieldSpec) {
    this.fields.set(key, spec)
  }
  unregister(key: string, clear: boolean) {
    const field = this.fields.get(key)
    this.fields.delete(key)
    this.errors.delete(key)
    if (clear && field) {
      // A replacement field with the same name may mount in this commit.
      queueMicrotask(() => {
        if (this.fields.has(key) || !this.listeners.size) return
        this.setFieldValue(field.name, getAt(this.initial, field.name))
      })
    }
  }
  read: ReadField = (name) => getAt(this.values, name)
  snapshot(): Partial<T> {
    return this.values
  }
  error(key: string) {
    return this.errors.get(key)
  }
  setError(name: Name, issue: string) {
    this.errors.set(fieldKey(name), issue)
    this.emit()
  }
  private recheck() {
    for (const key of this.errors.keys()) {
      const field = this.fields.get(key)
      const issue = field && this.issue(key, field)
      if (issue) this.errors.set(key, issue)
      else this.errors.delete(key)
    }
    this.emit()
  }
  setFieldValue(name: Name, value: unknown) {
    if (Object.is(this.read(name), value)) return
    this.values = put(this.values, pathOf(name), value)
    this.recheck()
  }
  setFieldsValue(values: Partial<T>) {
    this.values = { ...this.values, ...values }
    this.recheck()
  }

  // A draft retains hidden choices. Only mounted fields participate in validation
  // and submission, including fields inside collapsed plot settings.
  validate(): T | undefined {
    let output: object = {}
    this.errors.clear()
    for (const [key, field] of this.fields) {
      const { name } = field
      const value = this.read(name)
      const issue = this.issue(key, field)
      if (issue) this.errors.set(key, issue)
      if (value !== undefined) output = put(output, pathOf(name), value)
    }
    this.emit()
    if (this.errors.size) return
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only active, validated fields form the submission type.
    return output as T
  }
  requireValues(): T {
    const values = this.validate()
    if (!values) throw new Error(this.errors.values().next().value)
    return values
  }
}
