import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { ReactNode } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { normalAxis } from '../../lib/plots/options'
import { VariableSelect } from '../widgets/VariableSelect'

export type ScatterOptions = {
  xVar: string
  yVar: string
  xLabel?: string
  yLabel?: string
  dotSize: number
}
export const dotSizes = { scatter: 10, spatial: 8, qq: 10 }

function QuantileSelect(props: React.ComponentProps<typeof Select>) {
  const tr = useText()

  const cols = useData((s) => s.dataCols)
  return (
    <Select
      {...props}
      className="w-full"
      showSearch={{ optionFilterProp: 'value' }}
      options={[
        { label: tr('标准正态分布', 'Standard normal'), value: normalAxis },
        ...cols
          .filter((col) => col.type === '等距或等比数据')
          .map((col) => ({ label: col.name, value: col.name })),
      ]}
    />
  )
}

export function AxisFields({ kind }: { kind: keyof typeof dotSizes | 'bar3D' }) {
  const tr = useText()

  const axes = kind === 'spatial' || kind === 'bar3D' ? ['x', 'y', 'z'] : ['x', 'y']
  return (
    <>
      {axes.map((axis) => {
        const axisName = tr('{0} 轴', '{0}-axis', axis.toUpperCase())
        const category = kind === 'bar3D' && axis !== 'z'
        const qualifier =
          kind === 'bar3D'
            ? category
              ? tr('(分类)', ' (categorical)')
              : tr('(数据)', ' (numeric)')
            : ''
        const title = tr('{0}变量', '{0} variable', axisName + qualifier)
        const prompt = tr('请选择{0}变量', 'Choose a variable for the {0}', axisName)
        return (
          <Form.Item key={axis} label={tr('{0}及其标签', '{0} and label', title)}>
            <Space.Compact className="w-full">
              <Form.Item
                name={axis + 'Var'}
                noStyle
                rules={[
                  { required: true, message: prompt },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (
                        value &&
                        axes.some(
                          (other) => other !== axis && getFieldValue(other + 'Var') === value,
                        )
                      )
                        return Promise.reject(tr('请选择不同的变量', 'Select different variables.'))
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                {kind === 'qq' ? (
                  <QuantileSelect aria-label={title} placeholder={prompt} />
                ) : (
                  <VariableSelect
                    aria-label={title}
                    placeholder={prompt}
                    kind={category ? 'group' : 'numeric'}
                  />
                )}
              </Form.Item>
              <Form.Item name={axis + 'Label'} noStyle>
                <Input
                  aria-label={tr('{0}标签', '{0} label', axisName)}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Defaults to the variable name')}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
        )
      })}
    </>
  )
}

export function ScatterFields({
  kind,
  children,
}: {
  kind: keyof typeof dotSizes
  children?: ReactNode
}) {
  const tr = useText()

  return (
    <>
      <AxisFields kind={kind} />
      {children}
      <Form.Item
        name="dotSize"
        label={tr('自定义点大小', 'Point size')}
        rules={[{ required: true, message: tr('请输入点大小', 'Enter a point size') }]}
      >
        <InputNumber
          mode="spinner"
          className="w-full!"
          placeholder={tr('默认{0}', 'Default: {0}', dotSizes[kind])}
          min={1}
          step={1}
        />
      </Form.Item>
    </>
  )
}
