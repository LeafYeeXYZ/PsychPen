import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'

import type { Message } from '../../agent/completion'
import { prepareHistory } from '../../agent/history'
import { limited, type Sharing } from '../../agent/prompt'
import { sharedSnapshot } from '../../agent/turn'
import { useAssistant } from '../../hooks/useAssistant'
import { useData } from '../../hooks/useData'
import { SheetDialog } from '../widgets/SheetDialog'

function preview(draft: Sharing, input: string, messages: Message[]) {
  try {
    const prepared = prepareHistory(
      [...messages, { role: 'user', id: 'preview', content: input }],
      sharedSnapshot(draft),
    )
    return JSON.stringify(
      { messages: prepared.messages, 待压缩的早期对话: prepared.archive },
      null,
      2,
    )
  } catch (e) {
    return e instanceof Error ? e.message : '消息超出长度限制'
  }
}

export function ContextPreview({
  input,
  messages,
  sharing,
  apply,
  close,
}: {
  input: string
  messages: Message[]
  sharing: Sharing
  apply: (s: Sharing) => void
  close: () => void
}) {
  const [draft, set] = useState(sharing)
  const [search, find] = useState('')
  const ai = useAssistant((s) => s.ai)
  const cols = useData((s) => s.dataCols)
  const changed = JSON.stringify(sharing) !== JSON.stringify(draft)
  const list = cols.map((c) => c.name).filter((n) => n.includes(search))
  const selected = new Set(draft.variables)
  const privateMode = limited(draft)
  return (
    <SheetDialog
      title={
        <>
          <ShieldCheck size={18} aria-hidden />
          本轮会发给模型的内容
        </>
      }
      close={close}
      compact
    >
      <div className="sheet-body">
        <p>
          发往 {ai?.endpoint} · {ai?.model}
          。以下预览包括问题、工作区摘要和本轮使用的对话。另有固定系统说明
          {privateMode ? '' : '与工具定义'}，长对话可能先发给同一模型压缩。
        </p>
        <div className="grid gap-2">
          <label>
            <input
              type="checkbox"
              checked={!draft.variables}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? { ...draft, variables: undefined }
                    : { variables: [], filter: false, reports: false },
                )
              }
            />{' '}
            允许所有变量摘要
          </label>
          {draft.variables && (
            <div>
              <input
                className="w-full border p-2"
                aria-label="查找要分享的变量"
                placeholder="查找要分享的变量"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              <p>已选 {selected.size} 列 · 每次显示前 40 个匹配。请同时核对列名及缺失编码。</p>
              <div className="grid max-h-40 grid-cols-2 gap-2 overflow-auto">
                {list.slice(0, 40).map((name) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={selected.has(name)}
                      onChange={(e) => {
                        if (e.target.checked) selected.add(name)
                        else selected.delete(name)
                        set({ ...draft, variables: [...selected] })
                      }}
                    />{' '}
                    {name}
                  </label>
                ))}
              </div>
            </div>
          )}
          <label>
            <input
              type="checkbox"
              checked={draft.filter}
              disabled={!!draft.variables}
              onChange={(e) =>
                set({
                  ...draft,
                  filter: e.target.checked,
                  reports: e.target.checked && draft.reports,
                })
              }
            />{' '}
            分享筛选表达式
          </label>
          <label>
            <input
              type="checkbox"
              checked={draft.reports}
              disabled={!draft.filter || !!draft.variables}
              onChange={(e) => set({ ...draft, reports: e.target.checked })}
            />{' '}
            允许调用工具读取报告、分析和绘图
          </label>
        </div>
        <p>
          {privateMode
            ? '选择部分变量时同时隐藏筛选表达式。限制任一项后关闭所有工具，仍发送页面、行数和你自己输入的内容。'
            : '模型可按需读取更多摘要或报告。工具返回的实际内容会在后续请求中发送。修改数据与导出仍需确认。'}
        </p>
        {changed && !!messages.length && (
          <p className="sheet-warning">
            变更分享范围会清空本次对话，保留输入框。已经发出的内容无法撤回。
          </p>
        )}
        <pre className="max-h-64 overflow-auto">
          {preview(draft, input, changed ? [] : messages)}
        </pre>
        <p>设置用于本次助手会话。页面或数据变化后，发送前请重新预览。</p>
      </div>
      <div className="sheet-foot sheet-actions justify-end">
        <button type="button" className="action-button" onClick={close}>
          返回
        </button>
        {changed && (
          <button
            type="button"
            className="action-button primary"
            onClick={() => {
              apply(draft)
              close()
            }}
          >
            {messages.length ? '清空对话并应用' : '应用分享范围'}
          </button>
        )}
      </div>
    </SheetDialog>
  )
}
