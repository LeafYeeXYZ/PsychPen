import { useAnalysisState } from '../../hooks/useAnalysisState'
import { useText } from '../../hooks/useLanguage'
import type { ClusteringOptions } from '../../lib/calculates/clusteringReport'
import { clusteringReport } from '../../lib/calculates/runMultivariate'
import { dateSeed } from '../../lib/utils'
import { Field, useFormStore, useWatch } from '../controls/Form'
import type { FormStore } from '../controls/formStore'
import { NumberInput, RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'
import { VariableSelect } from '../widgets/VariableSelect'
import { AnalysisForm, IntegerField, Seed } from './AnalysisForm'

function Settings() {
  const tr = useText()
  const form = useFormStore()
  const hierarchical = useWatch('method') === 'hierarchical'
  const manhattan = useWatch('metric') === 'manhattan'
  const count = useWatch<number>('clusters')
  const clusters = (
    <IntegerField name="clusters" label={tr('类别数', 'Clusters')} min={2} max={30} />
  )
  if (hierarchical)
    return (
      <>
        <Field name="metric" label={tr('距离', 'Distance')}>
          <RadioGroup
            options={[
              { value: 'euclidean', label: tr('欧氏距离', 'Euclidean') },
              { value: 'manhattan', label: tr('曼哈顿距离', 'Manhattan') },
            ]}
            onChange={(metric) => {
              if (metric === 'manhattan' && form.read('linkage') === 'ward')
                form.setFieldValue('linkage', 'average')
            }}
          />
        </Field>
        <Field name="linkage" label={tr('联结方法', 'Linkage')}>
          <Select
            options={[
              {
                value: 'ward',
                label: manhattan ? tr('Ward（仅欧氏距离）', 'Ward (Euclidean only)') : 'Ward',
                disabled: manhattan,
              },
              { value: 'average', label: tr('平均联结', 'Average') },
              { value: 'single', label: tr('最短联结', 'Single') },
              { value: 'complete', label: tr('最长联结', 'Complete') },
            ]}
          />
        </Field>
        {clusters}
      </>
    )
  return (
    <>
      <div className="bootstrap-fields">
        {clusters}
        <Field name="compareTo" label={tr('比较上限', 'Compare up to')}>
          <NumberInput
            integer
            min={count && count >= 2 && count <= 30 ? count : 2}
            max={30}
            placeholder={tr('自动', 'Auto')}
          />
        </Field>
      </div>
      <div className="bootstrap-fields">
        <IntegerField name="starts" label={tr('随机起点数', 'Random starts')} min={1} max={100} />
        <Seed />
      </div>
    </>
  )
}

function TreeCut({
  form,
  submit,
}: {
  form: FormStore<ClusteringOptions>
  submit: (values: ClusteringOptions) => void
}) {
  const tr = useText()
  const tree = useAnalysisState((s) => s.chart?.dendrogram)
  const previous: Partial<ClusteringOptions> = useAnalysisState((s) => s.initialValues)
  const { method, scale, variables, metric, linkage } = previous
  if (!tree || method !== 'hierarchical' || !scale || !variables) return null
  return (
    <label className="flex items-center gap-2 pb-2 text-sm">
      {tr('类别数', 'Clusters')}
      <Select
        className="w-24!"
        value={tree.clusters}
        options={Array.from({ length: Math.min(30, tree.cases.length - 1) - 1 }, (_, i) => ({
          value: i + 2,
          label: String(i + 2),
        }))}
        onChange={(clusters) => {
          // Recut the displayed tree with its original variables and linkage.
          const values = { method, scale, variables, metric, linkage, clusters }
          form.setFieldsValue(values)
          submit(values)
        }}
      />
    </label>
  )
}

export function Clustering() {
  const tr = useText()
  return (
    <AnalysisForm
      chartControls={TreeCut}
      calculate={clusteringReport}
      defaults={{
        method: 'kmeans',
        scale: 'z',
        clusters: 2,
        starts: 10,
        seed: dateSeed(),
        metric: 'euclidean',
        linkage: 'ward',
      }}
    >
      <Field name="method" label={tr('聚类方法', 'Method')}>
        <RadioGroup
          options={[
            { value: 'kmeans', label: 'K-means' },
            { value: 'hierarchical', label: tr('层次聚类', 'Hierarchical') },
          ]}
        />
      </Field>
      <Field
        name="variables"
        label={tr('聚类变量', 'Clustering variables')}
        rules={[
          {
            required: true,
            type: 'array',
            min: 2,
            message: tr('请至少选择两个变量', 'Choose at least two variables.'),
          },
        ]}
        extra={tr(
          '散点图显示前两个变量的原始值',
          'The scatterplot uses the first two variables in their original units.',
        )}
      >
        <VariableSelect
          kind="numeric"
          mode="multiple"
          allowClear
          placeholder={tr('选择至少两个数值变量', 'Select at least two numeric variables')}
        />
      </Field>
      <Field name="scale" label={tr('变量量尺', 'Scale')}>
        <RadioGroup
          options={[
            { value: 'z', label: tr('标准化', 'Standardize') },
            { value: 'raw', label: tr('原始值', 'Raw values') },
          ]}
        />
      </Field>
      <Settings />
    </AnalysisForm>
  )
}
