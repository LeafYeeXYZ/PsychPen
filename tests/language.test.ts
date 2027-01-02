import { globSync, readFileSync } from 'node:fs'

import { parseSync, Visitor } from 'vite-plus'
import { afterEach, it, expect } from 'vite-plus/test'

import {
  MAIN_PAGES_LABELS,
  VARIABLE_SUB_PAGES_LABELS,
  VARIABLE_SUB_PAGES_MAP,
  PLOTS_SUB_PAGES_MAP,
  STATISTICS_SUB_PAGES_MAP,
  TOOLS_VIEW_SUB_PAGES_LABELS,
} from '../src/hooks/useNav'
import { calculate } from '../src/lib/calculates/pipeline'
import { powerReport } from '../src/lib/calculates/power'
import { prepareVariableChange } from '../src/lib/calculates/variableActions'
import { getLanguage, setLanguage, subscribeLanguage, tx, translators } from '../src/lib/locale'
import { menuName } from '../src/lib/menu'
import { loadRows } from '../src/lib/sheet/load'
import { alignPosterior } from '../src/lib/study/posterior'
import { posteriorHeader } from '../src/lib/study/posteriorHeader'
import { scaleSchema } from '../src/lib/study/scaleSchema'
import { addScale, scorer, type ScaleRule } from '../src/lib/study/score'
import { reshape, type WideStep } from '../src/lib/study/waves'

afterEach(() => setLanguage('zh'))

const placeholders = (text: string) => new Set(text.match(/\{\d+\}/g))

it('静态双语文案的参数编号一致，英文和未翻译的 JSX 文本不含中文', () => {
  const errors: string[] = []
  for (const file of globSync(['src/**/*.{ts,tsx}', 'packages/psychpen/src/**/*.ts'])) {
    const source = readFileSync(file, 'utf8')
    const report = (start: number, text: string) =>
      errors.push(file + ':' + source.slice(0, start).split('\n').length + ' ' + text)
    const { program, errors: syntax } = parseSync(file, source)
    expect(syntax, file).toEqual([])
    new Visitor({
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || !['tx', 'tr'].includes(node.callee.name)) return
        const [zh, en, ...args] = node.arguments
        if (zh?.type !== 'Literal' || en?.type !== 'Literal') return
        const a = String(zh.value)
        const b = String(en.value)
        const slots = placeholders(a)
        const other = placeholders(b)
        if (/\p{Script=Han}/u.test(b) || (a.trim() && !b.trim())) report(node.start, a + ' → ' + b)
        if (slots.size !== other.size || !slots.isSubsetOf(other)) report(node.start, a + ' → ' + b)
        if (
          args.every((arg) => arg.type !== 'SpreadElement') &&
          (slots.size !== args.length || args.some((_, i) => !slots.has('{' + i + '}')))
        )
          report(node.start, '参数数量与占位符不符 ' + a)
      },
      JSXText(node) {
        if (/\p{Script=Han}/u.test(node.value)) report(node.start, node.value.trim())
      },
    }).visit(program)
  }
  expect(errors).toEqual([])
})

it('检验力报告随语言切换并保留计算结果', async () => {
  const options = {
    kind: 'correlation',
    alpha: 0.05,
    effect: 0.3,
    target: 0.8,
    mode: 'size',
    loss: 10,
  } as const
  const signal = new AbortController().signal
  const zh = await powerReport([], options, signal)
  setLanguage('en')
  const en = await powerReport([], options, signal)
  expect(en).not.toMatch(/\p{Script=Han}/u)
  expect(zh).toMatch(/\p{Script=Han}/u)
  for (const n of ['| 0.3 | 85 | 0.804396', '95']) {
    expect(en).toContain(n)
    expect(zh).toContain(n)
  }
})

it('只替换文案占位符，保留数据中的括号、换行与特殊字符', () => {
  const name = '平均值 {1} $& $1 \n“|”'
  expect(tx('{0} 和 {1}', '{1} and {0}', name, 'SD')).toBe(name + ' 和 SD')
  setLanguage('en')
  expect(tx('{0} 和 {1}', '{1} and {0}', name, 'SD')).toBe('SD and ' + name)
  expect(translators.zh('数据', 'Data')).toBe('数据')
})

it('语言切换可取消订阅，方法编号与分组保留原值', () => {
  const events: string[] = []
  const stop = subscribeLanguage(() => events.push(getLanguage()))
  setLanguage('en')
  setLanguage('en')
  stop()
  for (const menu of [PLOTS_SUB_PAGES_MAP, STATISTICS_SUB_PAGES_MAP, VARIABLE_SUB_PAGES_MAP]) {
    const labels = Object.values(menu).flat()
    expect(new Set(labels.map((label) => menuName(label))).size).toBe(labels.length)
    for (const key of [...Object.keys(menu), ...labels]) {
      expect(menuName(key)).not.toMatch(/\p{Script=Han}/u)
      expect(menuName(key, 'zh')).toBe(key)
    }
  }
  for (const labels of [
    MAIN_PAGES_LABELS,
    VARIABLE_SUB_PAGES_LABELS,
    TOOLS_VIEW_SUB_PAGES_LABELS,
  ]) {
    for (const key of Object.values(labels)) expect(menuName(key)).not.toMatch(/\p{Script=Han}/u)
  }
  setLanguage('zh')
  expect(events).toEqual(['en'])
})

it('切换语言不改变用户文件的列名和内容，保留用户的 rownames 列', async () => {
  const file = new File(['rownames,组别,动机1,Q3\n1,对照,4,-99'], 'bfi.csv')
  const { rows } = await loadRows(file)
  expect(rows).toEqual([{ rownames: 1, 组别: '对照', 动机1: 4, Q3: -99 }])
  setLanguage('en')
  expect((await loadRows(file)).rows).toEqual(rows)
})

it('子变量沿用创建时的后缀，跨语言复算后名称和数值保持一致', () => {
  const rows = [{ x: 1 }, { x: 2 }, { x: 3 }]
  const source = calculate([{ name: 'x' }], rows)
  const original = prepareVariableChange(source.dataCols, {
    kind: 'subVariables',
    names: ['x'],
    subVars: { center: true },
  })
  const centered = calculate(original.columns, rows)
  setLanguage('en')
  const added = prepareVariableChange(centered.dataCols, {
    kind: 'subVariables',
    names: ['x'],
    subVars: { standard: true, discrete: { groups: 2, method: '等宽' } },
  })
  const derived = calculate(added.columns, rows)
  expect(derived.dataRows[0]).toMatchObject({ x: 1, x_z: -1, x_中心化: -1 })
  expect(derived.dataCols.map((col) => col.name)).toContain('x_equal_width')
  setLanguage('zh')
  expect(calculate(added.columns, rows)).toEqual(derived)
  setLanguage('en')
  expect(() =>
    prepareVariableChange([...source.dataCols, { name: 'x_z' }], {
      kind: 'subVariables',
      names: ['x'],
      subVars: { standard: true },
    }),
  ).toThrow('already exists')
})

it('中英文分类表在两种语言下均按原始 ID 对齐，不混用列名', () => {
  const data = [{ id: '003' }, { id: '002' }, { id: '001' }]
  for (const lang of ['en', 'zh'] as const) {
    setLanguage(lang)
    for (const tr of Object.values(translators)) {
      const header = posteriorHeader(2, tr)
      const results = alignPosterior(header + '\n1,2,0.3,0.7', data, data.slice(1), { name: 'id' })
      expect(results.rowAt(1)).toMatchObject({
        id: '002',
        [header.split(',')[1]]: 2,
        [header.split(',')[3]]: 0.7,
      })
      expect(results.count).toBe(1)
    }
    expect(() =>
      alignPosterior('Filtered row,最可能类别,Class 1 posterior probability\n1,1,1', data, data, {
        name: 'id',
      }),
    ).toThrow()
  }
})

it('计分和转换固定输出列与核查记录，预览使用当前语言', () => {
  const cols = ['id', 't', 'A', 'B', 'C'].map((name) => ({ name }))
  const rows = [
    { id: 1, t: 0, A: 2, B: 2, C: 2 },
    { id: 1, t: 1, A: 4, B: 3, C: 2 },
    { id: 2, t: 1, A: 5, B: 1, C: 2 },
  ]
  const rule: ScaleRule = {
    name: 'Score',
    items: ['A', 'B', 'C'],
    minimum: 3,
    aggregate: 'mean',
    reverse: [],
    lower: 1,
    upper: 5,
    missing: [],
  }
  const wide: WideStep = { kind: 'wide', id: 'id', time: 't', seed: 123, filter: '', policy: 'ask' }
  for (const english of [true, undefined]) {
    const fixed = scaleSchema.parse({ ...rule, english })
    const reference = addScale(rows, cols, fixed)
    const pivot = reshape(rows, cols, { ...wide, english })
    const old = english ? 'Score_check' : 'Score_核查'
    expect(reference.data[0][old]).toBe(english ? 'Possible straightlining' : '可能直线作答')
    expect(pivot.columns.some((c) => c.name === (english ? 'SourceRow@1' : '源行号@1'))).toBe(true)
    setLanguage(english ? 'zh' : 'en')
    expect(addScale(rows, cols, fixed)).toEqual(reference)
    expect(reshape(rows, cols, { ...wide, english })).toEqual(pivot)
    expect(scorer(cols, fixed)(rows[0])).toMatchObject({
      flagged: true,
      notes: [english ? '可能直线作答' : 'Possible straightlining'],
    })
  }
})
