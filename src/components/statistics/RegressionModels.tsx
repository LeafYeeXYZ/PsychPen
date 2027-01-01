import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { multipleMediationAnalysis } from '../../lib/calculates/multipleMediation'
import { blockReport, moderationReport } from '../../lib/calculates/regressionReports'
import { dateSeed } from '../../lib/utils'
import { Field, useWatch } from '../controls/Form'
import { Input } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, BlockList, BootstrapFields, Choice, VariableField } from './AnalysisForm'
import { MediationDiagram } from './MediationDiagram'

export function BlockRegression() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={blockReport}
      defaults={{ blocks: [[], []] }}
      note={tr(
        '每步保留此前的自变量。所有模型使用相同的完整记录',
        'Each step retains previous predictors. All steps use the same complete cases',
      )}
    >
      <VariableField name="y" label={tr('因变量 Y', 'Outcome (Y)')} />
      <BlockList />
    </AnalysisForm>
  )
}

export function ModeratorFields() {
  const tr = useText()

  const kind = useWatch<string>('kind')
  const w = useWatch<string>('w')
  const rows = useData((s) => s.dataRows)
  const categorical = kind === 'categorical'
  const values = categorical && w ? rows.map((row) => row[w]).filter((v) => v !== undefined) : []
  const levels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  return (
    <>
      <VariableField
        name="w"
        label={tr('调节变量 W', 'Moderator (W)')}
        kind={categorical ? 'group' : 'numeric'}
      />
      {!categorical && (
        <Field
          name="points"
          label={tr(
            'W 探查点（可选，原始量尺）',
            'Values of W to probe (optional, original units)',
          )}
          clearOnUnmount
        >
          <Input
            placeholder={tr('用逗号分隔，如 1, 3, 5', 'Separate with commas, e.g. 1, 3, 5')}
            allowClear
          />
        </Field>
      )}
      {categorical && (
        <Field name="reference" label={tr('参照组', 'Reference group')} clearOnUnmount>
          <Select
            allowClear
            searchable
            placeholder={tr('默认使用首个有效组', 'First valid group by default')}
            options={levels.map((v) => ({ value: v, label: v }))}
          />
        </Field>
      )}
    </>
  )
}

export function Moderation() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={moderationReport}
      defaults={{ kind: 'continuous' }}
      note={tr(
        '自动中心化连续的 X、W，生成交互项。连续 W 报告 Johnson–Neyman 区间，默认取均值及上下一个标准差，分类 W 按组报告简单斜率',
        'Continuous X and W are centered. For continuous W, probe the mean and ±1 SD or enter values. Categorical W gives a slope per group',
      )}
    >
      <MediationDiagram model="moderation" />
      <VariableField name="x" label={tr('自变量 X', 'Predictor (X)')} />
      <VariableField name="y" label={tr('因变量 Y', 'Outcome (Y)')} />
      <Choice
        name="kind"
        label={tr('调节变量类型', 'Moderator type')}
        options={{
          continuous: tr('连续变量', 'Continuous'),
          categorical: tr('分类变量', 'Categorical variable'),
        }}
      />
      <ModeratorFields />
      <VariableField name="controls" label={tr('控制变量', 'Controls')} multiple optional />
    </AnalysisForm>
  )
}

export function MultipleMediation() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={multipleMediationAnalysis}
      defaults={{ model: 'parallel', B: 5000, seed: dateSeed() }}
      note={tr(
        '单个中介也可加入控制变量。分组时在各组内重抽样，并比较组间效应差异',
        'Controls are optional. Grouped analyses resample within groups and compare effects across groups',
      )}
    >
      <MediationDiagram model="multiple" />
      <VariableField name="x" label={tr('自变量 X', 'Predictor (X)')} />
      <VariableField name="y" label={tr('因变量 Y', 'Outcome (Y)')} />
      <Choice
        name="model"
        label={tr('中介模型', 'Mediation model')}
        options={{
          parallel: tr('并行中介', 'Parallel'),
          serial: tr('链式中介（按选择顺序）', 'Serial (in selection order)'),
        }}
      />
      <VariableField
        name="mediators"
        label={tr('中介变量 M', 'Mediator (M)')}
        multiple
        placeholder={tr('按路径先后顺序选择', 'Select in path order')}
      />
      <VariableField name="controls" label={tr('控制变量', 'Controls')} multiple optional />
      <VariableField
        name="group"
        label={tr('分组变量', 'Grouping variable')}
        kind="group"
        optional
      />
      <BootstrapFields />
    </AnalysisForm>
  )
}
