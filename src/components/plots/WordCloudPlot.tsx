import { ColorPicker, Form, InputNumber, Select, Space } from 'antd'
import type { Color } from 'antd/es/color-picker'
import init, { cut } from 'jieba-wasm'
import { useEffect, useId, useRef } from 'react'
import WordCloud from 'wordcloud'

import { useData } from '../../hooks/useData.ts'
import { usePlot } from '../../hooks/usePlot'
import { useStates } from '../../hooks/useStates.ts'
import { wordShapes, wordRotations, wordFilters, wordSizes } from '../../lib/plots/options'
import { wordCloudList } from '../../lib/plots/wordCloud'
import { Plot, PlotActions } from '../widgets/Plot'
import { VariableSelect } from '../widgets/VariableSelect'

type Option = {
  /** 变量 */
  variable: string
  /** 词云形状 */
  shape: string
  /** 词云颜色 */
  color: Color | string
  /** 单词最小尺寸 */
  min: number // 默认 12, 单位 px
  /** 单词最大尺寸 */
  max: number // 默认 60, 单位 px
  /** 单词方向 */
  rotation: string
  /** 过滤设置 */
  filter?: string[]
  /** 是否启用词语切分 */
  split: boolean
}

function themeInk(dark: boolean) {
  return dark ? '#eff6ff' : '#172554'
}

function recolorCloud(canvas: HTMLCanvasElement, dark: boolean) {
  if (canvas.dataset.automatic !== 'true') return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = themeInk(dark)
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
}

export function WordCloudPlot() {
  const dataRows = useData((state) => state.dataRows)
  const isDarkMode = useStates((state) => state.isDarkMode)
  const plotId = useId()
  const manualColor = useRef(false)
  async function generate(values: Option, signal: AbortSignal) {
    if (!WordCloud.isSupported) throw new Error('当前浏览器不支持绘制词云')
    const { shape, rotation, color, split } = values
    const ele = document.getElementById(plotId)
    if (!ele) {
      throw new Error('无法找到图表容器')
    }

    if (split) {
      await init()
      signal.throwIfAborted()
    }
    const list = await wordCloudList(
      dataRows,
      values,
      signal,
      split ? (text) => cut(text, true) : undefined,
    )
    signal.throwIfAborted()
    const element = document.createElement('canvas')
    element.width = ele.clientWidth
    element.height = ele.clientHeight
    element.style.width = '100%'
    element.dataset.automatic = String(!manualColor.current)
    if (!element.width || !element.height) throw new Error('当前绘图区域不可见')
    // 在新画布上完整绘制后才替换旧图，取消时只中止本轮的词列表。
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    try {
      await new Promise<void>((resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            list.length = 0
            reject(signal.reason)
          },
          options,
        )
        let drawn = false
        element.addEventListener(
          'wordclouddrawn',
          (event) => {
            if (event instanceof CustomEvent && event.detail?.drawn) drawn = true
          },
          options,
        )
        element.addEventListener(
          'wordcloudstop',
          () => {
            if (drawn) resolve()
            else reject(new Error('词云中没有可绘制的词语，请缩小字号或启用分词'))
          },
          options,
        )
        element.addEventListener(
          'wordcloudabort',
          () => reject(new Error('词云绘制中断，请减少词语数量或尺寸')),
          options,
        )
        WordCloud(element, {
          list,
          shape,
          backgroundColor: 'transparent',
          abortThreshold: 2000,
          fontFamily: 'sans-serif',
          gridSize: 5,
          shrinkToFit: true,
          minSize: 0.5,
          color: typeof color === 'string' ? color : color.toRgbString(),
          rotateRatio: rotation === 'x' ? 0 : 1,
          rotationSteps: rotation === 'z' ? 5 : 2,
          minRotation: rotation === 'z' ? -Math.PI / 2 : 0,
          maxRotation: rotation === 'x' ? 0 : Math.PI / 2,
        })
      })
    } finally {
      listeners.abort()
    }
    signal.throwIfAborted()
    recolorCloud(element, useStates.getState().isDarkMode)
    ele.replaceChildren(element)
  }

  const { rendered, formProps, preset } = usePlot<Option>(plotId, generate, {
    shape: 'circle',
    ...wordSizes,
    rotation: 'x',
    filter: ['__punctuation'],
    color: themeInk(isDarkMode),
    split: true,
  })

  const form = formProps.form
  useEffect(() => {
    if (preset?.color !== undefined) manualColor.current = true
    if (!manualColor.current) form.setFieldValue('color', themeInk(isDarkMode))
    const canvas = document.getElementById(plotId)?.querySelector('canvas')
    if (canvas) recolorCloud(canvas, isDarkMode)
  }, [form, isDarkMode, plotId, preset])

  return (
    <div className="component-main">
      <div className="component-form">
        <Form<Option>
          {...formProps}
          onValuesChange={(change: Partial<Option>) => {
            if (change.color !== undefined) manualColor.current = true
          }}
          className="w-full overflow-auto py-4"
          layout="vertical"
          autoComplete="off"
        >
          <Form.Item
            label="变量"
            name="variable"
            rules={[{ required: true, message: '请选择变量' }]}
          >
            <VariableSelect placeholder="请选择变量" kind="repeat" />
          </Form.Item>
          <Form.Item label="词云形状和颜色">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="shape"
                rules={[{ required: true, message: '请选择词云形状' }]}
              >
                <Select
                  className="w-full"
                  placeholder="词云形状"
                  options={Object.entries(wordShapes).map(([value, label]) => ({ value, label }))}
                />
              </Form.Item>
              <Form.Item
                noStyle
                name="color"
                rules={[{ required: true, message: '请选择词云颜色' }]}
              >
                <ColorPicker className="w-full" showText format="hex" />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="单词最小/最大尺寸和方向">
            <Space.Compact block>
              <Form.Item
                noStyle
                name="min"
                rules={[
                  { required: true, message: '请输入最小尺寸' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value >= getFieldValue('max')) {
                        return Promise.reject('最小尺寸必须小于最大尺寸')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <InputNumber className="w-52!" placeholder="最小尺寸" step={1} min={1} max={100} />
              </Form.Item>
              <Space.Addon className="text-nowrap">px</Space.Addon>
              <Form.Item
                noStyle
                name="max"
                rules={[
                  { required: true, message: '请输入最大尺寸' },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (value <= getFieldValue('min')) {
                        return Promise.reject('最大尺寸必须大于最小尺寸')
                      }
                      return Promise.resolve()
                    },
                  }),
                ]}
              >
                <InputNumber className="w-52!" placeholder="最大尺寸" step={1} min={1} max={100} />
              </Form.Item>
              <Space.Addon className="text-nowrap">px</Space.Addon>
              <Form.Item
                noStyle
                name="rotation"
                rules={[{ required: true, message: '请选择单词方向' }]}
              >
                <Select
                  className="w-full"
                  placeholder="单词方向"
                  options={Object.entries(wordRotations).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
            </Space.Compact>
          </Form.Item>
          <Form.Item label="内容过滤设置(可输入正则表达式)" name="filter">
            <Select
              className="w-full"
              placeholder="留空则不过滤"
              mode="tags"
              options={wordFilters.map((filter) => ({
                label: filter.label,
                value: filter.value,
              }))}
            />
          </Form.Item>
          <Form.Item label="自动词语切分" name="split">
            <Select
              className="w-full"
              placeholder="请选择是否启用自动词语切分"
              options={[
                { label: '启用', value: true },
                { label: '不启用', value: false },
              ]}
            />
          </Form.Item>
          <PlotActions plotId={plotId} rendered={rendered} />
          <p className="mt-5 w-full text-center text-xs text-gray-400">
            如果启用词语切分, 首次生成时会加载分词模块, 请耐心等待
          </p>
          <p className="mt-1 w-full text-center text-xs text-gray-400">
            如果形状不明显, 请调小最小单词尺寸
          </p>
        </Form>
      </div>

      <Plot plotId={plotId} rendered={rendered} />
    </div>
  )
}
