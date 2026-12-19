import { Form, Radio } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { splitGroups } from '../../lib/calculates/groups'
import { KurtosisTest, SkewnessTest } from '../../lib/statistics'
import { markP, markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 类型 */
  type: 'independent' | 'paired'
  /** 被试内变量名 */
  variables?: string[]
  /** 被试间变量名 */
  variable?: string
  /** 分组 */
  group?: string
}

export function kurtosisSkewnessCalculator(config: {
  type: 'independent' | 'paired'
  variables?: string[]
  variable?: string
  group?: string
  data: number[][]
  groups?: string[]
}): string {
  const { type, variables, variable, group, data, groups } = config
  const paired = type === 'paired'
  const labels = paired ? variables : groups
  if (!labels?.length || labels.length !== data.length)
    throw new Error('请选择待检验的有效变量和组别')
  const rows = data.map((sample, i) => {
    const k = new KurtosisTest(sample)
    const s = new SkewnessTest(sample)
    const label = labels[i].replaceAll('|', '\\|').replaceAll(/\r?\n/g, ' ')
    return `| ${label} | ${sample.length} | ${markS(k.kurtosis)} | ${markS(k.z, k.p)} | ${markP(k.p)} | ${markS(s.skewness)} | ${markS(s.z, s.p)} | ${markP(s.p)} |`
  })
  return `
## 1 峰度和偏度检验

${paired ? '对各变量分别检验。' : `按“${group}”分组，检验“${variable}”在各组内的分布特征。`}原假设分别为超额峰度等于零、偏度等于零。显著性水平 α = 0.05。

> 表 1 - 峰度和偏度检验结果

| ${paired ? '变量' : '组别'} | 样本量 | 超额峰度 | z | p | 偏度 | z | p |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${rows.join('\n')}

p 值采用大样本正态近似。偏度描述分布的不对称性，超额峰度反映相对于正态分布的尾部特征。请结合样本量与分布图解读。
`
}

export function KurtosisSkewness() {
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
      const { variables, variable, group, type } = values
      if (type === 'paired') {
        if (!variables?.length) {
          throw new Error('请选择变量')
        }
        const data: number[][] = variables.map((columnName) =>
          dataRows.map((row) => row[columnName]).filter((v) => typeof v === 'number'),
        )
        setStatResult(kurtosisSkewnessCalculator({ type, variables, data }))
      } else {
        if (!(variable && group)) {
          throw new Error('请选择数据变量和分组变量')
        }
        const { groups, data } = splitGroups(dataRows, variable, group)
        setStatResult(
          kurtosisSkewnessCalculator({
            type,
            variable,
            group,
            data,
            groups,
          }),
        )
      }
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const [type, setType] = useState<'independent' | 'paired'>('paired')

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleCalculate, values)}
          autoComplete="off"
          initialValues={{
            type: 'paired',
          }}
          disabled={disabled}
        >
          <Form.Item
            name="type"
            label="待检验变量类型"
            rules={[{ required: true, message: '请选择待检验变量类型' }]}
          >
            <Radio.Group
              className="w-full"
              block
              onChange={(e) => setType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="paired">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {type === 'paired' ? (
            <Form.Item
              label="变量(可多选)"
              name="variables"
              rules={[{ required: true, message: '请选择变量' }]}
            >
              <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
            </Form.Item>
          ) : (
            <>
              <Form.Item
                label="数据变量"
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
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
