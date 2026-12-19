import { Button } from 'antd'

import { useStates } from '../../hooks/useStates'
import { downloadImage } from '../../lib/downloadImage'

interface PlotProps {
  plotId: string
  rendered: boolean
}

export function PlotActions({ plotId, rendered }: PlotProps) {
  const message = useStates((s) => s.messageApi)
  function save() {
    try {
      downloadImage(plotId)
      message?.success('图片保存成功')
    } catch (error) {
      message?.error(error instanceof Error ? error.message : '图片保存失败')
    }
  }
  return (
    <div className="mt-4 flex items-center gap-4">
      <Button block htmlType="submit" autoInsertSpace={false}>
        生成
      </Button>
      <Button block disabled={!rendered} onClick={save}>
        保存图片
      </Button>
    </div>
  )
}

export function Plot({ plotId, rendered }: PlotProps) {
  return (
    <div className="component-result">
      <div className="h-full w-full overflow-auto">
        <div className="h-full w-full" id={plotId} />
      </div>
      {!rendered && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-[var(--muted)]">
          请选择参数并点击生成
        </p>
      )}
    </div>
  )
}
