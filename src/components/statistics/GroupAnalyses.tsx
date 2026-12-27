import { Button, Form, Input, InputNumber } from 'antd'
import { X } from 'lucide-react'

import { useData } from '../../hooks/useData'
import { correlationCorrections } from '../../lib/calculates/adjust'
import { rankDirections } from '../../lib/calculates/analysisOptions'
import {
  crossReport,
  frequencyReport,
  spearmanReport,
} from '../../lib/calculates/categoricalReports'
import {
  factorialReport,
  type FactorialOptions,
  type MixedOptions,
} from '../../lib/calculates/factorialReport'
import { sortGroupLabels } from '../../lib/calculates/groups'
import { rankReport, type RankOptions, type RankKind } from '../../lib/calculates/rankReports'
import { AnalysisForm, Choice, Correction, VariableField } from './AnalysisForm'

export function Spearman() {
  return (
    <AnalysisForm
      calculate={spearmanReport}
      defaults={{ correction: 'none' }}
      note="至少选两列。等级请按顺序编码为数值，并列值使用平均秩。"
    >
      <VariableField name="variables" label="变量" multiple />
      <Choice name="correction" label="多重比较校正" options={correlationCorrections} />
    </AnalysisForm>
  )
}

function Counts() {
  return <VariableField name="count" label="频数列" placeholder="每行一条记录时留空" optional />
}

function Expectations() {
  const form = Form.useFormInstance()
  const variable = Form.useWatch<string>('variable')
  const kind = Form.useWatch<string>('kind')
  const rows = useData((s) => s.dataRows)
  if (kind !== 'custom') return null
  function fill() {
    const observed = rows.map((row) => row[variable]).filter((v) => v !== undefined)
    const categories = sortGroupLabels(
      new Set(observed.map(String)),
      observed.every((v) => typeof v === 'number'),
    )
    if (categories.length > 200) {
      form.setFields([{ name: 'variable', errors: ['批量填入最多支持 200 类，请检查变量'] }])
      return
    }
    form.setFieldValue(
      'expected',
      categories.map((category) => ({ category, weight: 1 })),
    )
  }
  return (
    <Form.List name="expected">
      {(fields, { add, remove }) => (
        <div className="mb-4 flex flex-col gap-2">
          <p className="text-xs leading-5 text-[var(--muted)]">
            按类别填写正权重，如 1、2、1。可补充样本中未出现的类别。
          </p>
          {fields.map(({ key, name }) => (
            <div className="flex gap-1" key={key}>
              <Form.Item
                className="mb-0! min-w-0 flex-1"
                name={[name, 'category']}
                rules={[{ required: true, message: '请填类别' }]}
              >
                <Input placeholder="类别" aria-label={`第 ${name + 1} 类名称`} />
              </Form.Item>
              <Form.Item
                className="mb-0!"
                name={[name, 'weight']}
                rules={[{ required: true, message: '请填权重' }]}
              >
                <InputNumber placeholder="权重" aria-label={`第 ${name + 1} 类权重`} />
              </Form.Item>
              <Button
                type="text"
                icon={<X size={15} />}
                aria-label={`删除第 ${name + 1} 类`}
                onClick={() => remove(name)}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button onClick={fill} disabled={!variable}>
              按观测类别填入
            </Button>
            <Button type="dashed" onClick={() => add({ weight: 1 })}>
              添加类别
            </Button>
          </div>
        </div>
      )}
    </Form.List>
  )
}

export function Frequency() {
  return (
    <AnalysisForm calculate={frequencyReport} defaults={{ kind: 'frequency' }}>
      <VariableField name="variable" label="分类变量" kind="group" />
      <Counts />
      <Choice
        name="kind"
        label="分析方式"
        options={{
          frequency: '频数与百分比',
          uniform: 'χ² 拟合优度 · 等比例',
          custom: 'χ² 拟合优度 · 自定义比例',
        }}
      />
      <Expectations />
    </AnalysisForm>
  )
}

export function CrossTab() {
  return (
    <AnalysisForm
      calculate={crossReport}
      note="显示行列百分比与期望频数。2 × 2 表自动附双侧 Fisher 精确检验、优势比和 φ 系数。"
    >
      <VariableField name="row" label="行变量" kind="group" />
      <VariableField name="column" label="列变量" kind="group" />
      <Counts />
    </AnalysisForm>
  )
}

export function RankTest({ kind }: { kind: RankKind }) {
  const paired = kind === 'wilcoxon' || kind === 'friedman'
  const multi = kind === 'kruskal' || kind === 'friedman'
  return (
    <AnalysisForm<RankOptions>
      calculate={(rows, values, signal) => rankReport(rows, values, kind, signal)}
      defaults={{ alternative: 'two.sided', correction: 'holm' }}
      note={
        paired ? '同一行代表同一名被试，按选择顺序比较。' : '数值组按升序、文本组按中文顺序比较。'
      }
    >
      {paired ? (
        <VariableField
          name="variables"
          label={multi ? '配对测量（至少三列）' : '配对测量（第一项、第二项）'}
          multiple
          limit={multi ? undefined : 2}
        />
      ) : (
        <>
          <VariableField name="value" label="数据变量" />
          <VariableField
            name="group"
            kind="group"
            label={multi ? '分组变量（至少三组）' : '分组变量（两组）'}
          />
        </>
      )}
      {multi ? (
        <Correction />
      ) : (
        <Choice name="alternative" label="检验方向" options={rankDirections} />
      )}
    </AnalysisForm>
  )
}

export function TwoWayAnova() {
  return (
    <AnalysisForm<FactorialOptions>
      calculate={factorialReport}
      defaults={{ correction: 'holm' }}
      note="每行一名被试。各组合都需要有观测。采用 III 型平方和，同时输出简单效应和交互图。"
    >
      <VariableField name="value" label="因变量" />
      <VariableField name="factorA" kind="group" label="组间因素 A" />
      <VariableField name="factorB" kind="group" label="组间因素 B" />
      <Correction />
    </AnalysisForm>
  )
}
export function MixedAnova() {
  return (
    <AnalysisForm<MixedOptions>
      calculate={factorialReport}
      defaults={{ correction: 'holm' }}
      note="每行一名被试，每次测量一列。仅使用所有测量都有值的被试。"
    >
      <VariableField name="group" kind="group" label="组间因素" />
      <VariableField
        name="variables"
        label="组内测量"
        multiple
        placeholder="按时间顺序选择至少两列"
      />
      <Correction />
    </AnalysisForm>
  )
}
