import { Form, Select } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData.ts'
import { useStates } from '../../hooks/useStates.ts'
import { submit } from '../../lib/actions'
import { numericValue } from '../../lib/checkers'
import { OneWayAnova, std } from '../../lib/statistics'
import { markBonferroniP, markP, markS, sleep } from '../../lib/utils.ts'
import { Report, ReportActions } from '../widgets/Report'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 因变量 */
  value: string
  /** 分组变量 */
  group: string
  /** 事后检验方法 */
  method: ('Scheffe' | 'Bonferroni' | 'Tukey')[]
}
const METHODS = {
  Scheffe: 'Scheffe 事后检验',
  Bonferroni: 'Bonferroni 事后检验',
  Tukey: "Tukey's HSD 事后检验",
}

export function OneWayANOVA() {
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
      const { value, group, method } = values
      const filteredRows = dataRows.filter(
        (row) => typeof row[value] === 'number' && typeof row[group] !== 'undefined',
      )
      const valueData = filteredRows.map((row) => numericValue(row[value]))
      const groupData = filteredRows.map((row) => String(row[group]))
      const m = new OneWayAnova(valueData, groupData)
      const scheffe = method?.includes('Scheffe') ? m.scheffe() : undefined
      const bonferroni = method?.includes('Bonferroni') ? m.bonferroni() : undefined
      if (method?.includes('Tukey') && m.groupsCount.some((count) => count !== m.groupsCount[0])) {
        throw new Error("Tukey's HSD 要求每组样本量相等, 请移除此检验后重试")
      }
      const tukey = method?.includes('Tukey') ? m.tukey() : undefined
      setStatResult(`
## 1 单因素方差分析	

对被试间变量"${value}" (分组变量: "${group}") 进行单因素方差分析 (One-way ANOVA). 原假设 (H<sub>0</sub>) 为"各组均值相等". 显著性水平 (α) 为 0.05.

结果如表 1 和表 2 所示.

> 表 1 - 单因素方差分析结果

| 样本量 | 水平数 | 自由度 (组间/组内) | F | p | η² | Conhen's f |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| ${m.dfT + 1} | ${m.dfB + 1} | ${m.dfB} / ${m.dfW} | ${markS(m.f, m.p)} | ${markP(m.p)} | ${markS(m.r2)} | ${markS(m.cohenF)} |

> 表 2 - 分析细节

| 误差项 | 自由度 (df) | 平方和 (SS) | 均方 (MS) |
| :---: | :---: | :---: | :---: |
| 总和 (T) | ${m.dfT} | ${markS(m.SSt)} | ${markS(m.MSt)} |
| 组间 (B) | ${m.dfB} | ${markS(m.SSb)} | ${markS(m.MSb)} |
| 组内 (W) | ${m.dfW} | ${markS(m.SSw)} | ${markS(m.MSw)} |

## 2 描述统计

对被试间变量"${value}" (分组变量: "${group}") 进行分组描述统计.

结果如表 3 所示.

> 表 3 - 分组描述统计

| 组别 | 计数 | 均值 | 标准差 | 总和 |
| :---: | :---: | :---: | :---: | :---: |
${m.groups
  .map(
    (groupLabel, index) =>
      `| ${groupLabel} | ${m.groupsCount[index]} | ${markS(m.groupsMean[index])} | ${markS(
        std(m.values[index], true, m.groupsMean[index]),
      )} | ${markS(m.groupsSum[index])} |`,
  )
  .join('\n')}

## 3 组间差异

对被试间变量"${value}" (分组变量: "${group}") 进行组间差异分析${
        scheffe ? '; 进行 Scheffe 事后检验' : ''
      }${
        bonferroni
          ? `; 进行 Bonferroni 事后检验, 使用 MS<sub>within</sub> 代替 S<sub>p</sub><sup>2</sup> (检验更严格), 临界显著性水平应为 ${bonferroni[0].sig.toFixed(4).slice(1)} (即 0.05 除以成对比较次数)`
          : ''
      }${
        tukey
          ? `; 进行 Tukey's HSD 事后检验, 均值差异显著的临界值 HSD = ${markS(tukey[0].HSD)}`
          : ''
      }.

结果如表 4 所示.

> 表 4 - 组间差异

| 组A | 组B | 均值差异 | Cohen's d |${
        scheffe ? ' Scheffe F | Scheffe p |' : ''
      }${bonferroni ? ' Bonferroni t | Bonferroni p |' : ''}${tukey ? ' Tukey q | Tukey p |' : ''}
| :---: | :---: | :---: | :---: |${scheffe ? ' :---: | :---: |' : ''}${
        bonferroni ? ' :---: | :---: |' : ''
      }${tukey ? ' :---: | :---: |' : ''}
${m.cohenD
  .map(
    (row) =>
      `| ${row.groupA} | ${row.groupB} | ${markS(row.diff)} | ${markS(row.d)} |${
        scheffe
          ? ` ${markS(scheffe.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.f, scheffe.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.p)} | ${markP(scheffe.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.p)} |`
          : ''
      }${
        bonferroni
          ? ` ${markS(bonferroni.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.t)} | ${markBonferroniP(bonferroni.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.p, bonferroni[0].sig)} |`
          : ''
      }${
        tukey
          ? ` ${markS(tukey.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.q, tukey.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.p)} | ${markP(tukey.find((v) => v.groupA === row.groupA && v.groupB === row.groupB)?.p)} |`
          : ''
      }`,
  )
  .join('\n')}
			`)
      messageApi?.destroy()
      messageApi?.success(`数据处理完成, 用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messageApi?.destroy()
      messageApi?.error(`数据处理失败: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, handleCalculate, values)}
          autoComplete="off"
          disabled={disabled}
        >
          <Form.Item
            label="因变量"
            name="value"
            rules={[
              { required: true, message: '请选择因变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('group')) {
                    return Promise.reject('因变量和分组变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择因变量" kind="numeric" />
          </Form.Item>
          <Form.Item
            label="分组变量"
            name="group"
            rules={[
              { required: true, message: '请选择分组变量' },
              ({ getFieldValue }) => ({
                validator: (_, value) => {
                  if (value === getFieldValue('value')) {
                    return Promise.reject('因变量和分组变量不能相同')
                  }
                  return Promise.resolve()
                },
              }),
            ]}
          >
            <VariableSelect placeholder="请选择分组变量" kind="group" />
          </Form.Item>
          <Form.Item label="事后检验方法(可多选/留空)" name="method">
            <Select
              className="w-full"
              placeholder="请选择事后检验方法"
              mode="multiple"
              options={Object.entries(METHODS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <ReportActions />
        </Form>
      </div>

      <Report />
    </div>
  )
}
