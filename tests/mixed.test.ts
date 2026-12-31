import { describe, expect, it } from 'vite-plus/test'

import { longitudinalDesign, multilevelDesign } from '../src/lib/calculates/mixedDesign'
import { hlm, lmm, schools, sleep } from './fixtures/longitudinal'

describe('聚类与长表输入', () => {
  it('组内偏差的和在每组均为零，连续二层预测变量按行加权中心化', () => {
    const { ids, terms } = multilevelDesign(schools, hlm)
    const sums = new Float64Array(new Set(ids).size)
    ids.forEach((group, i) => {
      sums[group] += terms[0].values[i]
    })
    for (const sum of sums) expect(sum).toBeCloseTo(0, 10)
    for (const term of terms.slice(1, 3))
      expect(term.values.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10)
    expect(multilevelDesign(schools, { cluster: 'School', y: 'MathAch' }).terms).toHaveLength(0)
    expect(
      multilevelDesign(schools, { ...hlm, group: 'majority', moderator: 'majority', slope: 'SES' })
        .random?.values,
    ).toEqual(terms[0].values)
  })
  it('拒绝不变的一层预测、错分层和不完整的交互', () => {
    expect(() => multilevelDesign(schools, { ...hlm, between: ['female'] })).toThrow('同一 ID')
    expect(() =>
      multilevelDesign(schools, { ...hlm, within: ['majority'], interaction: 'majority' }),
    ).toThrow('无组内变异')
    expect(() => multilevelDesign(schools, { ...hlm, interaction: undefined })).toThrow('跨层')
    expect(() => multilevelDesign(schools, { ...hlm, slope: 'female' })).toThrow('随机斜率')
    const pair = schools.filter(
      (row) => row.School === schools[0].School || row.School === schools.at(-1)?.School,
    )
    expect(() => multilevelDesign(pair, hlm)).toThrow('三个 ID')
    expect(() => multilevelDesign(schools, { ...hlm, within: ['fraction'] })).toThrow('重复')
  })
  it('在分配交互项之前限制设计矩阵，不受旧版被试内稠密矩阵大小限制', () => {
    const wide = Array.from({ length: 120 }, (_, i) => ({
      id: i % 10,
      g: i % 10,
      t: Math.floor(i / 10),
      y: i,
    }))
    expect(() =>
      longitudinalDesign(wide, {
        subject: 'id',
        time: 't',
        group: 'g',
        y: 'y',
        timeMode: 'factor',
      }),
    ).toThrow('固定效应参数过多')
    const dense = Array.from({ length: 4500 }, (_, i) => ({ id: i % 3, t: i, y: i % 9 }))
    expect(() =>
      longitudinalDesign(dense, { subject: 'id', time: 't', y: 'y', residual: 'ar1' }),
    ).not.toThrow()
  })
  it('长表的参照顺序与轨迹矩阵一致，AR(1) 不允许重复或分数时间', () => {
    const ar = { ...lmm, residual: 'ar1' as const }
    const base = longitudinalDesign(sleep, { ...ar, reference: '1' })
    expect(base.levels).toEqual(['1', '0'])
    expect(base.trajectory.predictions.slice(0, 5)).toEqual([1, 0, 0, 0, 0])
    expect(() => longitudinalDesign([...sleep, sleep[0]], ar)).toThrow('AR(1)')
    expect(() =>
      longitudinalDesign(
        sleep.map((r) => ({ ...r, Days: r.Days / 2 })),
        ar,
      ),
    ).toThrow('整数')
    expect(() => longitudinalDesign(sleep, { ...lmm, reference: 'C' })).toThrow('参照组')
    expect(() =>
      longitudinalDesign([{ ...sleep[0], slow: 1 - sleep[0].slow }, ...sleep.slice(1)], lmm),
    ).toThrow('同一 ID')
  })
})
