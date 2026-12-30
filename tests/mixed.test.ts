import { describe, expect, it } from 'vite-plus/test'

import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'

const data = Array.from({ length: 180 }, (_, i) => {
  const id = Math.floor(i / 5),
    t = i % 5,
    g = id % 2,
    z = Math.cos(id * 2.18)
  const x = Math.sin(0.71 * i) + 0.45 * z
  const y = x + t + z
  return { id, t, g, x, y, z }
}).filter((_, i) => i % 17 !== 0)
const hlm = {
  y: 'y',
  cluster: 'id',
  within: ['x'],
  between: ['z'],
  interaction: 'x',
  moderator: 'z',
}
const lmm = { y: 'y', subject: 'id', time: 't', group: 'g', controls: ['x'] }

describe('聚类与长表输入', () => {
  it('组内偏差的和在每组均为零，连续二层预测变量按行加权中心化', () => {
    const { ids, terms } = multilevelDesign(data, hlm)
    for (const group of new Set(ids))
      expect(terms[0].values.reduce((s, x, i) => (ids[i] === group ? s + x : s), 0)).toBeCloseTo(
        0,
        10,
      )
    for (const term of terms.slice(1, 3))
      expect(term.values.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10)
    expect(multilevelDesign(data, { cluster: 'id', y: 'y' }).terms).toHaveLength(0)
    expect(
      multilevelDesign(data, { ...hlm, group: 'g', moderator: 'g', slope: 'x' }).random?.values,
    ).toEqual(terms[0].values)
  })
  it('拒绝不变的一层预测、错分层和不完整的交互', () => {
    expect(() => multilevelDesign(data, { ...hlm, between: ['t'] })).toThrow('同一 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['g'], interaction: 'g' })).toThrow(
      '无组内变异',
    )
    expect(() => multilevelDesign(data, { ...hlm, interaction: undefined })).toThrow('跨层')
    expect(() => multilevelDesign(data, { ...hlm, slope: 't' })).toThrow('随机斜率')
    expect(() => multilevelDesign(data.slice(0, 7), hlm)).toThrow('三个 ID')
    expect(() => multilevelDesign(data, { ...hlm, within: ['z'] })).toThrow('重复')
  })
  it('在分配交互项之前限制设计矩阵，不受旧版被试内稠密矩阵大小限制', () => {
    const wide = Array.from({ length: 120 }, (_, i) => ({
      id: i % 10,
      g: i % 10,
      t: Math.floor(i / 10),
      y: i,
    }))
    expect(() => longitudinalDesign(wide, { ...lmm, controls: [], timeMode: 'factor' })).toThrow(
      '固定效应参数过多',
    )
    const dense = Array.from({ length: 4500 }, (_, i) => ({ id: i % 3, t: i, y: i % 9 }))
    expect(() =>
      longitudinalDesign(dense, { subject: 'id', time: 't', y: 'y', residual: 'ar1' }),
    ).not.toThrow()
  })
  it('长表的参照顺序与轨迹矩阵一致，AR(1) 不允许重复或分数时间', () => {
    const ar = { ...lmm, residual: 'ar1' as const }
    const base = longitudinalDesign(data, { ...ar, reference: '1' })
    expect(base.levels).toEqual(['1', '0'])
    expect(base.trajectory.predictions.slice(0, 5)).toEqual([1, 0, 0, 0, 0])
    expect(() => longitudinalDesign([...data, data[0]], ar)).toThrow('AR(1)')
    expect(() =>
      longitudinalDesign(
        data.map((r) => ({ ...r, t: r.t / 2 })),
        ar,
      ),
    ).toThrow('整数')
    expect(() => longitudinalDesign(data, { ...lmm, reference: 'C' })).toThrow('参照组')
    expect(() => longitudinalDesign(data, { ...lmm, group: 'x', controls: [] })).toThrow('同一 ID')
  })
})
