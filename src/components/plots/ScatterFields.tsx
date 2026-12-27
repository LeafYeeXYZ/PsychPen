import { Form, Input, InputNumber, Select, Space } from 'antd'
import type { ReactNode } from 'react'

import { useData } from '../../hooks/useData'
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
  const cols = useData((s) => s.dataCols)
  return (
    <Select
      {...props}
      className="w-full"
      showSearch={{ optionFilterProp: 'value' }}
      options={[
        { label: '标准正态分布', value: normalAxis },
        ...cols
          .filter((col) => col.type === '等距或等比数据')
          .map((col) => ({ label: col.name, value: col.name })),
      ]}
    />
  )
}

export function AxisFields({ kind }: { kind: keyof typeof dotSizes | 'bar3D' }) {
  const axes = kind === 'spatial' || kind === 'bar3D' ? ['x', 'y', 'z'] : ['x', 'y']
  return (
    <>
      {axes.map((axis) => {
        const axisName = axis.toUpperCase() + ' 轴'
        const category = kind === 'bar3D' && axis !== 'z'
        const qualifier = kind === 'bar3D' ? (category ? '(分类)' : '(数据)') : ''
        const title = axisName + qualifier + '变量'
        const prompt = '请选择' + axisName + '变量'
        return (
          <Form.Item key={axis} label={title + '及其标签'}>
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
                        return Promise.reject('请选择不同的变量')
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
                  aria-label={axisName + '标签'}
                  className="w-max"
                  placeholder="标签默认为变量名"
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
  return (
    <>
      <AxisFields kind={kind} />
      {children}
      <Form.Item
        name="dotSize"
        label="自定义点大小"
        rules={[{ required: true, message: '请输入点大小' }]}
      >
        <InputNumber
          mode="spinner"
          className="w-full!"
          placeholder={'默认' + dotSizes[kind]}
          min={1}
          step={1}
        />
      </Form.Item>
    </>
  )
}
