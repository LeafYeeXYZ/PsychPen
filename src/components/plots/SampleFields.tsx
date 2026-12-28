import { useText } from '../../hooks/useLanguage'
import { Field, useWatch } from '../controls/Form'
import { Input, RadioGroup } from '../controls/Inputs'
import { VariableSelect } from '../widgets/VariableSelect'

export function SampleFields({
  stacked = false,
  xDefault = '',
  yDefault = '',
}: {
  stacked?: boolean
  xDefault?: string
  yDefault?: string
}) {
  const tr = useText()

  const type = useWatch('type')
  return (
    <>
      <Field
        name="type"
        label={tr('待绘图变量类型', 'Variable layout')}
        rules={[{ required: true }]}
      >
        <RadioGroup
          options={[
            { value: 'peer', label: tr('被试内变量', 'By variable') },
            { value: 'independent', label: tr('被试间变量', 'By group') },
          ]}
        />
      </Field>
      {type === 'independent' ? (
        <>
          <Field label={tr('X 轴分组变量与标签', 'X-axis group and label')}>
            <div className="field-row">
              <Field
                compact
                name="groupVar"
                rules={[
                  { required: true, message: tr('请选择分组变量', 'Select a grouping variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('X 轴分组变量', 'X-axis grouping variable')}
                  placeholder={tr('请选择分组变量', 'Select group')}
                  kind="group"
                />
              </Field>
              <Field name="xLabel" compact>
                <Input
                  aria-label={tr('X 轴标签', 'X-axis label')}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Variable name')}
                />
              </Field>
            </div>
          </Field>
          <Field label={tr('Y 轴数据变量与标签', 'Y-axis variables and label')}>
            <div className="field-row">
              <Field
                compact
                name="dataVar"
                rules={[
                  { required: true, message: tr('请选择数据变量', 'Select a data variable') },
                ]}
              >
                <VariableSelect
                  aria-label={tr('Y 轴数据变量', 'Y-axis variables')}
                  placeholder={tr('请选择数据变量', 'Select variable')}
                  kind="numeric"
                />
              </Field>
              <Field name="yLabel" compact>
                <Input
                  aria-label={tr('Y 轴标签', 'Y-axis label')}
                  className="w-max"
                  placeholder={tr('标签默认为变量名', 'Variable name')}
                />
              </Field>
            </div>
          </Field>
        </>
      ) : (
        <>
          <Field
            name="variables"
            label={tr('配对变量（按 X 轴顺序多选）', 'Paired variables in X-axis order')}
            rules={[{ required: true, message: tr('请选择配对变量', 'Select paired variables') }]}
          >
            <VariableSelect
              placeholder={tr('请选择配对变量', 'Select paired variables')}
              mode="multiple"
              kind="numeric"
            />
          </Field>
          <Field label={tr('X 轴与 Y 轴标签', 'X- and Y-axis labels')}>
            <div className="field-row">
              <Field compact name="xLabel">
                <Input
                  aria-label={tr('X 轴标签', 'X-axis label')}
                  className="w-full"
                  placeholder={
                    !xDefault
                      ? tr('可选轴名', 'Optional label')
                      : tr('X 轴默认显示{0}', 'Default X label: {0}', xDefault)
                  }
                />
              </Field>
              <Field compact name="yLabel">
                <Input
                  aria-label={tr('Y 轴标签', 'Y-axis label')}
                  className="w-full"
                  placeholder={
                    !yDefault
                      ? tr('可选轴名', 'Optional label')
                      : tr('Y 轴默认显示{0}', 'Default Y label: {0}', yDefault)
                  }
                />
              </Field>
            </div>
          </Field>
        </>
      )}
      {stacked && (
        <Field
          name="stackVar"
          label={tr('分组变量', 'Grouping variable')}
          rules={[{ required: true, message: tr('请选择分组变量', 'Select a grouping variable') }]}
        >
          <VariableSelect
            placeholder={tr('请选择分组变量', 'Select a grouping variable')}
            kind="group"
          />
        </Field>
      )}
    </>
  )
}
