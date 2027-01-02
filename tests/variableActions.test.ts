import { beforeEach, describe, expect, it } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import {
  prepareVariableChange,
  variableOptions,
  targetOptions,
} from '../src/lib/calculates/variableActions'
import { Funcs } from '../src/tools/enum'
import { prepareVariableAction } from '../src/tools/variableActions'
import { ALL_VARS_IDENTIFIER } from '../src/types'

const rows = [
  { x: 0, y: 0, g: '甲' },
  { x: 1, y: 999, g: '乙' },
  { x: 3, y: 6, g: '甲' },
]
const all = [ALL_VARS_IDENTIFIER]
const y = { variable_names: ['y'] }

function prepare(fn: string, raw: unknown) {
  return prepareVariableAction(fn, raw, useData.getState().dataCols)
}

describe('变量表单和助手操作共用数据处理逻辑', () => {
  beforeEach(async () => {
    useData.setState({ temporary: true })
    await useData.getState().setData(rows)
  })

  it('表单互斥选择全部和单列，参考变量不参与插值，确认文案与助手相同', () => {
    const cols = useData.getState().dataCols
    const enabled = (names: string[], ref?: string) =>
      targetOptions(cols, 'interpolation', names, ref)
        .filter((c) => !c.disabled)
        .map((c) => c.value)
    expect(enabled(all, 'x')).toEqual(all)
    expect(enabled(['y'], 'x')).toEqual(['y'])
    expect(enabled([], 'x')).toEqual([...all, 'y'])
    const change = prepareVariableChange(cols, { kind: 'missing', names: ['y'], values: [] })
    expect(change.summary).toBe(prepare(Funcs.CLEAR_MISSING_VALUE, y).summary)
    expect(change.summary).toContain('清除')
  })

  it('准备操作只生成确认信息，执行后使用原始值重算，全选插值排除参考列和非数值列', async () => {
    const before = useData.getState()
    const define = prepare(Funcs.DEFINE_MISSING_VALUE, { ...y, missing_values: [999] })
    expect(define.summary).toContain('999')
    expect(define.summary).toContain('「y」')
    expect(useData.getState()).toBe(before)
    expect(useData.getState().dataRows[1].y).toBe(999)
    await define.run()
    expect(useData.getState().dataRows[1].y).toBeUndefined()

    const interpolate = prepare(Funcs.DEFINE_INTERPOLATE, {
      variable_names: all,
      method: '拉格朗日插值法',
      reference_variable: 'x',
    })
    expect(interpolate.summary).toContain('1 个')
    expect(interpolate.summary).toContain('「x」')
    expect(useData.getState().dataRows[1].y).toBeUndefined()
    await interpolate.run()
    expect(useData.getState().dataRows[1].y).toBe(2)
    expect(
      useData
        .getState()
        .dataCols.filter((col) => col.missingMethod)
        .map((col) => col.name),
    ).toEqual(['y'])
    await prepare(Funcs.DEFINE_INTERPOLATE, { ...y, method: '均值插值' }).run()
    expect(useData.getState().dataRows[1].y).toBe(3)
    expect(
      useData.getState().dataCols.find((col) => col.name === 'y')?.missingRefer,
    ).toBeUndefined()
    await prepare(Funcs.CLEAR_INTERPOLATE, { variable_names: all }).run()
    expect(useData.getState().dataRows[1].y).toBeUndefined()
    await prepare(Funcs.CLEAR_MISSING_VALUE, y).run()
    expect(useData.getState().dataRows).toEqual(rows)
    expect(useData.getState().data).toEqual(rows)
  })

  it('新增子变量时保留原设置，转换离散化方法时替换旧列，清除时仅删除所选源变量的子变量', async () => {
    await prepare(Funcs.CREATE_SUB_VAR, { variable_names: ['x', 'y'], centralize: true }).run()
    await prepare(Funcs.CREATE_SUB_VAR, {
      ...y,
      standardize: true,
      discretize: { method: '等宽', groups: 2 },
    }).run()
    expect(useData.getState().dataCols.map((c) => c.name)).toEqual(
      expect.arrayContaining(['x_中心化', 'y_中心化', 'y_标准化', 'y_等宽离散']),
    )
    await prepare(Funcs.CREATE_SUB_VAR, { ...y, discretize: { method: '等频', groups: 2 } }).run()
    const { dataCols } = useData.getState()
    expect(dataCols.map((c) => c.name)).not.toContain('y_等宽离散')
    expect(dataCols.map((c) => c.name)).toContain('y_等频离散')

    const { columns, count } = prepareVariableChange(dataCols, {
      kind: 'missing',
      names: all,
      values: ['甲'],
    })
    expect(count).toBe(3)
    expect(columns.filter((col) => col.derived).every((col) => !col.missingValues)).toBe(true)
    const mark = prepare(Funcs.DEFINE_MISSING_VALUE, {
      variable_names: all,
      missing_values: ['甲'],
    })
    expect(mark.summary).toContain('3 个')
    await mark.run()
    expect(useData.getState().dataRows.map((row) => row.g)).toEqual([undefined, '乙', undefined])
    await prepare(Funcs.CLEAR_SUB_VAR, y).run()
    expect(
      useData
        .getState()
        .dataCols.filter((col) => col.derived)
        .map((col) => col.name),
    ).toEqual(['x_中心化'])
  })

  it('筛选可以引用子变量，新变量写入完整数据，清除筛选不会丢失结果', async () => {
    await prepare(Funcs.CREATE_SUB_VAR, { variable_names: ['x'], centralize: true }).run()
    const filter = prepare(Funcs.APPLY_FILTER, { filter_expression: ' :::x_中心化::: > 0 ' })
    expect(filter.expression).toBe(':::x_中心化::: > 0')
    await filter.run()
    expect(useData.getState().dataRows).toHaveLength(1)
    const compute = prepare(Funcs.CREATE_NEW_VAR, {
      variable_name: ' 新列 ',
      calc_expression: ' :::x::: * 2 ',
    })
    expect(compute.summary).toContain('「新列」')
    expect(compute.expression).toBe(':::x::: * 2')
    await compute.run()
    expect(useData.getState().dataRows.map((row) => row.新列)).toEqual([6])
    const clear = prepare(Funcs.APPLY_FILTER, { filter_expression: ' ' })
    expect(clear.summary).toContain('清除')
    expect(clear.expression).toBeUndefined()
    await clear.run()
    expect(useData.getState().dataRows.map((row) => row.新列)).toEqual([0, 2, 6])
  })

  it('表单与助手都不能对派生列设置缺失、插值或再次派生', async () => {
    await prepare(Funcs.CREATE_SUB_VAR, { ...y, centralize: true }).run()
    const { dataCols } = useData.getState()
    for (const kind of ['missing', 'interpolation', 'subVariables', 'reference'] as const)
      expect(variableOptions(dataCols, kind).map((option) => option.value)).not.toContain(
        'y_中心化',
      )
    expect(variableOptions(dataCols, 'reference').map((option) => option.value)).toEqual(['x', 'y'])
    for (const fn of [Funcs.CLEAR_MISSING_VALUE, Funcs.CLEAR_INTERPOLATE, Funcs.CLEAR_SUB_VAR])
      expect(() => prepare(fn, { variable_names: ['y_中心化'] })).toThrow('子变量')
    expect(() =>
      prepare(Funcs.DEFINE_INTERPOLATE, {
        ...y,
        method: '最临近点插值法',
        reference_variable: 'y_中心化',
      }),
    ).toThrow('参考变量')
    expect(() =>
      prepare(Funcs.CREATE_NEW_VAR, { variable_name: 'y_中心化', calc_expression: '1' }),
    ).toThrow('已存在')
  })

  it('不允许标准化常量列或指定过多聚类，引用异常和删除被筛选依赖的子变量不会部分写入', async () => {
    await useData.getState().setData([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 0 },
    ])
    expect(() => prepare(Funcs.CREATE_SUB_VAR, { ...y, standardize: true })).toThrow('标准差')
    expect(() =>
      prepare(Funcs.CREATE_SUB_VAR, {
        variable_names: ['x'],
        discretize: { method: '聚类分析', groups: 3 },
      }),
    ).toThrow('不同取值')
    await prepare(Funcs.CREATE_SUB_VAR, { variable_names: ['x'], centralize: true }).run()
    await prepare(Funcs.APPLY_FILTER, { filter_expression: ':::x_中心化::: > 0' }).run()
    const before = useData.getState()
    await expect(prepare(Funcs.CLEAR_SUB_VAR, { variable_names: ['x'] }).run()).rejects.toThrow(
      '不存在',
    )
    expect(useData.getState()).toBe(before)
    await expect(
      prepare(Funcs.CREATE_NEW_VAR, {
        variable_name: '新列',
        calc_expression: '1 / :::x:::',
      }).run(),
    ).rejects.toThrow('无效')
    expect(useData.getState()).toBe(before)
  })

  it('传入空列表、错误选择、重复列、无效插值或子变量设置时不生成确认卡', () => {
    const before = useData.getState()
    expect(() => prepare(Funcs.CLEAR_MISSING_VALUE, { variable_names: [] })).toThrow()
    expect(() => prepare(Funcs.CLEAR_MISSING_VALUE, { variable_names: ['x', ...all] })).toThrow(
      '全部',
    )
    expect(() => prepare(Funcs.CLEAR_SUB_VAR, { variable_names: ['y', 'y'] })).toThrow('重复')
    expect(() => prepare(Funcs.DEFINE_MISSING_VALUE, { ...y, missing_values: ['   '] })).toThrow(
      '空白',
    )
    expect(() => prepare(Funcs.CREATE_SUB_VAR, { ...y, centralize: false })).toThrow('至少')
    expect(() =>
      prepare(Funcs.CREATE_SUB_VAR, { ...y, discretize: { method: '等频', groups: 4 } }),
    ).toThrow('分组数')
    expect(() => prepare(Funcs.CLEAR_INTERPOLATE, { variable_names: ['g'] })).toThrow('数值')
    expect(() => prepare(Funcs.CLEAR_INTERPOLATE, { variable_names: ['z'] })).toThrow('不存在')
    expect(() => prepare(Funcs.DEFINE_INTERPOLATE, { ...y, method: '最临近点插值法' })).toThrow(
      '参考变量',
    )
    for (const ref of ['g', 'y', 'z'])
      expect(() =>
        prepare(Funcs.DEFINE_INTERPOLATE, {
          ...y,
          method: '最临近点插值法',
          reference_variable: ref,
        }),
      ).toThrow('参考变量')
    expect(() => prepare(Funcs.APPLY_FILTER, { filter_expression: ':::z::: > 0' })).toThrow(
      '不存在',
    )
    expect(() => prepare(Funcs.APPLY_FILTER, { filter_expression: 'window.location' })).toThrow()
    expect(() =>
      prepare(Funcs.CREATE_NEW_VAR, { variable_name: ' x ', calc_expression: '1' }),
    ).toThrow('已存在')
    expect(() =>
      prepare(Funcs.CREATE_NEW_VAR, { variable_name: '  ', calc_expression: '1' }),
    ).toThrow()
    expect(() =>
      prepare(Funcs.CREATE_NEW_VAR, {
        variable_name: '新列',
        calc_expression: '1',
        overwrite: true,
      }),
    ).toThrow()
    expect(useData.getState()).toBe(before)
  })

  it('全选标识同名数据只编辑实际列，已有源变量不能被派生列覆盖', async () => {
    await useData.getState().setData([
      { [ALL_VARS_IDENTIFIER]: 1, y: 2, y_标准化: 4 },
      { [ALL_VARS_IDENTIFIER]: 2, y: 3, y_标准化: 5 },
    ])
    expect(variableOptions(useData.getState().dataCols, 'missing')).toHaveLength(3)
    const change = prepare(Funcs.DEFINE_MISSING_VALUE, {
      variable_names: all,
      missing_values: ['2'],
    })
    expect(change.summary).toContain(ALL_VARS_IDENTIFIER)
    await change.run()
    expect(useData.getState().dataRows[1][ALL_VARS_IDENTIFIER]).toBeUndefined()
    expect(useData.getState().dataRows[0].y).toBe(2)
    expect(() => prepare(Funcs.CREATE_SUB_VAR, { ...y, standardize: true })).toThrow('重名')
  })
})
