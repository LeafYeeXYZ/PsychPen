import { Form } from 'antd'

import { useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { useText } from '../../hooks/useLanguage'
import { usePlot } from '../../hooks/usePlot'
import { FormPanel } from '../widgets/FormPanel'
import { Plot, PlotActions } from '../widgets/Plot'
import { ScatterFields, dotSizes, type ScatterOptions } from './ScatterFields'
import { prepare3DPlot } from './webgl'

type Option = ScatterOptions & { zVar: string; zLabel?: string }

export function ThreeDScatterPlot() {
  const tr = useText()

  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  function generate(values: Option) {
    const { xVar, yVar, zVar, xLabel, yLabel, zLabel, dotSize } = values
    const points = dataRows
      .filter(
        (row) =>
          typeof row[xVar] === 'number' &&
          typeof row[yVar] === 'number' &&
          typeof row[zVar] === 'number',
      )
      .map((row) => [row[xVar], row[yVar], row[zVar]])
    if (!points.length)
      throw new Error(tr('没有可绘制的完整数值记录', 'No complete numeric cases to plot.'))
    const { axisStyle, viewControl, render } = prepare3DPlot(plotId, 220)
    render({
      xAxis3D: {
        name: xLabel || xVar,
        ...axisStyle,
      },
      yAxis3D: {
        name: yLabel || yVar,
        ...axisStyle,
      },
      zAxis3D: {
        name: zLabel || zVar,
        ...axisStyle,
      },
      grid3D: {
        viewControl,
      },
      // @ts-expect-error echarts-gl 没有提供类型定义
      series: [
        {
          type: 'scatter3D',
          symbolSize: dotSize,
          data: points,
        },
      ],
    })
  }

  const { plot, formProps } = usePlot<Option>(plotId, generate, {
    dotSize: dotSizes.spatial,
  })

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option> {...formProps} className="w-full" layout="vertical" autoComplete="off">
          <ScatterFields kind="spatial" />
          <PlotActions {...plot} />
        </Form>
      </FormPanel>

      <Plot {...plot} />
    </div>
  )
}
