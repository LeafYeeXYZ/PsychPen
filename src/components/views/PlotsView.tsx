import { use, useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useText, useLanguage } from '../../hooks/useLanguage'
import { PLOTS_SUB_PAGES_LABELS as P, WorkspaceNav } from '../../hooks/useNav'
import { usePlot } from '../../hooks/usePlot'
import { usePlotRequest } from '../../hooks/usePlotRequest'
import { groupChoices } from '../../lib/plots/columns'
import { groupField, horizontalField } from '../../lib/plots/form'
import { Form, Field, useWatch } from '../controls/Form'
import { Checkbox, Input, NumberInput, TextArea, RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { PlotFields } from '../plots/PlotFields'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'

const legends = new Set<P>([P.STACK_LINE_PLOT, P.GROUPED_BAR_PLOT, P.BASIC_SCATTER_PLOT, P.LIKERT])
const reversible = new Set<P>([
  P.STACK_LINE_PLOT,
  P.GROUPED_BAR_PLOT,
  P.BASIC_BAR_PLOT,
  P.BASIC_BOX_PLOT,
  P.VIOLIN,
  P.BASIC_SCATTER_PLOT,
  P.BASIC_PIE_PLOT,
  P.FOREST,
  P.LIKERT,
  P.CORRELATION_MAP,
  P.SCATTER_MATRIX,
  P.MATRIX_MAP,
])
function GroupOrder({ field, axis = 'order' }: { field: string; axis?: 'order' | 'xOrder' }) {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const column: string | undefined = useWatch(field)
  const options = useMemo(() => groupChoices(rows, column), [rows, column])
  if (!column || options.length < 2) return null
  return (
    <Field
      name={['layout', axis]}
      label={tr('「{0}」的显示顺序', 'Order of {0}', column)}
      extra={tr(
        '按选择顺序排在前面，其余组保持原顺序。',
        'Selected levels come first, followed by the remaining levels.',
      )}
    >
      <Select
        mode="multiple"
        allowClear
        placeholder={tr('自动排序', 'Automatic')}
        options={options}
      />
    </Field>
  )
}

function PaperSettings({ page }: { page: P }) {
  const tr = useText()
  const field = groupField[page]
  const horizontal = horizontalField[page]
  return (
    <details className="plot-layout">
      <summary>{tr('版式与图注', 'Layout and notes')}</summary>
      <Field name={['layout', 'title']} label={tr('图题', 'Title')}>
        <Input maxLength={160} placeholder={tr('留空时不在图内显示', 'Leave blank to omit')} />
      </Field>
      <div className="plot-pair">
        <Field name={['layout', 'width']} label={tr('图宽（毫米）', 'Width (mm)')}>
          <NumberInput min={80} max={220} className="w-full!" placeholder="150" />
        </Field>
        <Field name={['layout', 'digits']} label={tr('小数位数', 'Decimal places')}>
          <NumberInput min={0} max={6} integer className="w-full!" />
        </Field>
      </div>
      {legends.has(page) && (
        <Field name={['layout', 'legend']} label={tr('图例位置', 'Legend position')}>
          <RadioGroup
            options={[
              { value: 'top', label: tr('图上方', 'Above') },
              { value: 'bottom', label: tr('图下方', 'Below') },
            ]}
          />
        </Field>
      )}
      {field && <GroupOrder field={field} />}
      {horizontal && <GroupOrder field={horizontal} axis="xOrder" />}
      {reversible.has(page) && (
        <Field name={['layout', 'reverse']}>
          <Checkbox>{tr('反转分组或项目顺序', 'Reverse groups or items')}</Checkbox>
        </Field>
      )}
      <Field name={['layout', 'note']} label={tr('补充图注', 'Additional note')}>
        <TextArea
          rows={3}
          maxLength={300}
          placeholder={tr('例如计分方向、单位或样本限制', 'Scoring, units or sample restrictions')}
        />
      </Field>
    </details>
  )
}

function PlotEditor({ page, revision }: { page: P; revision: number }) {
  const { plot, formProps } = usePlot(page, revision)
  return (
    <div className="component-main">
      <FormPanel>
        <Form {...formProps}>
          <PlotFields page={page} busy={plot.busy} />
          <PaperSettings page={page} />
          <PlotActions {...plot} />
        </Form>
      </FormPanel>
      <Plot {...plot} />
    </div>
  )
}

export function PlotsView() {
  const active = use(WorkspaceNav).activePlotsViewSubPage
  const sequence = usePlotRequest((s) => s.sequence)
  const revision = useData((s) => s.revision)
  const language = useLanguage()
  return (
    <PlotEditor
      key={[active, sequence, revision, language].join('/')}
      page={active}
      revision={revision}
    />
  )
}
