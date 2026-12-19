import { Form, Radio } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { LeveneTest as T } from '../../lib/statistics'
import { markP, markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 类别 */
  type: 'paired' | 'independent'
  /** 被试间变量名 */
  variable?: string
  /** 被试内变量名 */
  variables?: string[]
  /** 分组变量 */
  group?: string
  /** 中心化方法 */
  center: 'mean' | 'median'
}

export function leveneTestCalculator(config: {
  type: 'paired' | 'independent'
  variables?: string[]
  variable?: string
  group?: string
  center: 'mean' | 'median'
  data: number[]
  groups: string[]
}): string {
  const { type, variables, variable, group, center, data, groups } = config
  const m = new T(data, groups, center)
  return `
## 1 Levene 检验

对被试${type === 'independent' ? '间' : '内'}变量${type === 'independent' ? `"${variable}" (分组变量: "${group}")` : variables?.map((v) => `"${v}"`).join(', ')}进行 Levene's Test (方差齐性检验). 原假设 (H<sub>0</sub>) 为"各${type === 'independent' ? '组' : '变量'}满足方差齐性".

结果如表 1 所示.

> 表 1 - Levene's Test 结果

| 自由度 | F (w) | p |
| :---: | :---: | :---: |
| ${m.dfB}, ${m.dfW} | ${markS(m.w, m.p)} | ${markP(m.p)} |

## 2 描述统计

对被试${type === 'independent' ? '间' : '内'}变量${type === 'independent' ? `"${variable}" (分组变量: "${group}")` : variables?.map((v) => `"${v}"`).join(', ')}进行描述统计. 中心化方法为基于${center === 'mean' ? '均值' : '中位数'} (注: 此处中心化指离中心的"距离" (即差异的绝对值)).

结果如表 2 所示.

> 表 2 - 描述统计结果

| ${type === 'independent' ? '组别' : '变量'} | 样本量 | 原始均值 | 原始中位数 | 中心化均值 | 中心化中位数 |
| :---: | :---: | :---: | :---: | :---: | :---: |
${m.groups
  .map(
    (groupLabel, index) =>
      `| ${groupLabel} | ${m.groupsCount[index]} | ${markS(m.groupsMeanR[index])} | ${markS(m.groupsMedianR[index])} | ${markS(m.groupsMeanC[index])} | ${markS(m.groupsMedianC[index])} |`,
  )
  .join('\n')}
  `
}

export function LeveneTest() {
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
      const { type, variable, variables, group, center } = values
      let groups: string[]
      let value: number[]
      // 处理被试间变量
      if (type === 'independent') {
        if (!(variable && group)) {
          throw new Error('请选择数据变量和分组变量')
        }
        const filteredRows = dataRows.filter(
          (row) => typeof row[variable] === 'number' && row[group] !== undefined,
        )
        groups = filteredRows.map((row) => String(row[group]))
        value = filteredRows.map((row) => numericValue(row[variable]))
      } else {
        if (!variables?.length) {
          throw new Error('请选择变量')
        }
        groups = []
        value = []
        for (const columnName of variables) {
          const filteredRows = dataRows.filter((row) => typeof row[columnName] === 'number')
          for (const row of filteredRows) {
            groups.push(columnName)
            value.push(numericValue(row[columnName]))
          }
        }
      }
      setStatResult(
        leveneTestCalculator({
          type,
          variable,
          variables,
          group,
          center,
          data: value,
          groups,
        }),
      )
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const [formType, setFormType] = useState<'paired' | 'independent'>('paired')

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleCalculate, values)}
          autoComplete="off"
          initialValues={{
            center: 'mean',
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
              onChange={(e) => setFormType(e.target.value)}
              optionType="button"
              buttonStyle="solid"
            >
              <Radio value="paired">被试内变量</Radio>
              <Radio value="independent">被试间变量</Radio>
            </Radio.Group>
          </Form.Item>
          {formType === 'paired' ? (
            <Form.Item
              label="选择变量(至少两个)"
              name="variables"
              rules={[
                { required: true, message: '请选择变量' },
                { type: 'array', min: 2, message: '至少选择两个变量' },
              ]}
            >
              <VariableSelect placeholder="请选择变量" mode="multiple" kind="numeric" />
            </Form.Item>
          ) : (
            <>
              <Form.Item
                label="选择数据变量"
                name="variable"
                rules={[
                  { required: true, message: '请选择数据变量' },
                  { type: 'string', message: '只能选择一个数据变量' },
                ]}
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
            name="center"
            label="中心化方法"
            rules={[{ required: true, message: '请选择中心化方法' }]}
          >
            <Radio.Group className="w-full" block optionType="button" buttonStyle="solid">
              <Radio value="mean">均值</Radio>
              <Radio value="median">中位数</Radio>
            </Radio.Group>
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
