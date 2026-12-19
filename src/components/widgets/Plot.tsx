import { Button } from 'antd'
import { getInstanceByDom } from 'echarts/core'

import { useStates } from '../../hooks/useStates'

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

/**
 * 把当前 echarts 图表保存为图片
 */
function downloadImage(id: string) {
  const host = document.getElementById(id)
  const ele = host?.firstChild
  if (!(ele instanceof HTMLElement)) {
    throw new Error('图表元素不存在')
  }
  let url: string
  if (ele instanceof HTMLCanvasElement) {
    url = ele.toDataURL('image/png')
  } else {
    const chart = host && getInstanceByDom(host)
    if (!chart) throw new Error('图表尚未生成')
    // 高于设备像素比时 zrender 只重绘二维元素，三维图要保留 WebGL 图层。
    const pixelRatio = Object.hasOwn(chart.getOption(), 'grid3D') ? chart.getDevicePixelRatio() : 2
    url = chart.getDataURL({ type: 'png', pixelRatio })
  }
  const a = document.createElement('a')
  a.href = url
  a.download = 'psychpen.png'
  a.click()
}
