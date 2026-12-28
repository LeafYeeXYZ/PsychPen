import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { uiText } from '../../lib/uiText'
import type { Preview } from '../../tools/executeTool'
import { Expression } from '../widgets/Expression'

export interface Pending {
  preview: Preview
  resolve: (approved: boolean) => void
}

export function ActionPreview({ preview }: { preview: Preview }) {
  return (
    <>
      <p>{uiText(preview.summary)}</p>
      {preview.expression && <Expression value={preview.expression} />}
      {preview.code && (
        <pre className="max-h-56 overflow-auto border p-2 text-xs">{preview.code}</pre>
      )}
    </>
  )
}

export function ToolCall({ pending }: { pending: Pending }) {
  const tr = useText()

  const disabled = useStates((s) => s.disabled)
  return (
    <article
      className="agent-entry agent-tool bd"
      aria-label={tr('等待确认', 'Waiting for confirmation')}
    >
      <strong>{pending.preview.label}</strong>
      <ActionPreview preview={pending.preview} />
      <div className="flex flex-wrap gap-2">
        <button
          className="paper-button primary"
          disabled={disabled}
          onClick={() => pending.resolve(true)}
        >
          {pending.preview.code
            ? tr('确认执行代码并导出', 'Run code and export')
            : tr('确认{0}', 'Confirm: {0}', pending.preview.label)}
        </button>
        <button className="paper-button" onClick={() => pending.resolve(false)}>
          {tr('拒绝并停止', 'Decline and stop')}
        </button>
      </div>
    </article>
  )
}
