import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { TOOLS_VIEW_SUB_PAGES_LABELS as pages, useNav } from '../src/hooks/useNav'
import { setConversion, useUtility } from '../src/hooks/useUtility'
import { conversionField, conversionResult, distributions } from '../src/lib/calculates/conversion'
import { initialDemo, samplingRows, updateDemo } from '../src/lib/calculates/distributionDemo'
import { setLanguage } from '../src/lib/locale'
import { Funcs } from '../src/tools/enum'
import { executeUtility } from '../src/tools/executeUtility'

const convert = (params: unknown) => executeUtility(Funcs.CONVERT_STATISTIC, params)
const demo = (params: unknown) => executeUtility(Funcs.SHOW_DISTRIBUTION, params)

afterEach(() => {
  setLanguage('zh')
  vi.restoreAllMocks()
  useNav.setState(useNav.getInitialState(), true)
})

describe('助手与工具页共用换算结果', () => {
  it('工具页按当前语言报告换算和动态演示，页面标识不变', () => {
    setLanguage('en')
    const text = convert({ distribution: 't2', df1: 30, from: 'p', value: 0.05 })
    expect(text).toContain('t = -2.042272, 2.042272')
    expect(text).not.toMatch(/\p{Script=Han}/u)
    expect(demo({ distribution: 'normal', samples: 4 })).not.toMatch(/\p{Script=Han}/u)
    expect(demo({ distribution: 't', df: 4, samples: 3 })).not.toMatch(/\p{Script=Han}/u)
    expect(useNav.getState().activeMainPage).toBe('工具')
  })

  for (const distribution of distributions) {
    const { id, degrees, tail } = distribution
    it(id + ' 正反两向填入不同的输入行，结果与页面完全一致', () => {
      const dfs = degrees === 2 ? { df1: 4, df2: 28 } : degrees === 1 ? { df1: 12.5 } : {}
      for (const from of ['p', 'statistic']) {
        const value = from === 'p' ? 0.05 : 2
        const text = convert({ distribution: id, from, value, ...dfs })
        const field = conversionField(distribution, from === 'p')
        expect(useNav.getState()).toMatchObject({
          activeMainPage: '工具',
          activeToolsViewSubPage: pages.STATISTIC_TO_PVALUE,
        })
        const { inputs, target } = useUtility.getState()
        expect(target?.field).toBe(field)
        const input = inputs[field]
        if (!input) throw new Error('换算参数未写入工具页')
        expect(input).toMatchObject({ value, ...dfs })
        expect(text).toContain(tail)
        expect(text).toContain(conversionResult(distribution, from === 'p', input))
      }
      expect(Object.keys(useUtility.getState().inputs)).toHaveLength(2)
    })
  }

  it('同一行可手动编辑并再次换算，结果保留双尾端点和极小概率', () => {
    const base = { distribution: 't2', df1: 30 }
    expect(convert({ ...base, from: 'p', value: 0.05 })).toContain('t = -2.042272，2.042272')
    setConversion('p-t2', { value: 0.1, df1: 30, df2: 1 })
    expect(useUtility.getState().target).toBeUndefined()
    expect(convert({ ...base, from: 'p', value: 0 })).toContain('t = −∞，+∞')
    expect(convert({ ...base, from: 'statistic', value: 20 })).toContain('p = 6.7491e-19')
    expect(useUtility.getState().inputs['p-t2']?.value).toBe(0)
    expect(convert({ distribution: 'z', from: 'statistic', value: 5 })).toContain('p = 0.999999')
    expect(
      conversionResult(distributions[0], true, { value: null, df1: 1, df2: 1 }),
    ).toBeUndefined()
  })

  it.each([
    { distribution: 'z', from: 'p', value: 1.01 },
    { distribution: 'z', from: 'p', value: 0.1, df1: 2 },
    { distribution: 't', from: 'p', value: 0.1 },
    { distribution: 't2', from: 'statistic', value: 1, df1: 0 },
    { distribution: 'f', from: 'statistic', value: 1, df1: 2 },
    { distribution: 'f2', from: 'statistic', value: -1, df1: 2, df2: 10 },
    { distribution: 'chi', from: 'statistic', value: -1, df1: 2 },
    { distribution: 'chi', from: 'p', value: 0.1, df1: 2, df2: 3 },
  ])('拒绝错误换算参数且保留当前页面 %j', (params) => {
    expect(() => convert(params)).toThrow()
    expect(useNav.getState().activeMainPage).toBe('数据')
    expect(useUtility.getState().inputs).toEqual({})
  })
})

describe('助手和手动操作共同控制分布演示', () => {
  it('同页追加、调速、暂停和显示切换沿用同一批样本', () => {
    const base = { distribution: 't' }
    const first = demo({ ...base, df: 3, mean: 6, std: 2, samples: 5 })
    expect(first).toContain('| 抽样次数 | 5 |')
    expect(first).toContain('| 真实标准误 | 1 |')
    expect(first).toContain('| 单个样本量 | 4 |')
    expect(useNav.getState().activeToolsViewSubPage).toBe(pages.T_DISTRIBUTION)
    const original = useUtility.getState().demo
    if (!original) throw new Error('未写入演示参数')
    expect(original.running).toBe(false)
    const manual = updateDemo(original, { samples: 8 })
    useUtility.setState({ demo: manual })
    expect(demo({ ...base, display: 'mean', speed: 7, running: true })).toContain('每半秒 7 次')
    expect(useUtility.getState().demo?.summary).toBe(manual.summary)
    const paused = demo({ ...base, running: false })
    expect(paused).toContain('已暂停')
    expect(paused).toContain('| 抽样次数 | 13 |')
    expect(useUtility.getState().demo).toMatchObject({ scores: false, running: false, speed: 7 })
    expect(demo({ ...base, df: 9, samples: 2 })).toContain('| 抽样次数 | 2 |')
    expect(demo({ ...base, reset: true })).toContain('| 抽样次数 | 0 |')
  })

  it('切换分布、离开工具、重新进入不会复用旧样本或播放状态', () => {
    demo({ distribution: 't', samples: 3, df: 4, running: true })
    expect(demo({ distribution: 'normal', mean: 50 })).toContain('动态抽样中')
    expect(useNav.getState().activeToolsViewSubPage).toBe(pages.NORMAL_DISTRIBUTION)
    expect(useUtility.getState().demo).toMatchObject({
      population: { mean: 50, std: 2, df: 0 },
      summary: { count: 0 },
      scores: false,
    })
    const first = demo({ distribution: 'normal', samples: 4 })
    expect(first).toContain('| 样本均值 | 50.9011 |')
    expect(first).toContain('| 样本量 | 4 |')
    expect(first).toContain('已暂停')
    const switched = demo({ distribution: 'normal', mean: 12, samples: 2 })
    expect(switched).toContain('| 样本均值 | 12.8063 |')
    expect(switched).toContain('| 样本量 | 2 |')
    useNav.getState().setMainPage('数据')
    expect(useUtility.getState().demo).toBeUndefined()
    demo({ distribution: 'normal', running: false })
    expect(useUtility.getState().demo).toMatchObject({
      ...initialDemo(false),
      advance: expect.any(Function),
    })
  })

  it('小标准误不会被舍入成 0，抽样失败时不会把旧结果覆盖成空白', () => {
    const start = updateDemo(initialDemo(true), { df: 9999, std: 0.0001 })
    expect(samplingRows(start.summary, start.population)).toContainEqual(['真实标准误', '0.000001'])
    demo({ distribution: 'normal', samples: 10 })
    const before = useUtility.getState()
    expect(() => demo({ distribution: 't', seed: -1, samples: 2 })).toThrow()
    expect(useUtility.getState()).toBe(before)
    expect(useNav.getState().activeToolsViewSubPage).toBe(pages.NORMAL_DISTRIBUTION)
  })

  it('重置同一种子可复现，改变种子重启，切换显示保留累计值', () => {
    const start = { distribution: 't', df: 30, seed: 0 }
    demo({ ...start, samples: 20 })
    const expected = useUtility.getState().demo?.summary
    demo({ ...start, reset: true, samples: 5 })
    demo({ ...start, display: 'mean', samples: 15 })
    expect(useUtility.getState().demo?.summary).toEqual(expected)
    demo({ ...start, seed: 1, samples: 20 })
    expect(useUtility.getState().demo?.summary.count).toBe(20)
    expect(useUtility.getState().demo?.summary.mean).not.toBe(expected?.mean)
  })

  it.each([
    { distribution: 't', df: 0 },
    { distribution: 't', df: 3.5 },
    { distribution: 't', samples: 1001 },
    { distribution: 'normal', display: 't' },
    { distribution: 'normal', df: 2 },
    { distribution: 'normal', std: 0 },
    { distribution: 'normal', speed: 101 },
    { distribution: 'normal', running: 'false' },
  ])('拒绝错误演示参数且保留当前页面 %j', (params) => {
    expect(() => demo(params)).toThrow()
    expect(useNav.getState().activeMainPage).toBe('数据')
    expect(useUtility.getState().demo).toBeUndefined()
  })
})
