import type { ReactNode } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { defaultDotSize, normalAxis } from '../../lib/plots/options'
import { Field } from '../controls/Form'
import { differentFrom } from '../controls/formStore'
import { Input, NumberInput } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { VariableSelect } from '../widgets/VariableSelect'

type PlotKind = 'scatter' | 'qq'

function QuantileSelect(props: React.ComponentProps<typeof Select>) {
  const tr = useText()

  const cols = useData((s) => s.dataCols)
  return (
    <Select
      {...props}
      className="w-full"
      searchable
      options={[
        { label: tr('标准正态分布', 'Standard normal'), value: normalAxis },
        ...cols
          .filter((col) => col.type === '等距或等比数据')
          .map((col) => ({ label: col.name, value: col.name })),
      ]}
    />
  )
}

function AxisFields({ kind }: { kind: PlotKind }) {
  const tr = useText()

  const axes = ['x', 'y']
  return (
    <>
      {axes.map((axis) => {
        const axisName = tr('{0} 轴', '{0}-axis', axis.toUpperCase())
        const title = tr('{0}变量', '{0} variable', axisName)
        const prompt = tr('请选择{0} 轴变量', 'Select {0}', axis.toUpperCase())
        return (
          <Field key={axis} label={tr('{0}及其标签', '{0} and label', title)}>
            <div className="field-row">
              <Field
                name={axis + 'Var'}
                compact
                rules={[
                  { required: true, message: prompt },
                  differentFrom(
                    [axis === 'x' ? 'yVar' : 'xVar'],
                    tr('请选择不同的变量', 'Select different variables.'),
                  ),
                ]}
              >
                {kind === 'qq' ? (
                  <QuantileSelect aria-label={title} placeholder={prompt} />
                ) : (
                  <VariableSelect aria-label={title} placeholder={prompt} kind="numeric" />
                )}
              </Field>
              <Field name={axis + 'Label'} compact>
                <Input
                  aria-label={tr('{0}标签', '{0} label', axisName)}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Name')}
                />
              </Field>
            </div>
          </Field>
        )
      })}
    </>
  )
}

export function ScatterFields({ kind, children }: { kind: PlotKind; children?: ReactNode }) {
  const tr = useText()

  return (
    <>
      <AxisFields kind={kind} />
      {children}
      <Field
        name="dotSize"
        label={tr('自定义点大小', 'Point size')}
        rules={[{ required: true, message: tr('请输入点大小', 'Enter a point size') }]}
      >
        <NumberInput
          className="w-full!"
          placeholder={tr('默认{0}', 'Default: {0}', defaultDotSize)}
          min={1}
          max={30}
          step={1}
        />
      </Field>
    </>
  )
}
