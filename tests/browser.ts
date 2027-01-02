import { exploratory, type FactorInput } from 'psychpen/factors'
import {
  compareSem,
  fitMeasurement,
  fitMimic,
  longitudinalInvariance,
  secondOrderInvariance,
  fitLatentInteraction,
  fitSem,
  prepareCfa,
  fitEsem,
  latentModel,
  prepareSem,
  type CfaInput,
} from 'psychpen/sem'
import { exportFormats } from 'psychpen/sheet'
import { openZip } from 'psychpen/zip'

import { PLOTS_SUB_PAGES_LABELS as P } from '../src/hooks/useNav'
import { mcnemarReport, partialAnalysis, shapiroReport } from '../src/lib/calculates/associations'
import { cfaReport } from '../src/lib/calculates/cfaReport'
import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { efaReport } from '../src/lib/calculates/efaReport'
import { factorialReport } from '../src/lib/calculates/factorialReport'
import { ancovaReport, manovaReport } from '../src/lib/calculates/generalLinear'
import { numericColumns } from '../src/lib/calculates/groups'
import { logisticReport } from '../src/lib/calculates/logistic'
import { iccReport } from '../src/lib/calculates/measurement'
import { multilevelReport, longitudinalReport } from '../src/lib/calculates/mixed'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { calculate } from '../src/lib/calculates/pipeline'
import { powerReport } from '../src/lib/calculates/power'
import { rankReport } from '../src/lib/calculates/rankReports'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { reportLabel } from '../src/lib/calculates/reportLabel'
import { repeatedAnalysis, welchAnalysis } from '../src/lib/calculates/robustAnova'
import { runFactorial } from '../src/lib/calculates/runFactorial'
import { runExploratory } from '../src/lib/calculates/runFactors'
import { runAdvancedSem, runLatent } from '../src/lib/calculates/runLatent'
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
import { reportTitle, sections } from '../src/lib/publication/book'
import { printChart } from '../src/lib/publication/capture'
import { reportFigure } from '../src/lib/publication/chart'
import { generateBook } from '../src/lib/publication/export'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf, methodId, type Entry } from '../src/lib/records/report'
import { reportTables } from '../src/lib/reportMarkdown'
import { encodeSheet, loadRows } from '../src/lib/sheet/load'
import { analysisTools } from '../src/tools/funcs/statistics'
import {
  binaryHigher,
  binaryHsRows,
  extendedSemCases,
  extendedSemRows,
  partialCfaCase,
  measurementCases,
  methodCases,
  multivariateVariants,
  permutationCases,
  samples,
} from './fixtures/methods'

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
function modelOptions<T extends { kind: string }>({ kind: _kind, ...rest }: T) {
  return rest
}
async function checkParallel(columns: number[][], signal: AbortSignal) {
  const factors: FactorInput = {
    columns: columns.map((c) => Float64Array.from(c)),
    ordinal: false,
    requested: 5,
    compare: [],
    extraction: 'minres',
    rotation: 'oblimin',
    bootstrap: 10,
    scores: 'regression',
    iterations: 100,
    seed: 2026,
  }
  const expected = exploratory(factors)
  check(
    JSON.stringify(await runExploratory(factors, signal)) === JSON.stringify(expected),
    'EFA 并行抽样或旋转结果不一致',
  )
  // Repeat the rows to cross the WLSMV panel boundary without changing the item margins.
  const ordinal: CfaInput = {
    kind: 'cfa',
    groups: [
      columns.map((c) => Float64Array.from({ length: 5 * c.length }, (_, i) => c[i % c.length])),
    ],
    sizes: [5, 5, 5, 5, 5],
    estimator: 'WLSMV',
    fiml: false,
    compare: false,
    steps: [],
  }
  // Materialize the custom model's rows before runLatent transfers the column buffers.
  const indicators = ordinal.groups[0].map((_, i) => 'x' + i)
  const rows = Array.from({ length: ordinal.groups[0][0].length }, (_, r) =>
    Object.fromEntries(ordinal.groups[0].map((col, i) => [indicators[i], col[r]])),
  )
  const fit = latentModel(ordinal)
  check(
    JSON.stringify(await runLatent(ordinal, signal)) === JSON.stringify(fit),
    'WLSMV 分块结果不一致',
  )
  const models = [
    {
      estimator: 'WLSMV' as const,
      factors: Object.fromEntries(
        ordinal.sizes.map((_, i) => ['F' + i, indicators.slice(i * 5, i * 5 + 5)]),
      ),
    },
  ]
  const custom = (s: AbortSignal) => runAdvancedSem(rows, { models: JSON.stringify(models) }, s)
  await cancel(custom)
  const result = await custom(signal)
  check(
    JSON.stringify(result.models) === JSON.stringify(compareSem(rows, models).models),
    '自定义有序模型的并行结果不一致',
  )
  const hs = (await fixtureSheet(signal, measurementCases.sample)).rows
  const { cfa: measurement } = measurementCases
  const measure = (s: AbortSignal) =>
    runAdvancedSem(hs, { models: JSON.stringify([measurement]) }, s)
  await cancel(measure)
  const validity = (await measure(signal)).measurement?.validity
  check(
    validity?.bootstrap?.used === 100 &&
      JSON.stringify(validity) === JSON.stringify(fitMeasurement(hs, measurement).validity),
    '测量模型信效度重抽样结果不一致',
  )
  const exploratoryModel = { ...measurementCases.esem, rotation: 'biquartimin' } as const
  const rotated = await runAdvancedSem(
    hs,
    { models: JSON.stringify([{ kind: 'esem', ...exploratoryModel }]) },
    signal,
  )
  check(
    JSON.stringify(rotated.models[0].parameters) ===
      JSON.stringify(fitEsem(hs, exploratoryModel).parameters),
    '双因子 ESEM 联合估计结果不一致',
  )
  const { input: partial } = prepareCfa(hs, partialCfaCase)
  const paired = latentModel(partial)
  check(
    paired.pairwiseMeans.length === 3 &&
      JSON.stringify(await runLatent(partial, signal)) === JSON.stringify(paired),
    '部分等价模型的组间均值比较不一致',
  )
  const binary = binaryHsRows(hs)
  const joint = await runAdvancedSem(binary, { models: JSON.stringify([binaryHigher]) }, signal)
  check(
    JSON.stringify(joint.extension?.result) ===
      JSON.stringify(secondOrderInvariance(binary, modelOptions(binaryHigher))),
    '二阶有序等价模型在 Worker 中的结果不一致',
  )
  const repeated = extendedSemRows()
  const {
    longitudinal,
    mimic,
    interaction,
    secondOrderInvariance: higher,
    nonlinear,
  } = extendedSemCases
  const extensions = [
    [longitudinal, longitudinalInvariance(repeated, modelOptions(longitudinal))],
    [higher, secondOrderInvariance(repeated, modelOptions(higher))],
    [mimic, fitMimic(repeated, modelOptions(mimic))],
    [interaction, fitLatentInteraction(repeated, modelOptions(interaction))],
  ] as const
  for (const [spec, direct] of extensions) {
    const worker = await runAdvancedSem(repeated, { models: JSON.stringify([spec]) }, signal)
    check(
      worker.extension?.kind === spec.kind &&
        JSON.stringify(worker.extension.result) === JSON.stringify(direct),
      spec.kind + ' 在 Worker 中的结果不一致',
    )
  }
  const constrained = await runAdvancedSem(
    repeated,
    { models: JSON.stringify([nonlinear]) },
    signal,
  )
  check(
    JSON.stringify(constrained.models[0]) === JSON.stringify(fitSem(repeated, nonlinear)),
    '非线性参数约束的估计结果不一致',
  )
  const { input } = prepareSem(hs, {
    factors: ['A', 'B', 'C'].map((name, i) => ({
      name,
      items: [1, 2, 3].map((j) => 'x' + (i * 3 + j)),
    })),
    equations: [
      { outcome: 'B', predictors: ['A'] },
      { outcome: 'C', predictors: ['B', 'A'] },
    ],
    estimator: 'ML',
    missing: 'listwise',
    B: 2500,
    seed: 2026,
  })
  const reference = latentModel(input)
  check(
    JSON.stringify(await runLatent(input, signal)) === JSON.stringify(reference),
    'SEM 并行重抽样结果不一致',
  )
  check(!activeWorkers(), '并行任务未释放')
  note('EFA、WLSMV 和 SEM 重抽样与单线程结果一致')
}

async function fixtureSheet(signal: AbortSignal, name: string) {
  const response = await fetch('/packages/psychpen/benchmarks/datasets/' + name + '.csv', {
    signal,
  })
  if (!response.ok) throw new Error(name + ': ' + response.status)
  return loadRows(new File([await response.blob()], name + '.csv'), signal)
}
async function fileRoundTrip(signal: AbortSignal) {
  const rows = [
    { 编号: '001', 题目: 1 },
    { 编号: '002', 题目: 2.5 },
    { 编号: '003', 题目: -3 },
  ]
  await cancel((s) => encodeSheet(rows, 'xlsx', '模拟', s))
  check(activeWorkers() === 0, '取消导出后后台任务未释放')
  for (const format of exportFormats) {
    const bytes = await encodeSheet(rows, format, '模拟', signal)
    const result = await loadRows(new File([bytes], '模拟.' + format), signal)
    check(JSON.stringify(result.rows) === JSON.stringify(rows), format + ' 往返内容不一致')
    const sparse = [
      { id: 2, x: 0 },
      { id: 3, x: 6 },
    ]
    const header = ['id', 'score', 'x'].map((name) => ({ name }))
    const filtered = await encodeSheet(sparse, format, '筛选后', signal, header)
    const read = await loadRows(new File([filtered], '筛选后.' + format), signal)
    check(JSON.stringify(read.cols) === JSON.stringify(header), format + ' 筛选后丢失空列')
    check(read.rows[0].x === 0 && read.rows[0].score === undefined, format + ' 筛选后数据错位')
    check(!Object.hasOwn(sparse[0], 'score'), '导出改动了源数据')
    check(activeWorkers() === 0, format + ' 读写后后台任务未释放')
  }
  for (const ext of ['xls', 'dta', 'sav', 'parquet']) {
    const name = 'sample.' + ext
    const response = await fetch('/tests/fixtures/' + name, { signal })
    check(response.ok, name + ' 加载失败')
    const sheet = await loadRows(new File([await response.blob()], name), signal)
    const { rows: data } = sheet
    check(
      data.length === 4 &&
        data[2].score === -3 &&
        data[3].score === undefined &&
        data[3].group === 'B',
      name + ' 负数或缺失值导入错误',
    )
    check(activeWorkers() === 0, name + ' 读取后后台任务未释放')
  }
  const ids = await loadRows(new File(['[{"id":9007199254740993}]'], 'id.json'), signal)
  check(ids.rows[0].id === '9007199254740993', 'JSON 长整数精度丢失')
  const csv = await loadRows(new File(['a,b,c\n,2,\n1,3,'], 'table.csv'), signal)
  check(csv.cols.map((col) => col.name).join() === 'a,b,c', 'CSV 空列或列顺序错误')
  const big5 = await loadRows('BIG5', signal)
  check(big5.rows.length === 19719 && big5.rows[0].E1 === 4, 'BIG5 压缩数据导入错误')
  let rejected = false
  try {
    await loadRows(new File(['{}'], '错误.json'), signal)
  } catch (e) {
    rejected = e instanceof Error && e.message.includes('JSON')
  }
  check(rejected && activeWorkers() === 0, '异常文件未拒绝或任务未释放')
  note('XLSX、CSV、JSON 往返及 XLS、DTA、SAV、Parquet 导入通过，取消和异常后后台任务 0')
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
  const { rows: data, cols } = result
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
      '',
      '[变量名](https://example.org/)',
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
    body.textContent?.includes('变量名') &&
      !body.querySelector('a,img,svg,form,script,iframe,[onclick],[style],[src],[href]'),
    '报告中保留了外部资源或主动内容',
  )
  template.innerHTML = renderMarkdown('效应量 $d$\n\n$$\nd = \\frac{a}{b}\n$$')
  check(
    body.querySelector('p svg[aria-label="d"] text') &&
      body.querySelector('svg.math-block[viewBox] rect') &&
      !body.querySelector('[style], [src], [href], [font-family]'),
    '报告公式、分数线或无障碍标签缺失',
  )
  note('报告排版和内容过滤通过')
}

async function checkFigures(signal: AbortSignal) {
  const { cols, rows: data } = await fixtureSheet(signal, 'NeuroCog')
  const { dataRows: rows, dataCols } = calculate(cols, data)
  const spec = {
    page: P.STACK_LINE_PLOT,
    stackVar: 'Sex',
    variables: ['Speed', 'Attention', 'Memory'],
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
    check(svg.textContent?.includes('40.43') && svg.querySelector('tspan'), '均值或下标排版异常')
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
      variables: ['Attention', 'Visual', 'Speed'],
      correction: 'holm' as const,
    },
    rows,
    cols: dataCols,
  }
  await cancel((s) => generateFigure(inputs, s))
  const heat = await generateFigure(inputs, signal)
  check(heat.table[1][2] === '0.501' && activeWorkers() === 0, '后台绘图结果或清理异常')
  note('静态 SVG、嵌入字体、300/600 dpi、过期图保护和相关热图通过')

  const study = newStudy(data, dataCols).id
  const content = sections([
    {
      id: 'chart-1',
      study,
      title: '认知测验',
      columns: [spec.stackVar, ...spec.variables],
      figure,
    },
    { id: 'chart-2', study, title: '相关系数', columns: inputs.spec.variables, figure: heat },
  ])
  const book = (kind: 'docx' | 'md', active = signal) => generateBook(content, kind, active)
  await cancel((s) => book('docx', s))
  await cancel((s) => book('md', s))
  const bundle = openZip(await (await book('md')).arrayBuffer())
  const md = new TextDecoder().decode(await bundle.read('report.md'))
  const files = openZip(await (await book('docx')).arrayBuffer())
  const xml = new TextDecoder().decode(await files.read('word/document.xml'))
  const extents = [...xml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"/g)]
  check(extents.length === 2 && !md.includes('data:image'), '文档缺少独立绘图')
  for (const [i, section] of content.entries()) {
    const path = 'images/figure-' + (i + 1) + '.png'
    const image = await bundle.read(path)
    check(
      md.includes('](' + path + ')') && image[0] === 137 && image[1] === 80,
      'Markdown 配图缺失',
    )
    const png = await files.read('word/media/plot' + (i + 1) + '.png')
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
    const ratio = Number(extents[i][1]) / Number(extents[i][2])
    check(Math.abs(view.getUint32(16) / view.getUint32(20) - ratio) < 1e-5, 'Word 改变了插图比例')
    check(md.includes(section.caption) && xml.includes(section.caption), '独立图编号或标题丢失')
  }
  check(activeWorkers() === 0, '报告绘图任务未释放')
  note('独立图快照、Word 图题和纵横比、Markdown 与取消导出通过')
}

async function checkNative(signal: AbortSignal) {
  const rows = (await fixtureSheet(signal, 'NeuroCog')).rows
  const growth = (await fixtureSheet(signal, 'VocabGrowth')).rows
  const adhd = (await fixtureSheet(signal, 'ADHD_df')).rows
  const { report: mc } = mcnemarReport(adhd, { variables: ['distract', 'forget'] }, signal)
  const partial = await partialAnalysis(
    rows,
    { variables: ['Attention', 'Verbal', 'Visual'], controls: ['Age'] },
    signal,
  )
  const { report: welch } = await welchAnalysis(rows, { value: 'Memory', group: 'Dx' }, signal)
  const power = await powerReport(
    [],
    { kind: 'correlation', mode: 'size', alpha: 0.05, target: 0.8, effect: 0.3 },
    signal,
  )
  const template = document.createElement('template')
  template.innerHTML = renderMarkdown([mc, partial.report, welch, power].join('\n\n'))
  const tables = template.content.querySelectorAll('table')
  check(tables.length === 6 && tables[5].rows[0].cells[0].textContent === '|ρ|', '原生报告表格异常')
  await cancel((s) => welchAnalysis(rows, { value: 'Memory', group: 'Dx' }, s))
  const { report: sw } = await shapiroReport(rows, { variables: ['Age', 'Memory'] }, signal)
  const { report: icc } = iccReport(growth, { variables: ['grade8', 'grade9'] }, signal)
  const measurements = { value: ['grade8', 'grade9', 'grade10'] }
  const { report: repeated } = await repeatedAnalysis(growth, measurements, signal)
  template.innerHTML = renderMarkdown([sw, icc, repeated].join('\n\n'))
  const result = template.content.querySelectorAll('table')
  check(
    result[0].rows.length === 3 &&
      result[1].rows.length === 7 &&
      repeated.includes('Mauchly <i>W</i>') &&
      repeated.includes('| grade8 | grade9 | -1.40 | 0.15'),
    '正态性、评分或球形性结果异常',
  )
  await cancel((s) => repeatedAnalysis(growth, measurements, s))
  const { report: mann } = await rankReport(rows, { value: 'Memory', group: 'Sex' }, 'mann', signal)
  const { report: wilcoxon } = await rankReport(
    growth,
    { variables: ['grade8', 'grade9'] },
    'wilcoxon',
    signal,
  )
  const { report: kruskal } = await rankReport(
    rows,
    { value: 'Memory', group: 'Dx' },
    'kruskal',
    signal,
  )
  const waves = { variables: measurements.value }
  const { report: friedman } = await rankReport(growth, waves, 'friedman', signal)
  template.innerHTML = renderMarkdown([mann, wilcoxon, kruskal, friedman].join('\n\n'))
  check(
    template.content.querySelectorAll('table').length === 8 &&
      mann.includes('| 6580 |') &&
      wilcoxon.includes('| 99 |') &&
      kruskal.includes('27.74') &&
      friedman.includes('66.76'),
    '秩检验表格或统计量异常',
  )
  const { report: exact } = await rankReport(growth.slice(0, 24), waves, 'friedman', signal)
  check((exact.match(/精确 \|/g) ?? []).length === 3, '小样本未使用精确分布')
  await cancel((s) => rankReport(growth, waves, 'friedman', s))
  const twoWay = { factorA: 'Dx', factorB: 'Sex', value: 'Memory', correction: 'holm' as const }
  const mixed = {
    group: 'Sex',
    variables: ['Speed', 'Attention', 'Memory'],
    correction: 'BH' as const,
  }
  const covariate = {
    group: 'Sex',
    value: 'Memory',
    controls: ['Age'],
    correction: 'bonferroni' as const,
  }
  const mult = {
    group: 'Dx',
    variables: ['Memory', 'Visual', 'Verbal'],
    controls: ['Age', 'Speed'],
  }
  const between = await factorialReport(rows, twoWay, signal)
  const within = await factorialReport(rows, mixed, signal)
  const { report: ancova } = await ancovaReport(rows, covariate, signal)
  const { report: manova } = await manovaReport(
    rows,
    { group: 'Sex', variables: ['Memory', 'Visual'] },
    signal,
  )
  const { report: mancova } = await manovaReport(rows, mult, signal)
  template.innerHTML = renderMarkdown(
    [between.report, within.report, ancova, manova, mancova].join('\n\n'),
  )
  check(
    template.content.querySelectorAll('table').length === 16 &&
      between.chart.series.length === 3 &&
      within.chart.categories?.join() === mixed.variables.join() &&
      within.report.includes('| 0.70 | .497 |') &&
      ancova.includes('共同取值范围') &&
      manova.includes('Hotelling–Lawley') &&
      mancova.includes('| Wilks | .95 |'),
    '一般线性模型报告、交互图或多元检验异常',
  )
  await cancel((s) => runFactorial(rows, { between: ['Dx', 'Sex'], value: 'Memory' }, s))
  await cancel((s) =>
    runFactorial(
      rows,
      {
        within: [
          { name: 'A', levels: ['1', '2'] },
          { name: 'B', levels: ['1', '2'] },
        ],
        variables: ['Speed', 'Attention', 'Memory', 'Verbal'],
      },
      s,
    ),
  )
  await cancel((s) => factorialReport(rows, twoWay, s))
  await cancel((s) => factorialReport(rows, mixed, s))
  await cancel((s) => ancovaReport(rows, covariate, s))
  await cancel((s) => manovaReport(rows, mult, s))
  note('两因素、混合设计、ANCOVA、MANOVA 和 MANCOVA 的 16 张表及交互图数据通过')
  const paths = { x: 'Speed', y: 'Visual', controls: ['Age'], seed: 2026, B: 100 }
  const multiple = {
    ...paths,
    mediators: ['Attention', 'Verbal'],
    model: 'serial' as const,
    group: 'Sex',
  }
  const conditional = {
    ...paths,
    m: 'Attention',
    w: 'Verbal',
    kind: 'continuous' as const,
    stage: 'second' as const,
  }
  await cancel((s) => multipleMediationAnalysis(rows, { ...multiple, B: 50000 }, s))
  await cancel((s) => conditionalAnalysis(rows, { ...conditional, B: 50000 }, s))
  const chain = await multipleMediationAnalysis(rows, multiple, signal)
  const moderated = await conditionalAnalysis(rows, conditional, signal)
  check(
    chain.tables.length === 5 &&
      chain.report.includes('Speed → Attention → Verbal → Visual') &&
      moderated.tables.length === 4 &&
      moderated.report.includes('第二阶段 · M → Y') &&
      moderated.report.includes('100 / 100'),
    '中介效应表或重抽样次数异常',
  )
  note('中介分析 Worker 取消、分组链式路径和第二阶段调节复算通过')
  const binary = {
    kind: 'binary' as const,
    y: 'Sex',
    x: ['Age', 'Attention'],
    factor: 'Dx',
    reference: 'Schizoaffective',
    event: 'Female',
  }
  await cancel((s) => logisticReport(rows, binary, s))
  const { report: prediction } = await logisticReport(rows, binary, signal)
  template.innerHTML = renderMarkdown(prediction)
  check(
    prediction.includes('事件为 Female') &&
      prediction.includes('参照水平为 Schizoaffective') &&
      template.content.querySelectorAll('table').length === 3,
    '二元 Logistic 编码或输出异常',
  )
  note('二元 Logistic 取消、改选事件与参照水平、预测和分类通过')
  const diagnosis = { kind: 'multinomial' as const, y: 'Dx', x: ['Age', 'Attention'] }
  const mood = (await fixtureSheet(signal, 'small.msq')).rows
  const item = { kind: 'ordinal' as const, y: 'anxious', x: ['jittery', 'calm'] }
  for (const [model, input] of [
    [diagnosis, rows],
    [item, mood],
  ] as const) {
    await cancel((s) => logisticReport(input, model, s))
    const { report } = await logisticReport(input, model, signal)
    template.innerHTML = renderMarkdown(report)
    check(
      report.includes(model.kind === 'ordinal' ? '阈值' : '相对风险比') &&
        (model.kind === 'ordinal' || report.includes('| 34.15 | 4 | < .001 |')) &&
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
  const tableCounts = new Map<string, number>()
  let tables = 0
  for (const sample of samples) {
    const sheet = await fixtureSheet(signal, sample)
    const { cols, rows: data } = sheet
    const { dataCols, dataRows } = calculate(cols, data)
    const study = newStudy(data, dataCols)
    const entries: Entry[] = []
    const cases = Object.values(labels)
      .filter((label) => methodCases[label].sample === sample)
      .flatMap<{ label: labels; key: string; params: object }>((label) => {
        const params = methodCases[label].parameters
        const standard = { label, key: label, params }
        if (!Object.hasOwn(permutationCases, methodId(label)))
          return [standard, ...multivariateVariants.filter((variant) => variant.label === label)]
        return [
          standard,
          {
            label,
            key: label + ' · permutation',
            params: { ...params, permutation: 'random', permutations: 99, seed: 73 },
          },
        ]
      })
    for (const { label, key, params } of cases) {
      signal.throwIfAborted()
      const tool = analysisTools.find(
        (t) => t.method === label && t.schema.safeParse(params).success,
      )
      if (!tool) throw Error('缺少分析工具 ' + label)
      const { columns } = tool.resolve(params, dataCols)
      const result = await tool.execute(params, {
        rows: dataRows,
        cols: dataCols,
        signal,
      })
      const entry = entryOf(result, columns, study, dataRows)
      if (
        label === labels.PCA ||
        label === labels.CLUSTERING ||
        label === labels.CCA ||
        label === labels.DISCRIMINANT
      )
        check(
          result.derived?.length &&
            result.derived.every((column) => column.values.length === dataRows.length) &&
            !('derived' in entry),
          '逐行结果长度或保存范围错误 ' + key,
        )
      if ('permutation' in params)
        check(
          entry.tables?.[0].id === 'permutation' &&
            entry.report.includes(getLanguage() === 'en' ? 'Random seed = 73.' : '随机种子为 73，'),
          '置换检验未保留随机种子 ' + label,
        )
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
      tableCounts.set(key, rendered.length)
    }
    const content = sections(entries)
    const output = (kind: 'md' | 'docx') => generateBook(content, kind, signal)
    const file = await output('md')
    const figures = content.filter((section) => section.kind !== 'markdown')
    const zip = figures.length ? openZip(await file.arrayBuffer()) : undefined
    const markdown = zip ? new TextDecoder().decode(await zip.read('report.md')) : await file.text()
    check(clean(markdown) && !markdown.includes('data:image'), 'Markdown 语言或正文异常 ' + sample)
    for (const [i] of figures.entries()) {
      const path = 'images/figure-' + (i + 1) + '.png'
      check(zip?.has(path) && markdown.includes('](' + path + ')'), 'Markdown 缺少 ' + path)
    }
    const archive = openZip(await (await output('docx')).arrayBuffer())
    const xml = new TextDecoder().decode(await archive.read('word/document.xml'))
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    const text = doc.documentElement.textContent
    check(
      !doc.querySelector('parsererror') && clean(text) && text.includes(reportTitle()),
      'Word 导出正文异常 ' + sample,
    )
    for (const section of content) {
      check(text.includes(section.caption), 'Word 缺少 ' + section.caption)
      check(markdown.includes(reportLabel(section.caption)), 'Markdown 缺少 ' + section.caption)
    }
    check(!activeWorkers(), '导出任务未释放')
  }
  check(
    tableCounts.size ===
      Object.keys(methodCases).length +
        Object.keys(permutationCases).length +
        multivariateVariants.length,
    '统计报告检查不完整',
  )
  note(
    `${getLanguage()} · ${tableCounts.size} 份统计报告，渲染 ${tables} 张表，Markdown 与 Word 导出通过`,
  )
  return tableCounts
}

async function run(signal: AbortSignal) {
  checkReport()
  const { checkMediationDiagrams } = await import('./mediation.browser')
  await checkMediationDiagrams()
  note('中介路径和调节箭头切换通过')
  await checkNative(signal)
  await checkFigures(signal)
  await fileRoundTrip(signal)
  await largeFile(signal)
  const { checkGrid } = await import('./grid.browser')
  await checkGrid()
  note('百万行、4096 列虚拟表格跳转、固定列和键盘操作通过')
  const items = (await fixtureSheet(signal, 'bfi')).rows
  const names = Array.from('ACENO').flatMap((key) => [1, 2, 3, 4, 5].map((j) => key + j))
  await checkParallel(numericColumns(items, names), signal)
  const variables = ['N1', 'N2', 'N3', 'N4', 'E1', 'E2', 'E3', 'E4']
  const omega = (s: AbortSignal) =>
    homoReliabilityReport(items, { variables: variables.slice(0, 4), calculateOmega: true }, s)
  const efa = (s: AbortSignal, iterations = 20) =>
    efaReport(
      items,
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
  const schools = (await fixtureSheet(signal, 'MathAchieve')).rows
  const sleep = (await fixtureSheet(signal, 'sleepstudy')).rows
  const neuro = (await fixtureSheet(signal, 'NeuroCog')).rows
  const hlm = (s: AbortSignal) => multilevelReport(schools, { y: 'MathAch', cluster: 'School' }, s)
  const lmm = (s: AbortSignal) =>
    longitudinalReport(
      sleep,
      { subject: 'Subject', time: 'Days', y: 'Reaction', random: 'slope' },
      s,
    )
  const lpa = (s: AbortSignal) =>
    profileReport(
      neuro,
      {
        variables: ['Speed', 'Attention'],
        scale: 'raw',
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
    cfaReport(items, { factors, estimator: 'WLSMV', missing: 'listwise', group: 'gender' }, s)
  const sem = (s: AbortSignal, B = 100) =>
    structuralReport(
      neuro,
      {
        estimator: 'ML',
        missing: 'listwise',
        B,
        seed: 2026,
        equations: [
          { outcome: 'Attention', predictors: ['Speed'] },
          { outcome: 'Visual', predictors: ['Attention', 'Speed'] },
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
    check(schools.length === 7185 && result.report.includes('ICC = .18'), 'HLM 数值偏差')
    check((await omega(signal)).report.includes('| .81 | .82 |'), 'Omega 数值偏差')
    const { report: measurement } = await cfa(signal)
    check(
      measurement.includes('981.91') &&
        measurement.includes('潜均值差') &&
        !measurement.includes('拟合失败'),
      '有序 CFA 等价性异常',
    )
    const { report: paths } = await sem(signal)
    check(
      paths.includes('有效 100 / 100 次') &&
        paths.includes('特定间接') &&
        paths.includes('Boot <i>SE</i>'),
      'SEM 重抽样异常',
    )
    const exploration = await efa(signal)
    check(
      exploration.report.includes('平行分析建议 3 个因子') && exploration.chart.series.length === 3,
      'EFA 数值偏差',
    )
    const growth = await lmm(signal)
    check(growth.report.includes('1755.63') && growth.chart.series.length === 1, 'LMM 数值偏差')
    await cancel(lpa)
    const model = await lpa(signal)
    check(
      neuro.length === 242 &&
        model.report.includes('-1872.18') &&
        model.report.includes('BIC 最小的是 3 类'),
      'LPA 数值偏差',
    )
    const count = document.body.childElementCount
    const png = await printChart(model.chart, signal)
    check(png.type === 'image/png' && png.size > 0, '报告插图生成失败')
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
  const zh = await checkReports(signal)
  try {
    setLanguage('en', false)
    const en = await checkReports(signal)
    for (const [label, count] of zh)
      check(en.get(label) === count, '中英文报告表格数量不一致 ' + label)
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
  log.dataset.status = 'running'
  void run(current.signal)
    .then(() => {
      log.dataset.status = 'passed'
    })
    .catch((reason) => {
      log.dataset.status = 'failed'
      note(current?.signal.aborted ? '已停止' : String(reason))
    })
    .finally(() => {
      current?.abort()
      current = undefined
      button.disabled = false
      stop.disabled = true
    })
}
button.addEventListener('click', begin, { signal: listeners.signal })
button.disabled = false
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
