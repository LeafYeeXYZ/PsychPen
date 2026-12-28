import { useText } from '../../hooks/useLanguage'
import { extractionLabels, rotationLabels } from '../../lib/calculates/analysisOptions'
import { cfaReport } from '../../lib/calculates/cfaReport'
import { efaReport, possibleFactors } from '../../lib/calculates/efaReport'
import { Field, useFormStore, useWatch } from '../controls/Form'
import { Checkbox, RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { AnalysisForm, BlockList, Choice, IntegerField, Seed, VariableField } from './AnalysisForm'

function FactorCounts() {
  const tr = useText()

  const items = useWatch<string[]>('variables')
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
    </>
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
        seed: 2026,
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
      <Field name="ordinal" label={tr('题目类型', 'Item type')}>
        <RadioGroup
          options={[
            { value: false, label: tr('连续题', 'Continuous') },
            { value: true, label: tr('有序题', 'Ordinal') },
          ]}
        />
      </Field>
      <FactorCounts />
      <Choice
        name="extraction"
        label={tr('提取方法', 'Extraction')}
        options={extractionLabels(tr)}
      />
      <Choice name="rotation" label={tr('旋转方法', 'Rotation')} options={rotationLabels(tr)} />
      <IntegerField
        name="iterations"
        label={tr('平行分析模拟次数', 'Parallel analysis simulations')}
        min={10}
        max={1000}
        step={10}
      />
      <Seed />
    </AnalysisForm>
  )
}

function CfaSettings() {
  const tr = useText()

  const estimator = useWatch<string>('estimator')
  const group = useWatch<string>('group')
  const factors = useWatch<unknown[]>('factors')
  const form = useFormStore()
  return (
    <>
      {(factors?.length ?? 0) > 1 && (
        <Field name="compare">
          <Checkbox>{tr('同时拟合单因子竞争模型', 'Compare with a one-factor model')}</Checkbox>
        </Field>
      )}
      <Field name="estimator" label={tr('估计方法', 'Estimator')}>
        <Select
          onChange={(value) => {
            if (value === 'WLSMV') form.setFieldValue('missing', 'listwise')
          }}
          options={[
            { value: 'MLR', label: tr('MLR · 稳健极大似然', 'MLR · Robust maximum likelihood') },
            { value: 'ML', label: tr('ML · 极大似然', 'ML · Maximum likelihood') },
            { value: 'WLSMV', label: tr('WLSMV · 有序题', 'WLSMV · Ordinal items') },
          ]}
        />
      </Field>
      <Field name="missing" label={tr('缺失值处理', 'Missing values')}>
        <Select
          options={[
            { value: 'listwise', label: tr('整行删除', 'Listwise deletion') },
            {
              value: 'fiml',
              label: tr('FIML · 全信息极大似然', 'FIML · Full information maximum likelihood'),
              disabled: estimator === 'WLSMV',
            },
          ]}
        />
      </Field>
      <VariableField
        name="group"
        label={tr('多组测量等价性', 'Multigroup invariance')}
        optional
        kind="group"
        placeholder={tr('选择分组变量（可选）', 'Select a grouping variable (optional)')}
      />
      {group && (
        <Choice
          name="invariance"
          label={tr('依次检验至', 'Test through')}
          options={{
            configural: tr('形态等价', 'Configural'),
            metric:
              estimator === 'WLSMV'
                ? tr('弱等价 · 阈值和载荷', 'Metric · Thresholds and loadings')
                : tr('弱等价 · 载荷', 'Metric · Loadings'),
            scalar: tr('强等价 · 截距', 'Scalar · Intercepts'),
            strict: tr('严格等价 · 残差', 'Strict · Residuals'),
          }}
        />
      )}
      {group && estimator === 'WLSMV' && (
        <p className="field-note">
          {tr(
            '含二分类题时请选形态、强或严格等价，阈值、载荷和截距需联合约束',
            'For binary items, choose configural, scalar or strict invariance. Thresholds, loadings and intercepts are constrained together',
          )}
        </p>
      )}
    </>
  )
}
export function CFA() {
  const tr = useText()

  return (
    <AnalysisForm
      calculate={cfaReport}
      defaults={{
        factors: [
          { name: 'F1', items: [] },
          { name: 'F2', items: [] },
        ],
        compare: false,
        estimator: 'MLR',
        missing: 'listwise',
        invariance: 'strict',
      }}
      note={tr('每个题目只归属一个因子', 'Assign each item to one factor')}
    >
      <BlockList factors />
      <CfaSettings />
    </AnalysisForm>
  )
}
