import { X } from 'lucide-react'
import { useId } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { useNav, STATISTICS_SUB_PAGES_LABELS as labels } from '../../hooks/useNav'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { rankDirections } from '../../lib/calculates/analysisOptions'
import {
  binomialReport,
  signReport,
  crossReport,
  frequencyReport,
  kendallAnalysis,
  spearmanAnalysis,
} from '../../lib/calculates/categoricalReports'
import {
  factorialReport,
  type FactorialOptions,
  type MixedOptions,
} from '../../lib/calculates/factorialReport'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { rankReport, type RankOptions, type RankKind } from '../../lib/calculates/rankReports'
import { Field, FieldList, useFormStore, useWatch } from '../controls/Form'
import { Input, NumberInput } from '../controls/Inputs'
import { FieldAction } from '../widgets/FieldAction'
import { TestDirection } from '../widgets/TestInputs'
import { AnalysisForm, Choice, Correction, VariableField } from './AnalysisForm'

export function Spearman() {
  return <RankCorrelation kendall={false} />
}
export function Kendall() {
  return <RankCorrelation kendall />
}
function RankCorrelation({ kendall }: { kendall: boolean }) {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={kendall ? kendallAnalysis : spearmanAnalysis}
      defaults={{ correction: 'none' }}
      note={
        kendall
          ? tr(
              '至少选两列，按等级顺序编码。τ-b 会校正并列值。',
              'Choose at least two columns coded in rank order. τ-b adjusts for ties.',
            )
          : tr(
              '至少选两列。等级请按顺序编码为数值，并列值使用平均秩',
              'Select at least two columns. Use numeric codes in rank order. Ties receive average ranks',
            )
      }
    >
      <VariableField name="variables" label={tr('变量', 'Variable')} multiple />
      <Choice
        name="correction"
        label={tr('多重比较校正', 'Multiple comparisons')}
        options={correlationCorrections(tr)}
      />
    </AnalysisForm>
  )
}

export function Counts() {
  const tr = useText()

  return (
    <VariableField
      name="count"
      label={tr('频数列', 'Count column')}
      placeholder={tr('每行一条记录时留空', 'Leave blank for raw data')}
      optional
    />
  )
}

function Expectations() {
  const tr = useText()

  const form = useFormStore()
  const variable = useWatch<string>('variable')
  const kind = useWatch<string>('kind')
  const rows = useData((s) => s.dataRows)
  if (kind !== 'custom') return null
  function fill() {
    if (!variable) return
    const observed = rows.map((row) => row[variable]).filter((v) => v !== undefined)
    const categories = sortGroupLabels(
      new Set(observed.map(String)),
      observed.every((v) => typeof v === 'number'),
    )
    if (categories.length > 200) {
      form.setError(
        'variable',
        tr(
          '批量填入最多支持 200 类，请检查变量',
          'Automatic entry supports up to 200 categories. Check the variable',
        ),
      )
      return
    }
    form.setFieldValue(
      'expected',
      categories.map((category) => ({ category, weight: 1 })),
    )
  }
  return (
    <FieldList name="expected">
      {(fields, { add, remove }) => (
        <div className="mb-4 flex flex-col gap-2">
          <p className="field-note">
            {tr(
              '按类别填写正权重，如 1、2、1。可补充样本中未出现的类别',
              'Enter a positive weight per category, e.g. 1, 2, 1. Include unobserved categories as needed',
            )}
          </p>
          {fields.map(({ key, name }) => (
            <div className="flex gap-1" key={key}>
              <Field
                className="mb-0! min-w-0 flex-1"
                name={[name, 'category']}
                rules={[{ required: true, message: tr('请填类别', 'Enter a category') }]}
              >
                <Input
                  placeholder={tr('类别', 'Category')}
                  aria-label={tr('第 {0} 类名称', 'Category {0} name', name + 1)}
                />
              </Field>
              <Field
                className="mb-0!"
                name={[name, 'weight']}
                rules={[{ required: true, message: tr('请填权重', 'Enter a weight') }]}
              >
                <NumberInput
                  placeholder={tr('权重', 'Weight')}
                  aria-label={tr('第 {0} 类权重', 'Category {0} weight', name + 1)}
                />
              </Field>
              <FieldAction
                icon={<X size={15} />}
                aria-label={tr('删除第 {0} 类', 'Remove category {0}', name + 1)}
                onClick={() => remove(name)}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <FieldAction onClick={fill} disabled={!variable}>
              {tr('按观测类别填入', 'Fill from observed categories')}
            </FieldAction>
            <FieldAction add onClick={() => add({ weight: 1 })}>
              {tr('添加类别', 'Add category')}
            </FieldAction>
          </div>
        </div>
      )}
    </FieldList>
  )
}

export function Frequency() {
  const tr = useText()

  return (
    <AnalysisForm calculate={frequencyReport} defaults={{ kind: 'frequency' }}>
      <VariableField name="variable" label={tr('分类变量', 'Categorical variable')} kind="group" />
      <Counts />
      <Choice
        name="kind"
        label={tr('分析方式', 'Analysis')}
        options={{
          frequency: tr('频数与百分比', 'Counts and percentages'),
          uniform: tr('χ² 拟合优度 · 等比例', 'χ² goodness of fit · Equal proportions'),
          custom: tr('χ² 拟合优度 · 自定义比例', 'χ² goodness of fit · Custom proportions'),
        }}
      />
      <Expectations />
    </AnalysisForm>
  )
}

export function TargetEvent() {
  const tr = useText()
  const id = useId()
  const variable = useWatch<string>('variable')
  const rows = useData((s) => s.dataRows)
  const levels = new Set<string>()
  if (variable) {
    for (const row of rows) {
      if (row[variable] !== undefined) levels.add(String(row[variable]))
      if (levels.size > 2) break
    }
  }
  return (
    <Field
      name="event"
      label={tr('目标事件', 'Target event')}
      rules={[{ required: true, message: tr('请填写目标类别', 'Enter the target category') }]}
    >
      <Input
        list={id}
        placeholder={tr('选择或输入类别原值', 'Select or enter the raw category value')}
      />
      <datalist id={id}>
        {levels.size <= 2 &&
          Array.from(levels, (value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
      </datalist>
    </Field>
  )
}

export function Binomial() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={binomialReport}
      defaults={{ proportion: 0.5, alternative: 'two.sided', alpha: 0.05 }}
    >
      <VariableField name="variable" label={tr('二分类变量', 'Binary variable')} kind="group" />
      <TargetEvent />
      <Counts />
      <Field
        name="proportion"
        label={tr('假设比例', 'Null proportion')}
        rules={[{ required: true }]}
      >
        <NumberInput className="w-full!" min={0} max={1} step={0.01} />
      </Field>
      <TestDirection />
    </AnalysisForm>
  )
}

function SignReference() {
  const tr = useText()
  const variables = useWatch<string[]>('variables')
  if (variables?.length === 2)
    return (
      <p className="field-note">
        {tr(
          '第一列大于第二列时记为正号。相等的记录不参与检验。',
          'A positive sign means the first value exceeds the second. Ties are excluded.',
        )}
      </p>
    )
  return (
    <Field
      clearOnUnmount
      name="expect"
      label={tr('检验值', 'Test value')}
      rules={[{ required: true }]}
    >
      <NumberInput className="w-full!" />
    </Field>
  )
}

export function SignTest() {
  const tr = useText()
  return (
    <AnalysisForm
      calculate={signReport}
      defaults={{ expect: 0, alternative: 'two.sided', alpha: 0.05 }}
    >
      <VariableField
        name="variables"
        label={tr('单个变量或两列配对测量', 'One variable or two paired measurements')}
        multiple
        limit={2}
      />
      <SignReference />
      <TestDirection />
    </AnalysisForm>
  )
}

export function CrossTab() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={crossReport}
      note={tr(
        '显示行列百分比与期望频数。2 × 2 表自动附双侧 Fisher 精确检验、优势比和 φ 系数',
        'Includes row and column percentages and expected counts. A 2 × 2 table adds Fisher’s two-sided test, the odds ratio and φ',
      )}
    >
      <VariableField name="row" label={tr('行变量', 'Row variable')} kind="group" />
      <VariableField name="column" label={tr('列变量', 'Column variable')} kind="group" />
      <Counts />
    </AnalysisForm>
  )
}

export function RankTest({ kind }: { kind: RankKind }) {
  const tr = useText()

  const paired = kind === 'wilcoxon' || kind === 'friedman'
  const multi = kind === 'kruskal' || kind === 'friedman'
  return (
    <AnalysisForm<RankOptions>
      calculate={(rows, values, signal) => rankReport(rows, values, kind, signal)}
      defaults={{ alternative: 'two.sided', correction: 'holm' }}
      note={
        paired
          ? tr(
              '同一行代表同一名被试，按选择顺序比较',
              'One row per participant. Columns are compared in selection order',
            )
          : tr(
              '数值组按升序、文本组按中文顺序比较',
              'Numeric groups are compared in ascending order. Text groups use Chinese collation',
            )
      }
    >
      {paired ? (
        <VariableField
          name="variables"
          label={
            multi
              ? tr('配对测量（至少三列）', 'Paired measurements (at least three)')
              : tr('配对测量（第一项、第二项）', 'Paired measurements (first, second)')
          }
          multiple
          limit={multi ? undefined : 2}
        />
      ) : (
        <>
          <VariableField name="value" label={tr('数据变量', 'Data variable')} />
          <VariableField
            name="group"
            kind="group"
            label={
              multi
                ? tr('分组变量（至少三组）', 'Grouping variable (at least three groups)')
                : tr('分组变量（两组）', 'Grouping variable (two groups)')
            }
          />
        </>
      )}
      {multi ? (
        <Correction />
      ) : (
        <Choice
          name="alternative"
          label={tr('检验方向', 'Alternative')}
          options={rankDirections(tr)}
        />
      )}
    </AnalysisForm>
  )
}

export function TwoWayAnova() {
  const tr = useText()

  return (
    <AnalysisForm<FactorialOptions>
      calculate={factorialReport}
      defaults={{ correction: 'holm' }}
      note={tr(
        '每行一名被试。各组合都需要有观测。采用 III 型平方和，同时输出简单效应和交互图',
        'Use one row per participant and include every factor combination. Results use type III sums of squares',
      )}
    >
      <VariableField name="value" label={tr('因变量', 'Outcome')} />
      <VariableField
        name="factorA"
        kind="group"
        label={tr('组间因素 A', 'Between-subjects factor A')}
      />
      <VariableField
        name="factorB"
        kind="group"
        label={tr('组间因素 B', 'Between-subjects factor B')}
      />
      <Correction />
    </AnalysisForm>
  )
}
export function MixedAnova() {
  const tr = useText()

  return (
    <AnalysisForm<MixedOptions>
      calculate={factorialReport}
      defaults={{ correction: 'holm' }}
      note={tr(
        '每行一名被试，每次测量一列。仅使用所有测量都有值的被试',
        'One row per participant and one column per occasion. Only complete cases are included',
      )}
    >
      <div className="mb-4">
        <FieldAction
          onClick={() =>
            useNav.getState().setStatisticsViewSubPage(labels.FACTORIAL_REPEATED_ANOVA)
          }
        >
          {tr('使用多个组间或组内因素', 'Use multiple between- or within-subjects factors')}
        </FieldAction>
      </div>
      <VariableField name="group" kind="group" label={tr('组间因素', 'Between-subjects factor')} />
      <VariableField
        name="variables"
        label={tr('组内测量', 'Within-subject measures')}
        multiple
        placeholder={tr('按时间顺序选择至少两列', 'Select 2+ columns in time order')}
      />
      <Correction />
    </AnalysisForm>
  )
}
