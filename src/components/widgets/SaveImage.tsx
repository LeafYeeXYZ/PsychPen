import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useStates } from '../../hooks/useStates'
import { downloadImage, type ImageFormat } from '../../lib/downloadImage'
import { Activity } from './Activity'

export function SaveImage({ plotId, disabled }: { plotId: string; disabled?: boolean }) {
  const tr = useText()
  const message = useStates((s) => s.messageApi)
  const [saving, setSaving] = useState(false)
  const [format, setFormat] = useState<ImageFormat>(300)
  const active = useRef<{ controller: AbortController; plotId: string } | null>(null)
  useEffect(() => {
    if (disabled || active.current?.plotId !== plotId) active.current?.controller.abort()
  }, [plotId, disabled])
  useEffect(() => () => active.current?.controller.abort(), [])
  async function save() {
    if (disabled || active.current) return
    const controller = new AbortController()
    active.current = { controller, plotId }
    setSaving(true)
    try {
      await downloadImage(plotId, controller.signal, format)
      message?.success(tr('已开始下载图片', 'Image download started'))
    } catch (error) {
      if (!controller.signal.aborted)
        message?.error(
          error instanceof Error ? error.message : tr('图片保存失败', 'Could not save the image.'),
        )
    } finally {
      active.current = null
      setSaving(false)
    }
  }
  return (
    <div className="save-figure">
      <select
        className="action-button"
        value={format}
        aria-label={tr('导出格式', 'Image format')}
        disabled={saving || disabled}
        onChange={(event) =>
          setFormat(
            event.currentTarget.value === 'svg'
              ? 'svg'
              : event.currentTarget.value === '600'
                ? 600
                : 300,
          )
        }
      >
        <option value={300}>PNG 300 dpi</option>
        <option value={600}>PNG 600 dpi</option>
        <option value="svg">SVG</option>
      </select>
      <button
        type="button"
        className="action-button"
        disabled={saving || disabled}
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
    </div>
  )
}
