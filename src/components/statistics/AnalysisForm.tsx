import { Button, Form, Input, InputNumber, Select } from 'antd'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { useAnalysis, type Calculate } from '../../hooks/useAnalysis'
import { adjustmentLabels } from '../../lib/calculates/analysisOptions'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

export function AnalysisForm<T extends object>({
  calculate,
  defaults,
  children,
  note,
}: {
  calculate: Calculate<T>
  defaults?: Partial<T>
  children: ReactNode
  note?: string
}) {
  const { disabled, initialValues, onFinish, cancel } = useAnalysis<T>(calculate)
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<T>
          className="w-full"
          layout="vertical"
          disabled={disabled}
          autoComplete="off"
          initialValues={{ ...defaults, ...initialValues }}
          onFinish={onFinish}
          scrollToFirstError={{ block: 'nearest' }}
        >
          {children}
          {note && <p className="text-xs leading-5 text-[var(--muted)]">{note}</p>}
          <ReportActions onCancel={disabled ? cancel : undefined} />
        </Form>
      </div>
      <Report />
    </div>
  )
}

export function VariableField({
  name,
  label,
  kind = 'numeric',
  multiple,
  optional,
  placeholder,
  limit,
}: {
  name: string | (string | number)[]
  label: string
  kind?: 'numeric' | 'group' | 'all'
  multiple?: boolean
  optional?: boolean
  placeholder?: string
  limit?: number
}) {
  return (
    <Form.Item
      name={name}
      label={label}
      rules={optional ? [] : [{ required: true, message: '请选择' + label }]}
    >
      <VariableSelect
        kind={kind}
        allowClear
        mode={multiple ? 'multiple' : undefined}
        maxCount={limit}
        placeholder={placeholder ?? (optional ? '可选' : '请选择')}
      />
    </Form.Item>
  )
}

export function Choice({
  name,
  label,
  options,
}: {
  name: string
  label: string
  options: Record<string, string>
}) {
  return (
    <Form.Item name={name} label={label} rules={[{ required: true, message: '请选择' + label }]}>
      <Select options={Object.entries(options).map(([value, text]) => ({ value, label: text }))} />
    </Form.Item>
  )
}

export function Correction() {
  return <Choice name="correction" label="多重比较校正" options={adjustmentLabels} />
}
export function IntegerField({
  name,
  label,
  min,
  max,
  step = 1,
}: {
  name: string
  label: string
  min: number
  max: number
  step?: number
}) {
  return (
    <Form.Item
      name={name}
      label={label}
      rules={[
        { required: true, type: 'integer', min, max, message: `请输入 ${min} 至 ${max} 的整数` },
      ]}
    >
      <InputNumber className="w-full!" min={min} max={max} step={step} precision={0} />
    </Form.Item>
  )
}
export function Seed() {
  return <IntegerField name="seed" label="随机种子" min={0} max={2147483647} />
}

export function BlockList({
  factors = false,
  optional = false,
}: {
  factors?: boolean
  optional?: boolean
}) {
  const noun = factors ? '因子' : '区块'
  const form = Form.useFormInstance<{ factors: { name?: string }[] }>()
  function newFactor() {
    const names = new Set((form.getFieldsValue().factors ?? []).map((f) => f.name?.trim()))
    let i = 1
    while (names.has(`F${i}`)) i++
    return { name: `F${i}`, items: [] }
  }
  return (
    <Form.List name={factors ? 'factors' : 'blocks'}>
      {(fields, { add, remove, move }) => (
        <div className="mb-5 flex flex-col gap-2">
          {fields.map(({ name, key }, i) => (
            <div key={key} className="border border-[var(--rule)] bg-[var(--surface)] px-3 py-2">
              <div className="mb-1 flex items-center gap-1">
                <strong className="mr-auto text-sm">
                  {noun} {i + 1}
                </strong>
                {i > 0 && (
                  <Button
                    type="text"
                    aria-label={`上移${noun} ${i + 1}`}
                    icon={<ArrowUp size={15} />}
                    onClick={() => move(i, i - 1)}
                  />
                )}
                {i < fields.length - 1 && (
                  <Button
                    type="text"
                    aria-label={`下移${noun} ${i + 1}`}
                    icon={<ArrowDown size={15} />}
                    onClick={() => move(i, i + 1)}
                  />
                )}
                {(optional || fields.length > 1) && (
                  <Button
                    type="text"
                    aria-label={`删除${noun} ${i + 1}`}
                    icon={<X size={15} />}
                    onClick={() => remove(i)}
                  />
                )}
              </div>
              {factors && (
                <Form.Item
                  className="mb-2!"
                  name={[name, 'name']}
                  rules={[{ required: true, whitespace: true, message: '请填写因子名称' }]}
                >
                  <Input placeholder="因子名称" aria-label={`因子 ${i + 1} 的名称`} />
                </Form.Item>
              )}
              <Form.Item
                name={factors ? [name, 'items'] : name}
                className="mb-1!"
                rules={[
                  { required: true, type: 'array', min: 1, message: `请为该${noun}选择变量` },
                ]}
              >
                <VariableSelect
                  kind="numeric"
                  mode="multiple"
                  allowClear
                  aria-label={`${noun} ${i + 1} 的变量`}
                  placeholder={factors ? '选择所属题目' : '选择本步加入的变量'}
                />
              </Form.Item>
            </div>
          ))}
          <Button type="dashed" block onClick={() => add(factors ? newFactor() : [])}>
            添加{optional && factors ? '潜变量' : noun}
          </Button>
        </div>
      )}
    </Form.List>
  )
}
