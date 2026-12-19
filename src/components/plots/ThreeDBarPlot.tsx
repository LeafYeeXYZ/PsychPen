import { Form, InputNumber, Select, Space } from 'antd'

import { useChartId } from '../../hooks/useChart'
import { useData } from '../../hooks/useData.ts'
import { usePlot } from '../../hooks/usePlot'
import { statisticOptions } from '../../lib/plots/options'
import { spatialBarData, formatPlotValue, type Statistic } from '../../lib/plots/seriesData'
import { max, min } from '../../lib/statistics'
import { Plot, PlotActions } from '../widgets/Plot'
import { AxisFields } from './ScatterFields'
import { prepare3DPlot } from './webgl'

type Option = {
  /** X轴(分类)变量 */
  xVar: string
  /** Y轴(分类)变量 */
  yVar: string
  /** Z轴(数据)变量 */
  zVar: string
  /** 自定义 x轴 标签 */
  xLabel?: string
  /** 自定义 y轴 标签 */
  yLabel?: string
  /** 自定义 z轴 标签 */
  zLabel?: string
  /** 统计量 */
  statistic: Statistic
  /** 柱状图透明度 */
  opacity: number // 默认 0.4
}

export function ThreeDBarPlot() {
  const dataRows = useData((state) => state.dataRows)
  const plotId = useChartId()
  const { rendered, formProps } = usePlot<Option>(plotId, generate, {
    statistic: 'mean',
    opacity: 0.4,
  })
  function generate(values: Option) {
    const { xVar, yVar, zVar, xLabel, yLabel, zLabel, statistic, opacity } = values
    const { x, y, z } = spatialBarData(dataRows, xVar, yVar, zVar, statistic)
    const { axisStyle, viewControl, render } = prepare3DPlot(plotId, 235)
    render({
      xAxis3D: {
        name: xLabel || xVar,
        type: 'category',
        ...axisStyle,
        data: x,
      },
      yAxis3D: {
        name: yLabel || yVar,
        type: 'category',
        ...axisStyle,
        data: y,
      },
      zAxis3D: {
        name: zLabel || zVar,
        type: 'value',
        ...axisStyle,
      },
      grid3D: {
        boxWidth: 144,
        viewControl,
        boxDepth: 80,
        light: {
          main: {
            intensity: 1.2,
          },
          ambient: {
            intensity: 0.3,
          },
        },
      },
      visualMap: {
        max: max(z.map((item) => item[2])),
        min: min(z.map((item) => item[2])),
        inRange: {
          color: [
            '#313695',
            '#4575b4',
            '#74add1',
            '#abd9e9',
            '#e0f3f8',
            '#ffffbf',
            '#fee090',
            '#fdae61',
            '#f46d43',
            '#d73027',
            '#a50026',
          ],
        },
      },
      tooltip: {
        renderMode: 'richText',
        show: true,
        formatter: (params) => {
          if (Array.isArray(params) || !Array.isArray(params.value)) return ''
          const [a, b, c] = params.value.map(Number)
          return `${xLabel || xVar}: ${x[a]}\n${yLabel || yVar}: ${y[b]}\n${zLabel || zVar}: ${formatPlotValue(c)}`
        },
      },
      // @ts-expect-error echarts-gl 没有提供类型定义
      series: [
        {
          type: 'bar3D',
          data: z,
          shading: 'color',
          label: {
            show: false,
            fontSize: 16,
            borderWidth: 1,
          },
          itemStyle: {
            opacity,
          },
          emphasis: {
            label: {
              fontSize: 20,
              color: '#900',
            },
            itemStyle: {
              color: '#900',
            },
          },
        },
      ],
    })
  }
  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
          {...formProps}
        >
          <AxisFields kind="bar3D" />
          <Form.Item label="柱状图统计量和透明度">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="statistic"
                rules={[{ required: true, message: '请选择柱状图统计量' }]}
              >
                <Select className="w-full" options={statisticOptions} />
              </Form.Item>
              <Space.Addon className="text-nowrap">透明度</Space.Addon>
              <Form.Item
                noStyle
                name="opacity"
                rules={[{ required: true, message: '请选择柱状图透明度' }]}
              >
                <InputNumber
                  className="w-full!"
                  min={0}
                  max={1}
                  step={0.1}
                  placeholder="柱状图透明度"
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
        </Form>
      </div>

      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
