import { useText } from '../../hooks/useLanguage'
import { extractionLabels, rotationLabels } from '../../lib/calculates/analysisOptions'
import { efaReport, possibleFactors } from '../../lib/calculates/efaReport'
import { dateSeed } from '../../lib/utils'
import { Field, useWatch } from '../controls/Form'
import { NumberInput, RadioGroup, TextArea } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function ItemTypes() {
  const tr = useText()
  const ordinal = useWatch<boolean | 'mixed'>('ordinal')
  const items = useWatch<string[]>('variables') ?? []
  return (
    <>
      <Field name="ordinal" label={tr('题目类型', 'Item type')}>
        <RadioGroup<boolean | 'mixed'>
          options={[
            { value: false, label: tr('连续题', 'Continuous') },
            { value: true, label: tr('有序题', 'Ordinal') },
            { value: 'mixed', label: tr('混合', 'Mixed') },
          ]}
        />
      </Field>
      {ordinal === 'mixed' && (
        <Field
          name="ordinalItems"
          label={tr('其中的有序题', 'Ordinal items')}
          rules={[
            {
              required: true,
              type: 'array',
              min: 1,
              max: items.length - 1,
              message: tr(
                '请至少各选一道有序题和连续题',
                'Include at least one ordinal and one continuous item.',
              ),
            },
          ]}
        >
          <Select
            options={items.map((value) => ({ value, label: value }))}
            allowClear
            mode="multiple"
            placeholder={tr('其余题目按连续题处理', 'Other items are continuous')}
          />
        </Field>
      )}
      {ordinal && (
        <Choice
          name="parallel"
          label={tr('平行分析参考数据', 'Parallel analysis reference')}
          options={{
            normal: tr('独立正态模拟', 'Independent normal draws'),
            permutation: tr('逐题置换并重估相关', 'Permute each item and refit correlations'),
          }}
        />
      )}
    </>
  )
}

function FactorCounts() {
  const tr = useText()

  const items = useWatch<string[]>('variables')
  const retention = useWatch<string[]>('retention')
  const options = possibleFactors(items?.length ?? 0).map((value) => ({
    value,
    label: tr('{0} 个因子', 'Factors: {0}', value),
  }))
  return (
    <>
      <Field name="factors" label={tr('提取因子数', 'Factors to extract')}>
        <Select
          options={options}
          allowClear
          placeholder={tr('由平行分析建议', 'Use parallel analysis')}
          emptyText={tr('请先选择至少三个题目', 'Select at least three items first')}
        />
      </Field>
      <Field name="compare" label={tr('同时比较其他因子数', 'Compare other factor counts')}>
        <Select
          options={options}
          mode="multiple"
          allowClear
          placeholder={tr('可选', 'Optional')}
          emptyText={tr('请先选择至少三个题目', 'Select at least three items first')}
        />
      </Field>
      <Field name="retention" label={tr('其他因子数建议', 'Additional retention criteria')}>
        <Select
          options={[
            { value: 'map', label: tr('Velicer 最小平均偏相关（MAP）', 'Velicer’s MAP') },
            {
              value: 'ekc',
              label: tr('经验 Kaiser 准则（EKC）', 'Empirical Kaiser criterion (EKC)'),
            },
            { value: 'vss', label: tr('极简结构（VSS）', 'Very simple structure (VSS)') },
          ]}
          mode="multiple"
          allowClear
          placeholder={tr('可选', 'Optional')}
        />
      </Field>
      {retention?.includes('vss') && (
        <Field
          name="vssMax"
          label={tr('VSS 最多比较的因子数', 'Maximum number of factors for VSS')}
        >
          <Select
            options={options}
            allowClear
            placeholder={tr('默认最多 8 个', 'Up to 8 by default')}
          />
        </Field>
      )}
    </>
  )
}

function Loadings({ target = false }: { target?: boolean }) {
  const tr = useText()
  const items = useWatch<string[]>('variables') ?? []
  return (
    <Field
      name={target ? 'target' : 'reference'}
      label={
        target
          ? tr('目标载荷矩阵', 'Target loadings')
          : tr(
              'Tucker 一致性参考载荷（可选）',
              'Reference loadings for Tucker congruence (optional)',
            )
      }
      rules={target ? [{ required: true, whitespace: true }] : []}
      extra={
        <>
          {target
            ? tr(
                '指定至少两个因子，* 表示自由载荷。',
                'Specify at least two factors. Use * for free loadings. ',
              )
            : ''}
          {tr(
            '每题一行，各因子用空格或逗号分隔。',
            'Enter one row per item. Separate factors with spaces or commas.',
          )}
          {!!items.length && (
            <span className="block break-words">
              {tr('行序为 {0}', 'Row order is {0}', items.join(', '))}
            </span>
          )}
        </>
      }
    >
      <TextArea
        rows={5}
        spellCheck={false}
        placeholder={
          target ? '* 0\n* 0\n* 0\n0 *\n0 *\n0 *' : '.8 .1\n.7 .2\n.9 .1\n.2 .7\n.1 .8\n.1 .9'
        }
      />
    </Field>
  )
}

function RotationTarget() {
  return useWatch<string>('rotation') === 'target' ? <Loadings target /> : null
}

function Diagnostics() {
  const tr = useText()
  const bootstrap = useWatch<number>('bootstrap')
  const reference = useWatch<string>('reference')
  const scores = useWatch<string>('scores')
  const cutoff = useWatch<number>('crossLoading')
  return (
    <details className="my-4" open={!!(bootstrap || reference || scores || cutoff !== 0.3)}>
      <summary className="mb-3 cursor-pointer">
        {tr('交叉载荷、因子得分与结构稳定性', 'Cross-loadings, scores and stability')}
      </summary>
      <Field
        name="crossLoading"
        label={tr('交叉载荷阈值', 'Cross-loading threshold')}
        rules={[
          {
            required: true,
            check: (x) => (x === 0 ? tr('阈值须大于 0', 'Use a positive threshold.') : undefined),
          },
        ]}
      >
        <NumberInput min={0} max={1} step={0.05} />
      </Field>
      <Field name="scores" label={tr('因子得分', 'Factor scores')}>
        <Select
          options={[
            { value: 'regression', label: tr('回归法', 'Regression') },
            { value: 'bartlett', label: tr('Bartlett 法', 'Bartlett') },
          ]}
          allowClear
          placeholder={tr('不计算', 'Off')}
        />
      </Field>
      <Loadings />
      <Field name="bootstrap" label={tr('Bootstrap 次数', 'Bootstrap draws')}>
        <NumberInput
          integer
          min={10}
          max={10000}
          placeholder={tr('留空不计算', 'Leave blank to skip')}
        />
      </Field>
      {!!bootstrap && (
        <Field
          name="confidence"
          label={tr('置信水平', 'Confidence level')}
          rules={[
            {
              required: true,
              check: (x) =>
                x === 0 || x === 1
                  ? tr('置信水平须大于 0 且小于 1', 'Enter a value strictly between 0 and 1.')
                  : undefined,
            },
          ]}
        >
          <NumberInput min={0} max={1} step={0.01} />
        </Field>
      )}
    </details>
  )
}

export function EFA() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={efaReport}
      defaults={{
        ordinal: false,
        extraction: 'minres',
        rotation: 'geominQ',
        iterations: 100,
        parallel: 'normal',
        confidence: 0.95,
        crossLoading: 0.3,
        seed: dateSeed(),
      }}
      note={tr(
        '至少选择三道题。有序题按数值顺序编码，各题最多八级',
        'Select at least three items. Use ordered numeric codes with up to eight levels per item',
      )}
    >
      <VariableField
        label={tr('题目变量', 'Items')}
        name="variables"
        multiple
        placeholder={tr('选择同一量表的题目', 'Select items from the same scale')}
      />
      <ItemTypes />
      <FactorCounts />
      <Choice
        name="extraction"
        label={tr('提取方法', 'Extraction')}
        options={extractionLabels(tr)}
      />
      <Choice name="rotation" label={tr('旋转方法', 'Rotation')} options={rotationLabels(tr)} />
      <RotationTarget />
      <IntegerField
        name="iterations"
        label={tr('平行分析模拟次数', 'Parallel analysis simulations')}
        min={10}
        max={1000}
        step={10}
      />
      <Seed />
      <Diagnostics />
    </AnalysisForm>
  )
}
