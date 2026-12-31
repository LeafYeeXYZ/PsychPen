import { strFromU8, unzipSync } from 'fflate'

import { PLOTS_SUB_PAGES_LABELS as P } from '../src/hooks/useNav'
import { mcnemarReport, partialAnalysis, shapiroReport } from '../src/lib/calculates/associations'
import { cfaReport } from '../src/lib/calculates/cfaReport'
import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { efaReport } from '../src/lib/calculates/efaReport'
import { factorialReport } from '../src/lib/calculates/factorialReport'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { logisticReport } from '../src/lib/calculates/logistic'
import { iccReport } from '../src/lib/calculates/measurement'
import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { calculate, prepareRows } from '../src/lib/calculates/pipeline'
import { powerReport } from '../src/lib/calculates/power'
import { rankReport } from '../src/lib/calculates/rankReports'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { reportLabel } from '../src/lib/calculates/reportLabel'
import { repeatedAnalysis, welchAnalysis } from '../src/lib/calculates/robustAnova'
import { runFactorial } from '../src/lib/calculates/runFactorial'
import { profileReport } from '../src/lib/calculates/runProfiles'
import { structuralReport } from '../src/lib/calculates/structural'
import { activeWorkers, trackTask } from '../src/lib/calculates/task'
import { chartFile } from '../src/lib/downloadImage'
import { getLanguage, setLanguage } from '../src/lib/locale'
import { renderMarkdown } from '../src/lib/markdown'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods'
import { drawPlot } from '../src/lib/plots/draw'
import { generateFigure } from '../src/lib/plots/generate'
import { figureSVG, readyFonts } from '../src/lib/plots/svg'
import { bookItems, initialSettings, sections } from '../src/lib/publication/book'
import { printChart } from '../src/lib/publication/capture'
import { reportFigure } from '../src/lib/publication/chart'
import { generateBook } from '../src/lib/publication/export'
import { entryOf, type Entry } from '../src/lib/records/archive'
import { newStudy } from '../src/lib/records/recipe'
import { reportTables } from '../src/lib/reportMarkdown'
import { ExportTypes } from '../src/lib/sheet/formats'
import { encodeSheet, loadRows } from '../src/lib/sheet/load'
import { analysisTools } from '../src/tools/funcs/statistics'
import { methodCases } from './fixtures/methods'
import mixedCsv from './fixtures/mixed.csv?raw'
import practiceCsv from './fixtures/practice.csv?raw'
import profilesCsv from './fixtures/profiles.csv?raw'
import { translateFixture } from './fixtures/translate'

function get<T>(item: T | null, name: string): T {
  if (!item) throw new Error(name)
  return item
}
const button = get(document.querySelector<HTMLButtonElement>('#run'), 'run')
const stop = get(document.querySelector<HTMLButtonElement>('#stop'), 'stop')
const log = get(document.getElementById('log'), 'log')
const host = get(document.getElementById('chart'), 'chart')
let current: AbortController | undefined

function note(line: string) {
  log.textContent += line + '\n'
}
function check(ok: unknown, message: string) {
  if (!ok) throw new Error(message)
}
async function cancel(job: (signal: AbortSignal) => Promise<unknown>) {
  const controller = new AbortController()
  const result = job(controller.signal)
  controller.abort()
  try {
    await result
    throw new Error('取消后仍返回了结果')
  } catch (error) {
    if (error !== controller.signal.reason) throw error
  }
}
const fixtures = { practice: practiceCsv, mixed: mixedCsv, profiles: profilesCsv }
function fixtureSheet(signal: AbortSignal, name: keyof typeof fixtures = 'practice') {
  const csv = fixtures[name]
  const contents = getLanguage() === 'en' ? translateFixture(csv) : csv
  return loadRows(new File([contents], 'test.csv'), signal)
}
async function fileRoundTrip(signal: AbortSignal) {
  const rows = [
    { 编号: '001', 题目: 1 },
    { 编号: '002', 题目: 2.5 },
    { 编号: '003', 题目: -3 },
  ]
  await cancel((s) => encodeSheet(rows, 'xlsx', '模拟', s))
  check(activeWorkers() === 0, '取消导出后后台任务未释放')
  for (const format of Object.values(ExportTypes)) {
    const bytes = await encodeSheet(rows, format, '模拟', signal)
    const result = await loadRows(new File([bytes], '模拟.' + format), signal)
    check(
      JSON.stringify(prepareRows(result.rows).data) === JSON.stringify(rows),
      format + ' 往返内容不一致',
    )
    check(activeWorkers() === 0, format + ' 读写后后台任务未释放')
  }
  let rejected = false
  try {
    await loadRows(new File(['{}'], '错误.json'), signal)
  } catch (e) {
    rejected = e instanceof Error && e.message.includes('JSON')
  }
  check(rejected && activeWorkers() === 0, '异常文件未拒绝或任务未释放')
  note('XLSX、CSV、Numbers、JSON 往返通过，取消和异常后后台任务 0')
}
async function largeFile(signal: AbortSignal) {
  const file = new File(
    ['a,b,c,d,e,f,g,h,i,j,k,l\n', '12345,2,3,4,5,6,7,8,9,10,11,12\n'.repeat(34000)],
    'bench.csv',
  )
  check(file.size > 1024 * 1024, '需使用大文件')
  await cancel((s) => loadRows(file, s))
  const t = performance.now()
  const result = await loadRows(file, signal)
  const parsed = performance.now()
  const { data, cols } = prepareRows(result.rows)
  const { dataRows } = calculate(cols, data)
  check(result.large && dataRows.length === 34000 && dataRows === data, '导入或源行共享异常')
  note(
    `34,000 × 12　解析 ${Math.round(parsed - t)} ms，整理 ${Math.round(performance.now() - parsed)} ms`,
  )
}

function checkReport() {
  const html = renderMarkdown(
    [
      '## 统计表',
      '| 变量 | 结果 |',
      '| --- | ---: |',
      '| x<sub>1</sub> | <i>p</i> < .05<br>R<sup>2</sup> |',
      '',
      '<img src="/ignored"><svg></svg><form></form><script>ignored</script>',
      '<a onclick="ignored" style="display:none">文本</a>',
    ].join('\n'),
  )
  const template = document.createElement('template')
  template.innerHTML = html
  const body = template.content
  check(
    body.querySelector('.table-container table td sub')?.textContent === '1' &&
      body.querySelector('td i')?.textContent === 'p' &&
      body.querySelector('td br') &&
      body.querySelector('td sup')?.textContent === '2' &&
      body.textContent?.includes('< .05'),
    '报告表格或统计符号缺失',
  )
  check(
    !body.querySelector('img,svg,form,script,[onclick],[style],[src]'),
    '报告中保留了外部资源或主动内容',
  )
  note('报告排版和内容过滤通过')
}

async function checkFigures(signal: AbortSignal) {
  const { cols, data } = prepareRows((await fixtureSheet(signal)).rows)
  const { dataRows: rows, dataCols } = calculate(cols, data)
  const spec = {
    page: P.STACK_LINE_PLOT,
    stackVar: '组别',
    variables: ['前测', '中测', '后测'],
    layout: { note: 'α β χ² η² x₁ X₂ −1 <script> & test' },
  }
  const figure = drawPlot(spec, rows, dataCols)
  const svg = figureSVG(figure)
  host.replaceChildren(svg)
  try {
    const missing = await readyFonts(svg)
    check(!missing, '图表缺字 ' + missing)
    check(
      [...svg.querySelectorAll('text')].every(
        (node) => Number(node.getAttribute('textLength')) > 0,
      ),
      '字宽未按加载完成的字体测量',
    )
    const rare = figureSVG(drawPlot({ ...spec, layout: { note: '𠮷𠮷文字' } }, rows, dataCols))
    check((await readyFonts(rare)).includes('𠮷'), '未提示罕见字缺字')
    check(
      !svg.querySelector('script,animate,foreignObject,title,[onclick],[tabindex],a') &&
        getComputedStyle(svg).pointerEvents === 'none',
      '统计图包含交互元素',
    )
    check(svg.textContent?.includes('69.91') && svg.querySelector('tspan'), '均值或下标排版异常')
    const saved = await (await chartFile(host.id, 'svg', signal)).text()
    check(
      saved.includes('font/woff2;base64,') &&
        saved.includes('Maple Mono') &&
        saved.includes('Chill Round Gothic') &&
        !saved.includes('/fonts/'),
      '未嵌入所需字体',
    )
    for (const dpi of [300, 600] as const) {
      const png = await chartFile(host.id, dpi, signal)
      const bytes = new DataView(await png.arrayBuffer())
      check(bytes.getUint32(16) === Math.round((150 * dpi) / 25.4), '像素宽度有误')
      let resolution = 0
      for (let i = 8; i + 12 <= bytes.byteLength; i += bytes.getUint32(i) + 12)
        if (bytes.getUint32(i + 4) === 0x70485973) resolution = bytes.getUint32(i + 8)
      check(resolution === Math.round(dpi / 0.0254), '分辨率元数据错误')
      const bitmap = await createImageBitmap(png)
      const canvas = document.createElement('canvas')
      try {
        canvas.width = 320
        canvas.height = 210
        const ctx = get(canvas.getContext('2d'), '2d')
        ctx.drawImage(bitmap, 0, 0, 320, 210)
        const pixels = ctx.getImageData(0, 0, 320, 210).data
        const ink = (left: number, top: number, right: number, bottom: number) => {
          let total = 0
          for (let y = top; y < bottom; y++)
            for (let x = left; x < right; x++) {
              const pos = 4 * (y * 320 + x)
              if (pixels[pos] < 200 && pixels[pos + 3] > 200) total++
            }
          return total
        }
        check(
          ink(0, 0, 320, 210) > 200 && pixels[0] === 255 && pixels[3] === 255,
          '导出空白、透明或缺少数据',
        )
        check(ink(85, 0, 145, 22) > 16, '首次导出缺图例文字')
        check(ink(0, 44, 30, 148) > 20, '首次导出缺刻度和轴标题')
        check(ink(8, 174, 146, 205) > 42, '首次导出缺中文图注')
      } finally {
        canvas.width = canvas.height = 0
        bitmap.close()
      }
    }
    const stale = chartFile(host.id, 300, signal)
    host.dataset.stale = 'true'
    const blocked = await Promise.allSettled([stale, chartFile(host.id, 'svg', signal)])
    check(
      blocked.every((job) => job.status === 'rejected'),
      '设置已更改仍可导出旧图',
    )
  } finally {
    delete host.dataset.stale
    host.replaceChildren()
  }
  const inputs = {
    spec: {
      page: P.CORRELATION_MAP,
      variables: ['动机', '投入', '支持'],
      correction: 'holm' as const,
    },
    rows,
    cols: dataCols,
  }
  await cancel((s) => generateFigure(inputs, s))
  const heat = await generateFigure(inputs, signal)
  check(heat.table[1][2] === '0.481' && activeWorkers() === 0, '后台绘图结果或清理异常')
  note('静态 SVG、嵌入字体、300/600 dpi、过期图保护和相关热图通过')

  const study = await newStudy(data, dataCols)
  const source = {
    page: spec.page,
    study: study.id,
    revision: study.revision,
    created: Date.now(),
    app: 'test',
    recipe: study.recipe,
    columns: [spec.stackVar, ...spec.variables],
    inputRows: rows.length,
  }
  const plots = bookItems(
    [],
    [
      { spec, title: '三次测量', source, revision: 1, key: 'chart-1' },
      {
        spec: inputs.spec,
        title: '相关系数',
        source: { ...source, page: inputs.spec.page, columns: inputs.spec.variables },
        revision: 1,
        key: 'chart-2',
      },
    ],
  )
  const content = sections(plots, initialSettings, study)
  const book = (kind: 'docx' | 'md', revision = 1, active = signal) =>
    generateBook(content, initialSettings, kind, active, () => {}, {
      revision,
      dataRows: rows,
      dataCols,
    })
  await cancel((s) => book('docx', 1, s))
  const [previous] = await Promise.allSettled([book('md', 2)])
  check(previous.status === 'rejected', '导出旧数据插图未被拦截')
  const md = await (await book('md')).text()
  const files = unzipSync(new Uint8Array(await (await book('docx')).arrayBuffer()))
  const xml = strFromU8(files['word/document.xml'])
  const extents = [...xml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)]
  check(
    extents.length === 2 && md.match(/data:image\/png;base64,/g)?.length === 2,
    '文档缺少独立绘图',
  )
  for (const [i, section] of content.entries()) {
    const png = files['word/media/plot' + (i + 1) + '.png']
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
    const ratio = Number(extents[i][1]) / Number(extents[i][2])
    check(Math.abs(view.getUint32(16) / view.getUint32(20) - ratio) < 1e-5, 'Word 改变了插图比例')
    check(md.includes(section.caption) && xml.includes(section.caption), '独立图编号或标题丢失')
  }
  check(activeWorkers() === 0, '报告绘图任务未释放')
  note('独立图、Word 图题和纵横比、Markdown、撤销与数据版本检查通过')
}

async function checkNative(signal: AbortSignal) {
  const rows = prepareRows((await fixtureSheet(signal)).rows).data
  const mc = mcnemarReport(rows, { variables: ['首次达标', '再次达标'] }, signal)
  const partial = await partialAnalysis(
    rows,
    { variables: ['动机', '效能', '投入'], controls: ['前测'] },
    signal,
  )
  const welch = await welchAnalysis(rows, { value: '后测', group: '年级' }, signal)
  const power = await powerReport(
    [],
    { kind: 'correlation', mode: 'size', alpha: 0.05, target: 0.8, effect: 0.3 },
    signal,
  )
  const template = document.createElement('template')
  template.innerHTML = renderMarkdown([mc, partial.report, welch, power].join('\n\n'))
  const tables = template.content.querySelectorAll('table')
  check(tables.length === 6 && tables[5].rows[0].cells[0].textContent === '|ρ|', '原生报告表格异常')
  await cancel((s) => welchAnalysis(rows, { value: '后测', group: '年级' }, s))
  const sw = await shapiroReport(rows, { variables: ['前测', '后测'] }, signal)
  const icc = iccReport(rows, { variables: ['评分甲', '评分乙'] }, signal)
  const measurements = { value: ['前测', '中测', '后测'] }
  const repeated = await repeatedAnalysis(rows, measurements, signal)
  template.innerHTML = renderMarkdown([sw, icc, repeated].join('\n\n'))
  const result = template.content.querySelectorAll('table')
  check(
    result[0].rows.length === 3 &&
      result[1].rows.length === 7 &&
      repeated.includes('Mauchly W') &&
      repeated.includes('| 前测 | 中测 | <i>-1.563</i> | <i>.482</i>'),
    '正态性、评分或球形性结果异常',
  )
  await cancel((s) => repeatedAnalysis(rows, measurements, s))
  const mann = await rankReport(rows, { value: '后测', group: '组别' }, 'mann', signal)
  const wilcoxon = await rankReport(rows, { variables: ['前测', '后测'] }, 'wilcoxon', signal)
  const kruskal = await rankReport(rows, { value: '后测', group: '年级' }, 'kruskal', signal)
  const waves = { variables: measurements.value }
  const friedman = await rankReport(rows, waves, 'friedman', signal)
  template.innerHTML = renderMarkdown([mann, wilcoxon, kruskal, friedman].join('\n\n'))
  check(
    template.content.querySelectorAll('table').length === 8 &&
      mann.includes('5142.500') &&
      wilcoxon.includes('9979.500') &&
      kruskal.includes('1.951') &&
      friedman.includes('13.490'),
    '秩检验表格或统计量异常',
  )
  const exact = await rankReport(rows.slice(0, 24), waves, 'friedman', signal)
  check((exact.match(/精确 \|/g) ?? []).length === 3, '小样本未使用精确分布')
  await cancel((s) => rankReport(rows, waves, 'friedman', s))
  const twoWay = { factorA: '年级', factorB: '组别', value: '后测', correction: 'holm' as const }
  const mixed = { group: '组别', ...waves, correction: 'BH' as const }
  const covariate = {
    group: '组别',
    value: '后测',
    controls: ['前测'],
    correction: 'bonferroni' as const,
  }
  const mult = { group: '年级', variables: ['后测', '投入', '效能'], controls: ['前测', '中测'] }
  const between = await factorialReport(rows, twoWay, signal)
  const within = await factorialReport(rows, mixed, signal)
  const ancova = await ancovaReport(rows, covariate, signal)
  const manova = await manovaReport(rows, { group: '组别', variables: ['后测', '投入'] }, signal)
  const mancova = await manovaReport(rows, mult, signal)
  template.innerHTML = renderMarkdown(
    [between.report, within.report, ancova, manova, mancova].join('\n\n'),
  )
  check(
    template.content.querySelectorAll('table').length === 16 &&
      between.chart.series.length === 3 &&
      within.chart.categories?.join() === waves.variables.join() &&
      within.report.includes('12.051') &&
      ancova.includes('共同取值范围') &&
      manova.includes('Hotelling–Lawley') &&
      mancova.includes('.784'),
    '一般线性模型报告、交互图或多元检验异常',
  )
  await cancel((s) => runFactorial(rows, { between: ['年级', '组别'], value: '后测' }, s))
  await cancel((s) =>
    runFactorial(
      rows,
      {
        within: [
          { name: 'A', levels: ['1', '2'] },
          { name: 'B', levels: ['1', '2'] },
        ],
        variables: ['动机1', '动机2', '动机3', '动机4'],
      },
      s,
    ),
  )
  await cancel((s) => factorialReport(rows, twoWay, s))
  await cancel((s) => factorialReport(rows, mixed, s))
  await cancel((s) => ancovaReport(rows, covariate, s))
  await cancel((s) => manovaReport(rows, mult, s))
  note('两因素、混合设计、ANCOVA、MANOVA 和 MANCOVA 的 16 张表及交互图数据通过')
  const paths = { x: '支持', y: '投入', controls: ['前测'], seed: 2026, B: 100 }
  const multiple = {
    ...paths,
    mediators: ['动机', '效能'],
    model: 'serial' as const,
    group: '组别',
  }
  const conditional = {
    ...paths,
    m: '动机',
    w: '效能',
    kind: 'continuous' as const,
    stage: 'second' as const,
  }
  await cancel((s) => multipleMediationAnalysis(rows, { ...multiple, B: 50000 }, s))
  await cancel((s) => conditionalAnalysis(rows, { ...conditional, B: 50000 }, s))
  const chain = await multipleMediationAnalysis(rows, multiple, signal)
  const moderated = await conditionalAnalysis(rows, conditional, signal)
  check(
    chain.tables.length === 5 &&
      chain.report.includes('支持 → 动机 → 效能 → 投入') &&
      moderated.tables.length === 4 &&
      moderated.report.includes('100 / 100'),
    '中介效应表或重抽样次数异常',
  )
  note('中介分析 Worker 取消、分组链式路径和模型 14 复算通过')
  const binary = {
    kind: 'binary' as const,
    y: '再次达标',
    x: ['前测', '动机'],
    factor: '年级',
    reference: '高二',
    event: '0',
  }
  await cancel((s) => logisticReport(rows, binary, s))
  const prediction = await logisticReport(rows, binary, signal)
  template.innerHTML = renderMarkdown(prediction)
  check(
    prediction.includes('事件为 0') &&
      prediction.includes('参照水平为 高二') &&
      template.content.querySelectorAll('table').length === 3,
    '二元 Logistic 编码或输出异常',
  )
  note('二元 Logistic 取消、改选事件与参照水平、预测和分类通过')
  const grade = { kind: 'multinomial' as const, y: '年级', x: ['前测', '动机'] }
  const item = { kind: 'ordinal' as const, y: '效能1', x: ['前测', '动机'] }
  for (const model of [grade, item]) {
    await cancel((s) => logisticReport(rows, model, s))
    const report = await logisticReport(rows, model, signal)
    template.innerHTML = renderMarkdown(report)
    check(
      report.includes(model.kind === 'ordinal' ? '阈值' : '相对风险比') &&
        (model.kind === 'ordinal' || report.includes('| <i>6.668</i> | 4 | <i>.155</i> |')) &&
        template.content.querySelectorAll('table').length === 2,
      '有序或多项 Logistic 表格异常',
    )
  }
  const design = {
    mode: 'size' as const,
    alpha: 0.05,
    target: 0.8,
    groups: 3,
    predictors: 4,
    tested: 1,
    loss: 10,
  }
  for (const [kind, effect, expected] of [
    ['independent', 0.5, 144],
    ['one', 0.5, 38],
    ['paired', 0.5, 38],
    ['anova', 0.25, 177],
    ['regression', 0.15, 62],
  ] as const) {
    const params = { ...design, kind, effect }
    await cancel((s) => powerReport([], params, s))
    const recommendation = await powerReport([], params, signal)
    check(recommendation.includes('**' + expected + ' 人**'), '样本量不符 ' + kind)
  }
  note('有序和多项 Logistic、t 和 F 设计检验力取消与复算通过')
  check(!activeWorkers(), '原生计算启动或遗留了后台任务')
  note(
    'McNemar、偏相关、Welch、Pearson 检验力、正态性、ICC、重复测量和四种秩检验通过，后台任务为 0',
  )
}

const clean = (text: string) =>
  !/TypeScript|WebAssembly|webR|Worker|原生\s*TS/i.test(text) &&
  (getLanguage() === 'en' ? !/\p{Script=Han}/u.test(text) : !/不能|不代表/.test(text))
async function checkReports(signal: AbortSignal) {
  const template = document.createElement('template')
  let count = 0,
    tables = 0
  for (const sample of ['practice', 'mixed', 'profiles'] as const) {
    const sheet = await fixtureSheet(signal, sample)
    const { cols, data } = prepareRows(sheet.rows)
    const { dataCols, dataRows } = calculate(cols, data)
    const study = await newStudy(data, dataCols)
    const entries: Entry[] = []
    for (const label of Object.values(labels)) {
      const method = methodCases[label]
      if (method.sample !== sample) continue
      signal.throwIfAborted()
      const tool = analysisTools.find(
        (t) => t.method === label && t.schema.safeParse(method.parameters).success,
      )
      if (!tool) throw Error('缺少分析工具 ' + label)
      const params: unknown =
        getLanguage() === 'en'
          ? JSON.parse(translateFixture(JSON.stringify(method.parameters)))
          : method.parameters
      const { columns } = tool.resolve(params, dataCols)
      const result = await tool.execute(params, {
        rows: dataRows,
        cols: dataCols,
        signal,
      })
      const entry = entryOf(result, columns, study, dataRows, 'manual')
      template.innerHTML = renderMarkdown(entry.report)
      check(
        template.content.textContent.trim() && clean(template.content.textContent),
        '报告正文异常 ' + label,
      )
      const rendered = template.content.querySelectorAll('table')
      const parsed = reportTables(entry.report)
      check(parsed.length === rendered.length, '助手与显示表数不一致 ' + label)
      for (const [index, t] of rendered.entries()) {
        const table = parsed[index]
        check(
          t.tBodies[0].rows.length === table.rows.length &&
            t.rows[0].cells.length === table.header.length,
          '导出或引用行列与报告不一致 ' + label,
        )
        check(
          t.rows.length > 1 &&
            Array.from(t.rows).every((row) => row.cells.length === t.rows[0].cells.length),
          '表格列数不一致 ' + label,
        )
      }
      check(!activeWorkers(), '报告任务未释放 ' + label)
      entries.push(entry)
      tables += rendered.length
      count++
    }
    const content = sections(bookItems(entries), initialSettings, study)
    const output = (kind: 'md' | 'docx') =>
      generateBook(content, initialSettings, kind, signal, () => {})
    const markdown = await (await output('md')).text()
    check(
      clean(markdown.replaceAll(/data:image\/png;base64,[A-Za-z0-9+/=]+/g, '')),
      'Markdown 语言或正文异常 ' + sample,
    )
    const bytes = new Uint8Array(await (await output('docx')).arrayBuffer())
    const name = 'word/document.xml'
    const xml = unzipSync(bytes, { filter: (f) => f.name === name })[name]
    const doc = new DOMParser().parseFromString(strFromU8(xml), 'application/xml')
    const text = doc.documentElement.textContent
    check(
      !doc.querySelector('parsererror') && clean(text) && text.includes(initialSettings.title),
      'Word 导出正文异常 ' + sample,
    )
    for (const section of content)
      if (section.item.kind !== 'chart') {
        check(text.includes(section.caption), 'Word 缺少 ' + section.caption)
        check(markdown.includes(reportLabel(section.caption)), 'Markdown 缺少 ' + section.caption)
      }
    check(!activeWorkers(), '导出任务未释放')
  }
  check(count === Object.keys(methodCases).length, '统计报告检查不完整')
  note(
    getLanguage() +
      ' · ' +
      count +
      ' 份统计报告，渲染 ' +
      tables +
      ' 张表，Markdown 与 Word 导出通过',
  )
}

async function run(signal: AbortSignal) {
  checkReport()
  await checkNative(signal)
  await checkFigures(signal)
  await fileRoundTrip(signal)
  await largeFile(signal)
  const practice = prepareRows((await fixtureSheet(signal)).rows).data
  const variables = ['动机1', '动机2', '动机3', '动机4', '效能1', '效能2', '效能3', '效能4']
  const omega = (s: AbortSignal) =>
    homoReliabilityReport(practice, { variables, calculateOmega: true }, s)
  const efa = (s: AbortSignal, iterations = 20) =>
    efaReport(
      practice,
      {
        variables,
        ordinal: true,
        extraction: 'minres',
        rotation: 'oblimin',
        iterations,
        seed: 2026,
      },
      s,
    )
  const mixed = prepareRows((await fixtureSheet(signal, 'mixed')).rows).data
  const profiles = prepareRows((await fixtureSheet(signal, 'profiles')).rows).data
  const hlm = (s: AbortSignal) => multilevelReport(mixed, { y: '表现', cluster: '被试' }, s)
  const lmm = (s: AbortSignal) =>
    longitudinalReport(
      mixed,
      {
        subject: '被试',
        time: '时间',
        group: '组别',
        reference: '对照组',
        controls: ['投入'],
        y: '表现',
        random: 'slope',
      },
      s,
    )
  const lpa = (s: AbortSignal) =>
    profileReport(
      profiles,
      {
        variables: ['动机', '效能'],
        scale: 'z',
        maxClasses: 4,
        starts: 20,
        seed: 1234,
        variance: 'equal',
      },
      s,
    )
  const factors = [
    { name: 'A', items: variables.slice(0, 4) },
    { name: 'B', items: variables.slice(4) },
  ]
  const cfa = (s: AbortSignal) =>
    cfaReport(practice, { factors, estimator: 'WLSMV', missing: 'listwise', group: '组别' }, s)
  const sem = (s: AbortSignal, B = 100) =>
    structuralReport(
      practice,
      {
        estimator: 'ML',
        missing: 'listwise',
        B,
        seed: 2026,
        equations: [
          { outcome: '动机', predictors: ['支持'] },
          { outcome: '投入', predictors: ['动机', '支持'] },
        ],
      },
      s,
    )
  for (const fn of [hlm, lmm, omega, cfa, sem]) await cancel(fn)
  for (const [name, job] of [
    ['EFA', (s: AbortSignal) => efa(s, 1000)],
    ['有序 CFA', cfa],
    ['SEM', (s: AbortSignal) => sem(s, 10000)],
  ] as const) {
    const controller = new AbortController()
    const untrack = trackTask(controller.signal, () => controller.abort())
    try {
      await job(controller.signal)
      throw new Error(name + ' 未在计算中取消')
    } catch (reason) {
      if (reason !== controller.signal.reason) throw reason
    } finally {
      untrack()
    }
    check(!activeWorkers(), name + ' 取消未释放任务')
  }
  note('Omega、平行分析、多层与追踪模型、CFA、SEM 取消通过')
  let start = performance.now()
  for (let round = 1; round <= 10; round++) {
    signal.throwIfAborted()
    const result = await hlm(signal)
    const duration = Math.round(performance.now() - start)
    check(mixed.length === 169 && result.includes('ICC = <i>.573'), 'HLM 数值偏差')
    check((await omega(signal)).includes('<i>.863</i>'), 'Omega 数值偏差')
    const measurement = await cfa(signal)
    check(
      measurement.includes('85.663') &&
        measurement.includes('潜均值差') &&
        !measurement.includes('拟合失败'),
      '有序 CFA 等价性异常',
    )
    const paths = await sem(signal)
    check(
      paths.includes('有效 100 / 100 次') &&
        paths.includes('特定间接') &&
        paths.includes('Boot SE'),
      'SEM 重抽样异常',
    )
    const exploration = await efa(signal)
    check(
      exploration.report.includes('平行分析建议 2 个因子') && exploration.chart.series.length === 3,
      'EFA 数值偏差',
    )
    const growth = await lmm(signal)
    check(growth.report.includes('463.399') && growth.chart.series.length === 2, 'LMM 数值偏差')
    await cancel(lpa)
    const model = await lpa(signal)
    check(
      profiles.length === 180 &&
        model.report.includes('972.749') &&
        model.report.includes('BIC 最小的是 2 类'),
      'LPA 数值偏差',
    )
    const count = document.body.childElementCount
    check(
      (await printChart(model.chart, signal)).startsWith('data:image/png;base64,'),
      '报告插图生成失败',
    )
    check(document.body.childElementCount === count, '报告插图容器未释放')
    const svg = figureSVG(reportFigure(model.chart))
    host.replaceChildren(svg)
    try {
      await readyFonts(svg)
      host.style.width = (round % 2 ? 320 : 390) + 'px'
      check(svg.querySelectorAll('path').length > 2, '图中无数据路径')
      await cancel((s) => chartFile(host.id, 300, s))
    } finally {
      host.replaceChildren()
    }
    check(
      !host.querySelector('canvas,svg') && !svg.isConnected && activeWorkers() === 0,
      '资源未释放',
    )
    const heap =
      'memory' in performance &&
      performance.memory &&
      typeof performance.memory === 'object' &&
      'usedJSHeapSize' in performance.memory
        ? '，JS 堆约 ' + Math.round(Number(performance.memory.usedJSHeapSize) / 1048576) + ' MiB'
        : ''
    note(`第 ${round} 轮　HLM ${duration} ms，后台任务 0，图表 0${heap}`)
    start = performance.now()
  }
  await checkReports(signal)
  try {
    setLanguage('en', false)
    await checkReports(signal)
  } finally {
    setLanguage('zh', false)
  }
  note('全部通过，后台任务 0')
}

const listeners = new AbortController()
function begin() {
  if (current) return
  current = new AbortController()
  button.disabled = true
  stop.disabled = false
  log.textContent = ''
  void run(current.signal)
    .catch((reason) => note(current?.signal.aborted ? '已停止' : String(reason)))
    .finally(() => {
      current?.abort()
      current = undefined
      button.disabled = false
      stop.disabled = true
    })
}
button.addEventListener('click', begin, { signal: listeners.signal })
function halt() {
  current?.abort()
}
stop.addEventListener('click', halt, { signal: listeners.signal })
window.addEventListener('pagehide', halt, { signal: listeners.signal })
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    listeners.abort()
    halt()
  })
