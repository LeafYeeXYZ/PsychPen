import { Download } from 'lucide-react'
import { useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { downloadImage } from '../../lib/downloadImage'
import { Activity } from './Activity'

export function SaveImage({ plotId, disabled }: { plotId: string; disabled?: boolean }) {
  const tr = useText()

  const message = useStates((s) => s.messageApi)
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    try {
      await downloadImage(plotId)
      message?.success(tr('已开始下载图片', 'Image download started'))
    } catch (error) {
      message?.error(
        error instanceof Error ? error.message : tr('图片保存失败', 'Could not save the image.'),
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <button
      type="button"
      className="action-button self-end"
      disabled={disabled || saving}
      onClick={() => void save()}
    >
      {saving ? (
        <Activity label={tr('正在保存', 'Saving')} variant="inline" />
      ) : (
        <>
          <Download size={16} aria-hidden />
          {tr('保存图片', 'Save image')}
        </>
      )}
    </button>
  )
}
