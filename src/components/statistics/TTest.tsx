import { Form } from 'antd'
import { useEffect, useState } from 'react'

import { useData } from '../../hooks/useData'
import { useStates } from '../../hooks/useStates'
import { submit } from '../../lib/actions'
import { twoGroups } from '../../lib/calculates/groups'
import { tTestReport, type TOptions } from '../../lib/calculates/tTest'
import { sleep } from '../../lib/utils'
import { Report, ReportActions } from '../widgets/Report'
import { TestInputs } from '../widgets/TestInputs'
import { VariableSelect } from '../widgets/VariableSelect'

type Kind = 'one' | 'paired' | 'independent' | 'welch'
type Values = TOptions & {
  variable: string
  variable1: string
  variable2: string
  dataVar: string
  groupVar: string
}

function GroupOrder() {
  const rows = useData((s) => s.dataRows)
  const dataVar: unknown = Form.useWatch('dataVar')
  const groupVar: unknown = Form.useWatch('groupVar')
  if (typeof dataVar !== 'string' || typeof groupVar !== 'string') return null
  let hint: string
  try {
    const { group1label, group2label } = twoGroups(rows, dataVar, groupVar)
    hint = `均值差按“${group1label}”减“${group2label}”计算`
  } catch (error) {
    hint = error instanceof Error ? error.message : '无法分组'
  }
  return (
    <p className="mb-4 text-sm break-all text-[var(--muted)]" role="status">
      {hint}
    </p>
  )
}

export function TTest({ kind }: { kind: Kind }) {
  const rows = useData((s) => s.dataRows)
  const large = useData((s) => s.isLargeData)
  const messages = useStates((s) => s.messageApi)
  const show = useStates((s) => s.setStatResult)
  const [disabled, setDisabled] = useState(false)
  useEffect(() => show(''), [show])
  async function calculate(values: Values) {
    const timestamp = Date.now()
    show('')
    try {
      messages?.loading('正在处理数据…', 0)
      if (large) await sleep()
      const result = tTestReport(rows, { ...values, kind })
      if (rows !== useData.getState().dataRows) throw new Error('数据已更新，请重新计算')
      show(result)
      messages?.destroy()
      messages?.success(`数据处理完成，用时 ${Date.now() - timestamp} 毫秒`)
    } catch (error) {
      messages?.destroy()
      messages?.error(error instanceof Error ? error.message : String(error))
    }
  }
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Values>
          className="w-full overflow-auto py-4"
          layout="vertical"
          onFinish={(values) => submit(setDisabled, calculate, values)}
          autoComplete="off"
          initialValues={{ expect: 0, alternative: 'two.sided', alpha: 0.05 }}
          disabled={disabled}
        >
          {kind === 'one' ? (
            <Form.Item
              label="选择变量"
              name="variable"
              rules={[{ required: true, message: '请选择变量' }]}
            >
              <VariableSelect placeholder="请选择变量" kind="numeric" />
            </Form.Item>
          ) : kind === 'paired' ? (
            <>
              <Form.Item
                label="配对变量 A"
                name="variable1"
                rules={[{ required: true, message: '请选择配对变量 A' }]}
              >
                <VariableSelect placeholder="请选择配对变量" kind="numeric" />
              </Form.Item>
              <Form.Item
                label="配对变量 B（检验 A − B）"
                name="variable2"
                rules={[{ required: true, message: '请选择配对变量 B' }]}
              >
                <VariableSelect placeholder="请选择配对变量" kind="numeric" />
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item
                label="选择数据变量"
                name="dataVar"
                rules={[{ required: true, message: '请选择数据变量' }]}
              >
                <VariableSelect placeholder="请选择数据变量" kind="numeric" />
              </Form.Item>
              <Form.Item
                label="选择分组变量"
                name="groupVar"
                rules={[{ required: true, message: '请选择分组变量' }]}
              >
                <VariableSelect placeholder="请选择分组变量" kind="group" />
              </Form.Item>
              <GroupOrder />
            </>
          )}
          <TestInputs />
          <ReportActions />
        </Form>
      </div>
      <Report />
    </div>
  )
}
