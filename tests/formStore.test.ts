import { describe, expect, it } from 'vite-plus/test'

import {
  changeAt,
  differentFrom,
  fieldKey,
  FormStore,
  type Name,
  type Rule,
} from '../src/components/controls/formStore'

function mount(form: FormStore, name: Name, ...rules: Rule[]) {
  const key = fieldKey(name)
  form.register(key, { name, rules })
  return key
}

describe('Analysis and plot forms', () => {
  it('keeps hidden values in the draft but submits only active fields', () => {
    const defaults = {
      mode: 'peer',
      variables: ['pre', 'post'],
      group: 'class',
      layout: { digits: 2, legend: 'top' },
    }
    const form = new FormStore(defaults)
    mount(form, 'mode')
    const before = mount(form, 'variables', { required: true })
    mount(form, ['layout', 'digits'])
    const submitted = form.requireValues()
    expect(submitted).toEqual({ mode: 'peer', variables: ['pre', 'post'], layout: { digits: 2 } })
    form.unregister(before, false)
    form.setFieldValue(['layout', 'digits'], 0)
    form.setFieldValue('mode', 'grouped')
    mount(form, 'group')
    expect(form.requireValues()).toEqual({ mode: 'grouped', group: 'class', layout: { digits: 0 } })
    expect(form.snapshot().variables).toEqual(['pre', 'post'])
    expect(submitted.layout.digits).toBe(2)
    expect(defaults.layout.digits).toBe(2)
  })
  it('tracks assignments by row and keeps earlier snapshots intact', () => {
    const form = new FormStore({
      factors: [
        { name: 'F1', items: ['a', 'b'] },
        { name: 'F2', items: [] },
      ],
    })
    mount(form, 'factors')
    const key = mount(form, ['factors', 1, 'items'], {
      type: 'array',
      min: 2,
      required: true,
      message: 'pick two',
    })
    expect(form.validate()).toBeUndefined()
    expect(form.error(key)).toBe('pick two')
    const path = ['factors', 1, 'items']
    form.setFieldValue(path, ['c', 'd'])
    expect(form.error(key)).toBeUndefined()
    const first = form.requireValues()
    form.setFieldValue('factors', first.factors.toReversed())
    form.setFieldValue(['factors', 0, 'name'], 'new')
    expect(first.factors[1]).toEqual({ name: 'F2', items: ['c', 'd'] })
    expect(form.read(path)).toEqual(['a', 'b'])
    expect(form.read(['factors', 0, 'name'])).toBe('new')
    expect(changeAt(['layout', 'digits'], 0)).toEqual({ layout: { digits: 0 } })
  })
  it('rechecks dependent errors when a different field is changed', () => {
    const form = new FormStore({ x: ['age', 'height'], y: 'age' })
    mount(form, 'x', { required: true, message: 'select' })
    const key = mount(form, 'y', differentFrom(['x'], 'overlap'))
    expect(() => form.requireValues()).toThrow('overlap')
    form.setFieldsValue({ x: ['height'] })
    expect(form.error(key)).toBeUndefined()
    expect(form.validate()).toEqual({ x: ['height'], y: 'age' })
    form.setFieldValue('x', [])
    expect(() => form.requireValues()).toThrow('select')
  })
  it('validates numbers and required choices without dropping zero or false', () => {
    const form = new FormStore({ B: 0, estimate: false })
    const key = mount(form, 'B', { required: true })
    mount(form, 'estimate', { required: true })
    const release = form.numeric(key, { type: 'integer', min: 0, max: 20000, message: 'range' })
    expect(form.requireValues()).toEqual({ B: 0, estimate: false })
    for (const v of [NaN, Infinity, -1, 0.5, 20001]) {
      form.setFieldValue('B', v)
      expect(() => form.requireValues()).toThrow('range')
    }
    form.setFieldValue('B', 20000)
    expect(form.error(key)).toBeUndefined()
    release()
  })
  it('clears conditional fields only after unmount and releases subscriptions', async () => {
    const form = new FormStore({ kind: 'linear' })
    let calls = 0
    const off = form.subscribe(() => {
      calls++
    })
    const key = mount(form, 'kind')
    form.setFieldValue('kind', 'binary')
    form.unregister(key, true)
    mount(form, 'kind')
    await Promise.resolve()
    expect(form.read('kind')).toBe('binary')
    form.unregister(key, true)
    await Promise.resolve()
    expect(form.read('kind')).toBe('linear')
    off()
    form.setFieldValue('kind', 'ordinal')
    expect(calls).toBe(2)
  })
})
