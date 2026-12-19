import { Form, Radio, Select } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { splitGroups } from '../../lib/calculates/groups'
import { vari, max, mean, median, min, mode, quantile, range, std, sum } from '../../lib/statistics'
import { markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

const metrics = {
  count: { label: '有效值数', compute: (rows: number[]) => rows.length },
  unique: { label: '唯一值数', compute: (rows: number[]) => new Set(rows).size },
  total: { label: '总和', compute: sum },
  mean: { label: '均值', compute: mean },
  median: { label: '中位数', compute: median },
  std: { label: '标准差', compute: (rows: number[]) => (rows.length > 1 ? std(rows) : undefined) },
  variance: {
    label: '方差',
    compute: (rows: number[]) => (rows.length > 1 ? vari(rows) : undefined),
  },
  q1: { label: 'Q1(25%分位数)', compute: (rows: number[]) => quantile(rows, 0.25) },
  q2: { label: 'Q2(50%分位数)', compute: (rows: number[]) => quantile(rows, 0.5) },
  q3: { label: 'Q3(75%分位数)', compute: (rows: number[]) => quantile(rows, 0.75) },
  mode: { label: '众数', compute: mode },
  min: { label: '最小值', compute: min },
  max: { label: '最大值', compute: max },
  range: { label: '极差', compute: range },
}
type AvailableStat = keyof typeof metrics
const STAT_OPTIONS = Object.entries(metrics).map(([value, { label }]) => ({ value, label }))

type Option = {
  /** 类别 */
  type: 'peer' | 'independent'
  /** 被试间变量名 */
  variable?: string
  /** 分组变量 */
  group?: string
  /** 被试内变量名 */
  variables?: string[]
  /** 统计量 */
  statistic: AvailableStat[]
}

export function Description() {
  const dataRows = useData((state) => state.dataRows)
  const isLargeData = useData((state) => state.isLargeData)
  const messageApi = useStates((state) => state.messageApi)
  const setStatResult = useStates((state) => state.setStatResult)

  useEffect(() => {
    setStatResult('')
  }, [setStatResult])
  const [disabled, setDisabled] = useState<boolean>(false)
  const handleCalculate = async (values: Option) => {
    try {
      messageApi?.loading('正在处理数据...', 0)
      if (isLargeData) await sleep()
      const timestamp = Date.now()
      const { type, variable, group, variables, statistic } = values
      let summary: string
      let labels: string[]
      let samples: number[][]
      if (type === 'peer') {
        if (!variables?.length) throw new Error('请选择变量')
        labels = variables
        samples = labels.map((name) =>
          dataRows.map((row) => row[name]).filter((v) => typeof v === 'number'),
        )
        summary = '各变量分别使用自身的有效数值记录。'
      } else {
        if (!variable || !group) throw new Error('请选择数据变量和分组变量')
        if (variable === group) throw new Error('请选择不同的数据变量和分组变量')
        const grouped = splitGroups(dataRows, variable, group)
        labels = grouped.groups
        samples = grouped.data
        summary = `按“${group}”分组，对“${variable}”进行描述统计。`
      }
      const table = samples.map((sample, i) => {
        const cells = statistic.map((key) => {
          const value = sample.length ? metrics[key].compute(sample) : undefined
          return key === 'count' || key === 'unique' ? String(value ?? 0) : markS(value)
        })
        return `| ${labels[i].replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ')} | ${cells.join(' | ')} |`
      })
      setStatResult(`
## 1 描述统计

${summary}

> 表 1 - 描述统计结果

| ${type === 'peer' ? '变量' : '组别'} | ${statistic.map((key) => metrics[key].label).join(' | ')} |
| :---: | ${statistic.map(() => ':---:').join(' | ')} |
${table.join('\n')}

${statistic.includes('mode') ? '多个观测均只出现一次时没有众数。并列时显示最小的众数。' : ''}
`)
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const [formType, setFormType] = useState<'peer' | 'independent'>('peer')

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleCalculate, values)}
          autoComplete="off"
          initialValues={{
            type: 'peer',
          }}
          disabled={disabled}
        >
          <Form.Item
            name="type"
            label="待描述统计的变量类型"
            rules={[{ required: true, message: '请选择待描述统计的变量类型' }]}
          >
            <Radio.Group
              className="w-full"
              block
              onChange={(e) => setFormType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="peer">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {formType === 'peer' ? (
            <Form.Item
              label="选择变量(可多选)"
              name="variables"
              rules={[{ required: true, message: '请选择变量' }]}
            >
              <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
            </Form.Item>
          ) : (
            <>
              <Form.Item
                label="选择数据变量"
                name="variable"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect placeholder="请选择数据变量" kind="numeric" />
              </Form.Item>
              <Form.Item
                label="分组变量"
                name="group"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect placeholder="请选择分组变量" kind="group" />
              </Form.Item>
            </>
          )}
          <Form.Item
            label="描述统计量(可多选)"
            name="statistic"
            rules={[{ required: true, message: '请选择描述统计量' }]}
          >
            <Select
              className="w-full"
              placeholder="请选择描述统计量"
              mode="multiple"
              options={STAT_OPTIONS}
            />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
