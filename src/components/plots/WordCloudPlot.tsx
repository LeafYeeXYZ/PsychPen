import { ColorPicker, Form, InputNumber, Select } from 'antd'
import type { Color } from 'antd/es/color-picker'
import { useEffect, useId, useRef } from 'react'
import WordCloud from 'wordcloud'

import { useData } from '../../hooks/useData.ts'
import { usePlot } from '../../hooks/usePlot'
import { useStates } from '../../hooks/useStates.ts'
import { progressFor, runWorker } from '../../lib/calculates/task'
import { wordShapes, wordRotations, wordFilters, wordSizes } from '../../lib/plots/options'
import type { WordJob, WordList } from '../../lib/plots/wordCloud'
import { FormPanel } from '../widgets/FormPanel'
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

    const { variable, filter, min, max } = values
    progressFor(signal)?.(split ? '正在分词并统计词频' : '正在统计词频')
    const job: WordJob = { values: dataRows.map((row) => row[variable]), filter, min, max, split }
    const list = await runWorker<WordList>(
      () =>
        new Worker(new URL('../../lib/plots/words.worker.ts', import.meta.url), { type: 'module' }),
      job,
      signal,
    )
    signal.throwIfAborted()
    progressFor(signal)?.('正在排布词云')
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
    const previous = ele.querySelector('canvas')
    ele.replaceChildren(element)
    if (previous) previous.width = previous.height = 0
  }

  const { plot, formProps, preset } = usePlot<Option>(plotId, generate, {
    shape: 'circle',
    ...wordSizes,
    rotation: 'x',
    filter: ['__punctuation'],
    color: themeInk(isDarkMode),
    split: true,
  })

  useEffect(() => {
    const host = document.getElementById(plotId)
    return () => {
      const canvas = host?.querySelector('canvas')
      if (canvas) canvas.width = canvas.height = 0
    }
  }, [plotId])
  const form = formProps.form
  useEffect(() => {
    if (preset?.color !== undefined) manualColor.current = true
    if (!manualColor.current) form.setFieldValue('color', themeInk(isDarkMode))
    const canvas = document.getElementById(plotId)?.querySelector('canvas')
    if (canvas) recolorCloud(canvas, isDarkMode)
  }, [form, isDarkMode, plotId, preset])

  return (
    <div className="component-main">
      <FormPanel>
        <Form<Option>
          {...formProps}
          onValuesChange={(change: Partial<Option>) => {
            if (change.color !== undefined) manualColor.current = true
          }}
          className="w-full"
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
          <div className="grid grid-cols-2 gap-3">
            <Form.Item
              label="词云形状"
              name="shape"
              rules={[{ required: true, message: '请选择词云形状' }]}
            >
              <Select
                options={Object.entries(wordShapes).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item
              label="词云颜色"
              name="color"
              rules={[{ required: true, message: '请选择颜色' }]}
            >
              <ColorPicker className="w-full" showText format="hex" />
            </Form.Item>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Form.Item
              label="最小字号（px）"
              name="min"
              rules={[
                {
                  required: true,
                  type: 'integer',
                  min: 1,
                  max: 99,
                  message: '请输入 1 至 99 的整数',
                },
              ]}
            >
              <InputNumber className="w-full!" step={1} min={1} max={99} precision={0} />
            </Form.Item>
            <Form.Item
              label="最大字号（px）"
              name="max"
              dependencies={['min']}
              rules={[
                {
                  required: true,
                  type: 'integer',
                  min: 2,
                  max: 100,
                  message: '请输入 2 至 100 的整数',
                },
                ({ getFieldValue }) => ({
                  validator(_, value: number) {
                    return value <= getFieldValue('min')
                      ? Promise.reject(new Error('须大于最小字号'))
                      : Promise.resolve()
                  },
                }),
              ]}
            >
              <InputNumber className="w-full!" step={1} min={2} max={100} precision={0} />
            </Form.Item>
          </div>
          <Form.Item
            label="文字方向"
            name="rotation"
            rules={[{ required: true, message: '请选择文字方向' }]}
          >
            <Select
              options={Object.entries(wordRotations).map(([value, label]) => ({ value, label }))}
            />
          </Form.Item>
          <Form.Item label="过滤内容（可输入正则表达式）" name="filter">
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
          <p className="field-note">
            启用后按词语计数，关闭后按整条文本计数。分词模块仅在使用时加载。
          </p>
          <p className="field-note">轮廓不明显时，可调小最小字号。</p>
          <PlotActions {...plot} />
        </Form>
      </FormPanel>

      <Plot {...plot} />
    </div>
  )
}
