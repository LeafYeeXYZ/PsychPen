import { Checkbox, Form, Input, InputNumber, Radio, Select, Space } from 'antd'
import { useMemo } from 'react'

import { useData } from '../../hooks/useData'
import { useText } from '../../hooks/useLanguage'
import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { barGroups, qqDotCount } from '../../lib/plots/columns'
import {
  errorOptions,
  labelOptions,
  maxQQDots,
  pieLabels,
  regressionLabels,
  statisticOptions,
} from '../../lib/plots/options'
import { VariableSelect } from '../widgets/VariableSelect'
import { SampleFields } from './SampleFields'
import { ScatterFields } from './ScatterFields'

function Column({
  name,
  label,
  kind = 'numeric',
  min,
  max,
  optional = false,
}: {
  name: string
  label: string
  kind?: 'numeric' | 'all' | 'group'
  min?: number
  max?: number
  optional?: boolean
}) {
  const tr = useText()
  const rules = min
    ? [
        {
          type: 'array' as const,
          required: !optional,
          min,
          max,
          message: max
            ? tr('请选择 {0} 至 {1} 列', 'Select {0} to {1} columns.', min, max)
            : tr('请至少选择 {0} 列', 'Select at least {0} columns.', min),
        },
      ]
    : [{ required: !optional, message: tr('请选择变量', 'Select a variable.') }]
  return (
    <Form.Item name={name} label={label} rules={rules}>
      <VariableSelect
        aria-label={label}
        kind={kind}
        allowClear={optional}
        mode={min ? 'multiple' : undefined}
        placeholder={
          optional
            ? tr('可选', 'Optional')
            : min
              ? tr('按顺序选择多列', 'Select columns in order')
              : tr('请选择变量', 'Select variable')
        }
      />
    </Form.Item>
  )
}
function Toggle({ name, label }: { name: string; label: string }) {
  return (
    <Form.Item name={name} valuePropName="checked">
      <Checkbox>{label}</Checkbox>
    </Form.Item>
  )
}
function Axes() {
  const tr = useText()
  return (
    <Form.Item label={tr('坐标轴标签', 'Axis labels')}>
      <Space.Compact block>
        {['x', 'y'].map((key) => {
          const label = tr('{0} 轴标签', '{0}-axis label', key.toUpperCase())
          return (
            <Form.Item key={key} name={key + 'Label'} noStyle>
              <Input aria-label={label} placeholder={label} />
            </Form.Item>
          )
        })}
      </Space.Compact>
    </Form.Item>
  )
}
function Range() {
  const tr = useText()
  return (
    <Form.Item label={tr('Y 轴范围', 'Y-axis range')}>
      <Space.Compact block>
        <Form.Item noStyle name="minY">
          <InputNumber
            className="w-full!"
            aria-label={tr('Y 轴最小值', 'Y-axis minimum')}
            placeholder={tr('最小值 · 自动', 'Minimum · auto')}
          />
        </Form.Item>
        <Form.Item noStyle name="maxY">
          <InputNumber
            className="w-full!"
            aria-label={tr('Y 轴最大值', 'Y-axis maximum')}
            placeholder={tr('最大值 · 自动', 'Maximum · auto')}
          />
        </Form.Item>
      </Space.Compact>
    </Form.Item>
  )
}
function Statistic() {
  const tr = useText()
  return (
    <Form.Item label={tr('统计量', 'Statistic')} name="statistic">
      <Select options={statisticOptions(tr)} />
    </Form.Item>
  )
}
function Tags({ name = 'labels', label, hint }: { name?: string; label: string; hint?: string }) {
  const tr = useText()
  return (
    <Form.Item name={name} label={label} extra={hint}>
      <Select
        aria-label={label}
        mode="tags"
        placeholder={tr('可选，每项按回车确认', 'Optional, press Enter for each')}
      />
    </Form.Item>
  )
}
function Errors() {
  const tr = useText()
  return (
    <Form.Item label={tr('误差棒', 'Error bars')} name="error">
      <Select options={errorOptions(tr)} />
    </Form.Item>
  )
}

function GroupedBars() {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const form = Form.useFormInstance()
  const group: string | undefined = Form.useWatch('group', form)
  const variables: string[] | undefined = Form.useWatch('variables', form)
  const order = useMemo(() => {
    if (!group || !variables?.length)
      return tr(
        '分组按数值升序或中文顺序排列。',
        'Groups use ascending numeric or Chinese natural order.',
      )
    const { keys } = barGroups(rows, group, variables)
    if (!keys.length) return tr('当前没有有效分组', 'No valid groups')
    return tr(
      '分组顺序为 {0}{1}',
      'Group order is {0}{1}',
      keys.slice(0, 12).join(tr('、', ', ')),
      keys.length > 12 ? tr('…（共 {0} 组）', '… ({0} groups)', keys.length) : '',
    )
  }, [rows, group, variables, tr])
  return (
    <>
      <Column name="group" label={tr('X 轴分组变量', 'X-axis grouping variable')} kind="group" />
      <Column name="variables" min={1} max={8} label={tr('Y 轴数据变量', 'Y-axis variables')} />
      <Axes />
      <Tags name="gLabel" label={tr('分组标签', 'Group labels')} hint={order} />
      <Tags
        name="iLabel"
        label={tr('变量标签', 'Series labels')}
        hint={tr('按变量选择顺序填写', 'Use the order of selection.')}
      />
    </>
  )
}
function Series({ page }: { page: P }) {
  const tr = useText()
  const form = Form.useFormInstance()
  const type = Form.useWatch('type', form) ?? form.getFieldValue('type')
  const statistic = Form.useWatch('statistic', form) ?? form.getFieldValue('statistic')
  const line = page === P.BASIC_LINE_PLOT || page === P.STACK_LINE_PLOT
  return (
    <>
      {page === P.GROUPED_BAR_PLOT ? (
        <GroupedBars />
      ) : (
        <SampleFields stacked={page === P.STACK_LINE_PLOT} />
      )}
      {line ? (
        <>
          <Statistic />
          {statistic === 'mean' && <Errors />}
          {type === 'peer' && (
            <Toggle
              name="complete"
              label={tr('只纳入各时点均有效的被试', 'Use complete cases across occasions')}
            />
          )}
          <div className="plot-flags">
            <Toggle name="label" label={tr('显示数据标签', 'Show labels')} />
            <Toggle name="smooth" label={tr('平滑折线', 'Smooth lines')} />
          </div>
        </>
      ) : (
        <>
          <Form.Item label={tr('数据标签', 'Data labels')} name="label">
            <Select options={labelOptions(tr)} />
          </Form.Item>
          <Errors />
        </>
      )}
      <Range />
    </>
  )
}

function Scatter() {
  const tr = useText()
  const form = Form.useFormInstance()
  const regression = Form.useWatch('regression', form) ?? form.getFieldValue('regression')
  return (
    <ScatterFields kind="scatter">
      <Column
        name="group"
        kind="group"
        optional
        label={tr('分组变量（最多 4 组）', 'Grouping variable (up to 4 groups)')}
      />
      <Form.Item name="regression" label={tr('回归线', 'Trend line')}>
        <Select
          options={Object.entries(regressionLabels(tr)).map(([value, label]) => ({ value, label }))}
        />
      </Form.Item>
      {regression !== 'none' && (
        <Toggle name="formula" label={tr('显示回归方程', 'Show equations')} />
      )}
      {regression === 'linear' && (
        <Toggle
          name="band"
          label={tr('显示均值响应的 95% 置信带', 'Show 95% confidence band for the mean')}
        />
      )}
    </ScatterFields>
  )
}
function Quantiles() {
  const tr = useText()
  const rows = useData((s) => s.dataRows)
  const x: string | undefined = Form.useWatch('xVar')
  const y: string | undefined = Form.useWatch('yVar')
  return (
    <ScatterFields kind="qq">
      <Toggle name="standardize" label={tr('标准化样本', 'Standardize samples')} />
      <Form.Item
        label={tr('分位点数', 'Quantiles')}
        name="dotCount"
        extra={tr(
          '默认按完整记录数取 4 至 1000 个点。',
          'Defaults to 4–1,000 points based on complete cases.',
        )}
      >
        <InputNumber
          min={4}
          max={maxQQDots}
          className="w-full!"
          precision={0}
          placeholder={String(qqDotCount(rows, x, y))}
        />
      </Form.Item>
    </ScatterFields>
  )
}
function Histogram() {
  const tr = useText()
  const form = Form.useFormInstance()
  const density = Form.useWatch('density', form) ?? form.getFieldValue('density')
  return (
    <>
      <Column name="variable" label={tr('连续变量', 'Continuous variable')} />
      <div className="plot-pair">
        <Form.Item name="bins" label={tr('分箱数', 'Bin count')}>
          <InputNumber
            className="w-full!"
            min={1}
            max={200}
            precision={0}
            placeholder={tr('自动', 'Auto')}
          />
        </Form.Item>
        <Form.Item name="binWidth" label={tr('组距', 'Bin width')}>
          <InputNumber className="w-full!" min={0} placeholder={tr('自动', 'Auto')} />
        </Form.Item>
      </div>
      <p className="plot-help">
        {tr(
          '分箱数和组距选填一项，留空时自动分箱。',
          'Specify either a count or a width. Leave both blank for automatic bins.',
        )}
      </p>
      <Toggle name="density" label={tr('纵轴显示密度', 'Use a density scale')} />
      {density && (
        <Toggle name="kernel" label={tr('叠加核密度曲线', 'Add kernel density estimate')} />
      )}
      <Axes />
    </>
  )
}

export function PlotFields({ page, busy }: { page: P; busy: boolean }) {
  const tr = useText()
  switch (page) {
    case P.BASIC_LINE_PLOT:
    case P.STACK_LINE_PLOT:
    case P.BASIC_BAR_PLOT:
    case P.GROUPED_BAR_PLOT:
      return <Series page={page} />
    case P.BASIC_SCATTER_PLOT:
      return <Scatter />
    case P.QQ_PLOT:
      return <Quantiles />
    case P.HISTOGRAM:
      return <Histogram />
    case P.BASIC_BOX_PLOT:
    case P.VIOLIN:
      return (
        <>
          <SampleFields />
          {page === P.VIOLIN ? (
            <Toggle
              name="rain"
              label={tr('显示雨云图和观测点', 'Raincloud with individual points')}
            />
          ) : (
            <Toggle name="raw" label={tr('叠加原始观测点', 'Show individual observations')} />
          )}
        </>
      )
    case P.PARALLEL_LINE_PLOT:
      return (
        <>
          <Column
            name="variables"
            kind="all"
            min={2}
            label={tr('变量（按横轴顺序）', 'Variables in axis order')}
          />
          <Tags label={tr('自定义轴标签', 'Custom axis labels')} />
          <div className="plot-pair">
            <Form.Item name="lineWidth" label={tr('线宽', 'Line width')}>
              <InputNumber min={1} max={10} className="w-full!" />
            </Form.Item>
            <Form.Item name="lineColor" label={tr('线条颜色', 'Line color')}>
              <input className="plot-color" type="color" disabled={busy} />
            </Form.Item>
          </div>
        </>
      )
    case P.BASIC_PIE_PLOT:
      return (
        <>
          <Column name="variable" kind="group" label={tr('类别变量', 'Category')} />
          <Form.Item name="label" label={tr('图例', 'Legend')}>
            <Select
              options={Object.entries(pieLabels(tr)).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Tags
            label={tr('自定义类别标签', 'Category labels')}
            hint={tr(
              '按数值升序或中文顺序填写。',
              'Use ascending numeric or Chinese natural order.',
            )}
          />
        </>
      )
    case P.PAIRED:
      return (
        <>
          <Column
            name="variables"
            min={2}
            max={16}
            label={tr('测量变量（按时点顺序）', 'Measures in chronological order')}
          />
          <Column
            name="subject"
            kind="all"
            optional
            label={tr('被试编号（每人一行）', 'Participant ID (one row per person)')}
          />
          <Axes />
        </>
      )
    case P.SCATTER_MATRIX:
      return (
        <Column
          name="variables"
          min={2}
          max={6}
          label={tr('数值变量（2 至 6 列）', 'Numeric variables (2–6)')}
        />
      )
    case P.MATRIX_MAP:
      return (
        <>
          <Column name="xVar" kind="group" label={tr('列分组变量', 'Column groups')} />
          <Column name="yVar" kind="group" label={tr('行分组变量', 'Row groups')} />
          <Column name="zVar" label={tr('数据变量', 'Values')} />
          <Statistic />
          <Axes />
        </>
      )
    case P.CORRELATION_MAP:
      return (
        <>
          <Column
            name="variables"
            min={2}
            max={20}
            label={tr('数值变量（2 至 20 列）', 'Numeric variables (2–20)')}
          />
          <Form.Item name="method" label={tr('相关方法', 'Correlation')}>
            <Radio.Group
              block
              optionType="button"
              options={[
                { value: 'pearson', label: 'Pearson' },
                { value: 'spearman', label: 'Spearman' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="correction"
            label={tr('多重比较校正', 'Multiple comparisons')}
            extra={tr('所有变量使用同一份完整样本。', 'All variables use the same complete cases.')}
          >
            <Select
              options={Object.entries(correlationCorrections(tr)).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
        </>
      )
    case P.LIKERT:
      return (
        <>
          <Column
            name="variables"
            kind="all"
            min={1}
            max={32}
            label={tr('题目列（连续整数计分）', 'Items with consecutive integer scores')}
          />
          <div className="plot-pair">
            <Form.Item label={tr('首个分值', 'First score')} name="first">
              <InputNumber className="w-full!" precision={0} />
            </Form.Item>
            <Form.Item label={tr('等级数', 'Levels')} name="levels">
              <InputNumber className="w-full!" min={2} max={9} precision={0} />
            </Form.Item>
          </div>
        </>
      )
    case P.FOREST:
      return (
        <>
          <Column name="group" kind="all" label={tr('项目名称', 'Item labels')} />
          <Column name="estimate" label={tr('估计值', 'Estimate')} />
          <Column name="lower" label={tr('区间下限', 'Lower limit')} />
          <Column name="upper" label={tr('区间上限', 'Upper limit')} />
          <Form.Item
            name="reference"
            label={tr('参照值', 'Reference')}
            extra={tr(
              '差值通常取 0，比值通常取 1。',
              'Typically 0 for differences or 1 for ratios.',
            )}
          >
            <InputNumber className="w-full!" />
          </Form.Item>
          <Form.Item name="xLabel" label={tr('横轴标签', 'X-axis label')}>
            <Input />
          </Form.Item>
        </>
      )
    case P.JOHNSON_NEYMAN:
      return (
        <>
          <Column name="xVar" label={tr('预测变量 X', 'Predictor X')} />
          <Column name="moderator" label={tr('连续调节变量 W', 'Continuous moderator W')} />
          <Column name="yVar" label={tr('结果变量 Y', 'Outcome Y')} />
          <Column name="controls" min={1} optional label={tr('控制变量', 'Covariates')} />
          <Axes />
        </>
      )
  }
}
