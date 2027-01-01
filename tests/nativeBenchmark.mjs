import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve, extname, join, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

import { benchmarkRows } from './fixtures/benchmarkRows.mjs'

const [baseline, mode = 'small', target = '3.13'] = process.argv.slice(2)
// Two post-migration builds should return the same report without any runtime downloads.
const nativeBaseline = process.env.NATIVE_BASELINE === '1'
const byVersion = {
  3.13: ['mcnemarReport', 'partialAnalysis', 'welchAnalysis'],
  3.14: ['shapiroReport', 'repeatedAnalysis', 'iccReport'],
  3.15: ['mann', 'wilcoxon', 'kruskal', 'friedman'],
  3.16: ['twoWay', 'mixed', 'ancovaReport', 'manovaReport', 'mancova'],
  3.17: ['firstStage', 'secondStage', 'parallel', 'serialGroup'],
  3.18: ['binary', 'binaryFactor'],
  3.19: ['ordinal', 'multinomial'],
  3.21: ['cfaReport', 'cfaFiml', 'cfaOrdinal', 'structuralReport', 'semGroup', 'semBootstrap'],
  '3.20': ['homoReliabilityReport', 'efaReport', 'multilevelReport', 'longitudinalReport'],
}
const methods = byVersion[target]
const models = target === '3.20' || target === '3.21'
const mediation = target === '3.17'
const threaded = models || mediation
const rank = target === '3.15'
function category(key) {
  return key === 'ordinal' || key === 'multinomial'
}
function exportName(key) {
  if (key.startsWith('cfa')) return 'cfaReport'
  if (key.startsWith('sem')) return 'structuralReport'
  if (category(key)) return 'logisticReport'
  if (key.startsWith('power')) return 'powerReport'
  if (key.startsWith('binary')) return 'logisticReport'
  if (mediation) return key.endsWith('Stage') ? 'conditionalAnalysis' : 'multipleMediationAnalysis'
  if (rank) return 'rankReport'
  if (key === 'twoWay' || key === 'mixed') return 'factorialReport'
  if (key === 'mancova') return 'manovaReport'
  return key
}
if (
  !baseline ||
  !Array.isArray(methods) ||
  (!['small', 'large'].includes(mode) && !(rank && mode === 'exact'))
)
  throw new Error(
    '用法：node tests/nativeBenchmark.mjs 旧版资源目录 [small|large|exact] [3.13|3.14|3.15|3.16|3.17|3.18|3.19|3.20|3.21]，exact 仅用于 3.15',
  )
const { chromium } = createRequire(import.meta.url)('playwright')
const rounds = nativeBaseline ? 1 : 7
const large = mode === 'large'
if (target === '3.13' && !large) methods.push('powerReport')
if (target === '3.19' && !large)
  methods.push('powerIndependent', 'powerPaired', 'powerOne', 'powerAnova', 'powerRegression')
const sources = [resolve(baseline), resolve('.cloudflare/output/v1/workers/default/assets')]
const records = []
const servers = []
let browser
let loads = []
const cache = new Map()
const packages = new Map()
async function serve(root) {
  const entries = {}
  for (const f of readdirSync(join(root, 'build'))) {
    if (
      !/^(associations|robustAnova|measurement|power|rankReports|generalLinear|factorialReport|conditional|multipleMediation|logistic|efaReport|reliabilityReports|mixed|cfaReport|structural)-.*\.js$/.test(
        f,
      )
    )
      continue
    const data = readFileSync(join(root, 'build', f), 'utf8')
    for (const key of methods)
      if (data.includes(' as ' + exportName(key))) entries[key] = '/build/' + f
  }
  for (const key of methods) if (!entries[key]) throw Error('找不到产物 ' + key)
  const app = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost').pathname
    if (url === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end('<!doctype html><title>PsychPen test</title>')
      return
    }
    if (!/^\/(build\/|_webr\/)/.test(url)) {
      res.writeHead(404)
      res.end()
      return
    }
    const p = resolve(root, '.' + url)
    if (!p.startsWith(root + sep)) {
      res.writeHead(403)
      res.end()
      return
    }
    if (!cache.has(p)) {
      try {
        const raw = readFileSync(p)
        cache.set(p, { bytes: raw.length, body: gzipSync(raw, { level: 6 }) })
      } catch {
        res.writeHead(404)
        res.end()
        return
      }
    }
    const { bytes, body } = cache.get(p)
    const type =
      { '.js': 'text/javascript', '.wasm': 'application/wasm' }[extname(p)] ||
      'application/octet-stream'
    loads.push({ url, raw: bytes, gzip: body.length })
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Encoding': 'gzip',
      'Content-Length': body.length,
      'Cache-Control': /^\/build\/\w+\.worker-/.test(url)
        ? 'public, max-age=31536000, immutable'
        : 'no-store',
    })
    res.end(body)
  })
  await new Promise((done, fail) => app.on('error', fail).listen(0, '127.0.0.1', done))
  servers.push(app)
  return { base: 'http://127.0.0.1:' + app.address().port + '/', entries }
}
const median = (xs) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]
function summarize(responses) {
  return {
    requests: responses.length,
    raw: responses.reduce((s, x) => s + x.raw, 0),
    gzip: responses.reduce((s, x) => s + x.gzip, 0),
  }
}
// Legacy reports duplicate the single-group label and leave AIC and BIC blank for WLSMV.
function modelRows({ key, version, report }) {
  if (target !== '3.21' || version !== 0)
    return report.split('\n').filter((line) => line.startsWith('|'))
  const single = key !== 'cfaOrdinal' && key !== 'semGroup'
  return report
    .split('\n\n')
    .filter((block) => block.startsWith('|'))
    .flatMap((block) => {
      const lines = block.split('\n')
      if (single && lines[0].startsWith('| 组别 | ')) {
        return lines.map((line, i) => {
          const prefix = '| ' + (i === 0 ? 'Sex' : i === 1 ? ':---:' : '全样本') + ' | '
          if (!line.startsWith(prefix)) throw Error('组别列不符 ' + key)
          return '| ' + line.slice(prefix.length)
        })
      }
      if (key === 'cfaOrdinal' && lines[0].endsWith(' | AIC | BIC |')) {
        return lines.map((line, i) => {
          const suffix = i === 0 ? ' AIC | BIC |' : i === 1 ? ' :---: | :---: |' : ' — | — |'
          if (!line.endsWith(suffix)) throw Error('有序模型信息准则不符')
          return line.slice(0, -suffix.length)
        })
      }
      return lines
    })
}

// Derived statistics also depend on the legacy numerical Hessian and convergence tolerance.
function categoryLayout(report, values) {
  return report
    .split('\n')
    .map((line) => {
      const cells = line.split(' | ')
      return cells
        .map((cell, index) =>
          cell.replace(/<i>(-?\d*\.\d+)(\**)<\/i>/g, (_, value, stars) => {
            const number = Number(value)
            const derived = cells.length === 8 && [4, 6, 7].includes(index)
            values.push({
              number,
              tolerance: 0.001 + (derived ? Math.abs(number) * 0.0002 : 0),
            })
            return '#' + stars
          }),
        )
        .join(' | ')
    })
    .join('\n')
}

// The legacy multinomial likelihood-ratio test counted intercepts in its degrees of freedom.
function checkCategory(key, oldReport, report) {
  if (key === 'multinomial') {
    const old = ' | 6 | <i><.001***</i> |'
    const current = ' | 4 | <i><.001***</i> |'
    if (!oldReport.includes(old) || !report.includes(current)) throw Error('多项模型似然比检验异常')
    oldReport = oldReport.replace(old, current)
  }
  const a = [],
    b = []
  if (
    categoryLayout(oldReport, a) !== categoryLayout(report, b) ||
    a.length !== b.length ||
    !a.length
  )
    throw Error('分类模型表格或类别不一致')
  const changes = a.map((value, i) => Math.abs(b[i].number - value.number))
  if (changes.some((delta, i) => delta > a[i].tolerance + 1e-10))
    throw Error('分类模型差异超过显示精度范围')
  console.log('report', key, 'changed', changes.filter(Boolean).length, 'max', Math.max(...changes))
}

function sample(key) {
  if (key.startsWith('power')) return { dataset: null, rows: [] }
  const dataset =
    {
      mcnemarReport: 'schizophrenia2',
      iccReport: 'sleep_disorder_df',
      repeatedAnalysis: 'VocabGrowth',
      friedman: 'VocabGrowth',
      wilcoxon: 'VocabGrowth',
      multilevelReport: 'MathAchieve',
      longitudinalReport: 'sleepstudy',
      ordinal: 'bfi',
      partialAnalysis: large ? 'bfi' : 'NeuroCog',
    }[key] ?? (models && key !== 'semBootstrap' ? 'bfi' : 'NeuroCog')
  if (key === 'cfaFiml') return { dataset, rows: benchmarkRows(dataset, large ? 20 : 1, true) }
  const rows = benchmarkRows(dataset)
  if (mode === 'exact') {
    if (dataset === 'NeuroCog') {
      const groups = [...new Set(rows.map((r) => r.Dx))]
      return { dataset, rows: groups.flatMap((dx) => rows.filter((r) => r.Dx === dx).slice(0, 8)) }
    }
    return { dataset, rows: rows.slice(0, 24) }
  }
  if (!large) return { dataset, rows }
  if (dataset === 'sleepstudy') return { dataset, rows: benchmarkRows(dataset, 30) }
  if (dataset === 'MathAchieve') return { dataset, rows: benchmarkRows(dataset, 2) }
  const n = key === 'shapiroReport' ? 5000 : 12000
  return { dataset, rows: benchmarkRows(dataset, Math.ceil(n / rows.length)).slice(0, n) }
}

async function measure(src, key, version, round) {
  const isNative = version === 1 || nativeBaseline
  const ctx = await browser.newContext()
  try {
    // Replay warm-up responses from memory to keep network latency out of timed runs.
    let packageBytes = 0,
      packageRequests = 0
    if (
      (models ||
        category(key) ||
        key === 'iccReport' ||
        exportName(key) === 'multipleMediationAnalysis') &&
      !isNative
    )
      await ctx.route(/^https:\/\//, async (route) => {
        const url = route.request().url()
        if (!packages.has(url)) {
          if (round >= 0) return route.abort()
          const response = await route.fetch({ maxRetries: 2 })
          const headers = response.headers()
          delete headers['content-encoding']
          delete headers['content-length']
          const body = await response.body()
          packages.set(url, { status: response.status(), headers, body })
          console.log('package', response.status(), url, body.length)
          await response.dispose()
        }
        const entry = packages.get(url)
        packageBytes += entry.body.length
        packageRequests++
        await route.fulfill(entry)
      })
    const page = await ctx.newPage()
    const failures = []
    const closing = []
    if (threaded && isNative)
      page.on('worker', (worker) => closing.push(worker.waitForEvent('close')))
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('requestfailed', (r) => failures.push(r.url() + ' ' + r.failure()?.errorText))
    await page.goto(src.base)
    loads = []
    const { dataset, rows } = sample(key)
    await page.evaluate(
      async ({ method, entry, url, expand, rankTest, d }) => {
        const fn = (await import(url))[entry]
        const boot = { x: 'Speed', y: 'Memory', B: expand ? 100 : 1000, seed: 2026 }
        const power = {
          mode: 'size',
          alpha: 0.05,
          target: 0.8,
          loss: 10,
          alternative: 'two',
          effect: 0.5,
        }
        const items = ['N1', 'N2', 'N3', 'N4', 'A2', 'A3', 'A4', 'A5']
        const factors = [
          { name: 'F1', items: items.slice(0, 4) },
          { name: 'F2', items: items.slice(4) },
        ]
        const cfa = { factors, estimator: 'MLR', missing: 'listwise' }
        const sem = {
          ...cfa,
          equations: [
            { outcome: 'F1', predictors: ['E4'] },
            { outcome: 'F2', predictors: ['F1'] },
            { outcome: 'E2', predictors: ['F2', 'E4'] },
          ],
        }
        const opts = {
          cfaReport: cfa,
          cfaFiml: { ...cfa, missing: 'fiml' },
          cfaOrdinal: { ...cfa, estimator: 'WLSMV', group: 'gender', invariance: 'strict' },
          structuralReport: sem,
          semGroup: { ...sem, group: 'gender' },
          semBootstrap: {
            estimator: 'ML',
            missing: 'listwise',
            B: 100,
            seed: 2026,
            equations: [
              { outcome: 'Attention', predictors: ['Speed'] },
              { outcome: 'Memory', predictors: ['Attention', 'Speed'] },
            ],
          },

          homoReliabilityReport: { variables: items, calculateOmega: true, manualNFactors: 3 },
          efaReport: {
            variables: items,
            ordinal: true,
            extraction: 'minres',
            rotation: 'oblimin',
            factors: 2,
            compare: [1],
            iterations: 100,
            seed: 2026,
          },
          multilevelReport: {
            cluster: 'School',
            center: 'grand',
            within: ['SES'],
            between: ['MEANSES'],
            interaction: 'SES',
            moderator: 'MEANSES',
            y: 'MathAch',
          },
          longitudinalReport: {
            subject: 'Subject',
            time: 'Days',
            group: 'Day0Group',
            reference: 'Faster',
            controls: ['Day1'],
            y: 'Reaction',
            random: 'slope',
          },
          ordinal: { kind: 'ordinal', y: 'N1', x: ['E4', 'A2'] },
          multinomial: { kind: 'multinomial', y: 'Dx', x: ['Speed', 'Attention'] },
          powerIndependent: { ...power, kind: 'independent' },
          powerPaired: { ...power, kind: 'paired', mode: 'sensitivity', number: 34 },
          powerOne: { ...power, kind: 'one', mode: 'power', alternative: 'one', number: 34 },
          powerAnova: { ...power, kind: 'anova', groups: 3, effect: 0.25 },
          powerRegression: { ...power, kind: 'regression', predictors: 4, tested: 1, effect: 0.15 },
          binary: { kind: 'binary', y: 'Sex', x: ['Visual', 'Attention'], event: 'Male' },
          binaryFactor: {
            kind: 'binary',
            y: 'Sex',
            x: ['Visual', 'Attention'],
            factor: 'Dx',
            reference: 'Control',
            event: 'Female',
          },
          firstStage: { ...boot, m: 'Attention', w: 'Verbal', kind: 'continuous', stage: 'first' },
          secondStage: {
            ...boot,
            m: 'Attention',
            w: 'Sex',
            kind: 'categorical',
            stage: 'second',
            controls: ['Visual'],
          },
          parallel: { ...boot, mediators: ['Attention', 'Verbal'], model: 'parallel' },
          serialGroup: {
            ...boot,
            mediators: ['Attention', 'Verbal'],
            model: 'serial',
            group: 'Sex',
            controls: ['Visual'],
          },
          mcnemarReport: { variables: ['month0', 'month10'] },
          partialAnalysis: {
            variables: ['Attention', 'Verbal', 'Memory'],
            controls: ['Visual'],
            correction: 'holm',
          },
          welchAnalysis: { value: 'Speed', group: 'Dx' },
          shapiroReport: { variables: ['Visual', 'Speed'] },
          repeatedAnalysis: { value: ['grade8', 'grade9', 'grade10'] },
          iccReport: { variables: ['manual', 'automated'] },
          mann: { value: 'Speed', group: 'Sex' },
          wilcoxon: { variables: ['grade8', 'grade10'] },
          kruskal: { value: 'Speed', group: 'Dx' },
          friedman: { variables: ['grade8', 'grade9', 'grade10'] },
          twoWay: { value: 'Speed', factorA: 'Dx', factorB: 'Sex', correction: 'holm' },
          mixed: { group: 'Sex', variables: ['Visual', 'ProbSolv', 'Speed'], correction: 'holm' },
          ancovaReport: { value: 'Speed', group: 'Sex', controls: ['Visual'], correction: 'holm' },
          manovaReport: { group: 'Sex', variables: ['Speed', 'Memory'] },
          mancova: {
            group: 'Dx',
            variables: ['Speed', 'Memory', 'Verbal'],
            controls: ['Visual', 'ProbSolv'],
          },
          powerReport: {
            kind: 'correlation',
            mode: 'size',
            alpha: 0.05,
            target: 0.8,
            effect: 0.3,
            alternative: 'two',
          },
        }
        if (expand && method === 'partialAnalysis') {
          const fields = Object.keys(d[0]).filter((name) => /^[ACEN][1-5]$/.test(name))
          opts.partialAnalysis = {
            variables: fields.slice(0, 16),
            controls: fields.slice(16),
            correction: 'holm',
          }
        }
        const signal = new AbortController().signal
        window.work = rankTest
          ? () => fn(d, opts[method], method, signal)
          : () => fn(method.startsWith('power') ? [] : d, opts[method], signal)
      },
      {
        d: rows,
        method: key,
        entry: exportName(key),
        url: src.entries[key],
        expand: large,
        rankTest: rank,
      },
    )
    const modules = summarize(loads)
    loads = []
    const result = await page.evaluate(
      async ({ warm, repeat }) => {
        const start = performance.now()
        const first = await Promise.resolve(window.work()).catch((error) => {
          if (error.cause instanceof Error) throw Error(error.message + ' ' + error.cause.message)
          throw error
        })
        const cold = performance.now() - start
        const output = typeof first === 'string' ? first : first.report
        const timings = []
        if (warm) {
          for (let j = repeat ? -3 : 0; j < (repeat ? 9 : 1); j++) {
            let last
            const init = performance.now()
            for (let i = 0; i < warm; i++) last = await window.work()
            const cost = (performance.now() - init) / warm
            if ((typeof last === 'string' ? last : last.report) !== output)
              throw Error('报告不一致')
            if (j >= 0) timings.push(cost)
          }
        }
        return { cold, output, timings, chart: JSON.stringify(first.chart) }
      },
      {
        warm:
          round < 0
            ? 0
            : target === '3.19' && key.startsWith('power')
              ? 25
              : threaded || key === 'iccReport'
                ? 1
                : large
                  ? 2
                  : 5,
        repeat: !threaded,
      },
    )
    if (threaded && isNative) {
      if (closing.length !== (round < 0 ? 1 : 2)) throw Error('Worker 数量异常')
      await Promise.all(closing)
    }
    const worker = page.workers().length
    const calls = summarize(loads)
    const r = summarize(loads.filter((f) => f.url.startsWith('/_webr/')))
    // Compare the same header text across versions with different Markdown escaping for |ρ|.
    const text = nativeBaseline
      ? result.output
      : result.output
          .replace('\\|ρ\\|', '|ρ|')
          .replace('webR · psych，', '')
          .replace('使用 webR 的 stats 包。', '')
          .replace(
            'webR · lavaan 估计连续变量路径模型。',
            '用逐式最小二乘回归估计连续变量路径模型。',
          )
          .replace('以等价的最小二乘回归重新拟合全部方程。', '重新拟合全部方程。')
    if (
      target === '3.21' &&
      (/拟合失败|需检查|无法可靠|已省略/.test(text) ||
        (key === 'semBootstrap' && !text.includes('有效 100 / 100 次')))
    )
      throw Error('模型未通过有效性检查 ' + key)
    if (rank && !text.includes(mode === 'exact' ? '精确 |' : '正态近似 |'))
      throw Error('秩检验分布与预期不符 ' + key)
    const hash = createHash('sha256').update(text).digest('hex').slice(0, 16)
    if (failures.length || !result.output || result.output.includes('NaN'))
      throw Error(JSON.stringify(failures))
    const lazy =
      category(key) && loads.length === 1 && loads[0].url.startsWith('/build/categorical-')
    if (isNative && (worker || r.requests || calls.requests !== (threaded || lazy ? 1 : 0)))
      throw Error('原生计算出现异常请求或遗留 Worker ' + JSON.stringify({ worker, loads }))
    if (!isNative && (!r.requests || !worker)) throw Error('未加载 webR')
    if (exportName(key) === 'factorialReport' && !result.chart) throw Error('缺少交互图')
    return {
      key,
      version,
      round,
      dataset,
      n: rows.length,
      cold: result.cold,
      warm: round < 0 ? 0 : median(result.timings),
      worker,
      packageBytes,
      packageRequests,
      calls,
      modules,
      r,
      hash,
      chart: result.chart,
      report: category(key) || models ? text : undefined,
    }
  } finally {
    await ctx.close()
  }
}
try {
  const endpoints = []
  for (const source of sources) endpoints.push(await serve(source))
  browser = await chromium.launch()
  console.log('Chromium', browser.version(), process.version, process.arch, mode, target)
  for (let round = -1; round < rounds; round++) {
    for (const key of methods)
      for (const version of round % 2 ? [1, 0] : [0, 1]) {
        // Subject dummies in the webR baseline would allocate a 24,000 × 12,000 design matrix.
        if (large && !nativeBaseline && version === 0 && key === 'iccReport') continue
        const row = await measure(endpoints[version], key, version, round)
        if (models)
          console.log('run', round, key, version, row.cold.toFixed(1), row.warm.toFixed(1))
        if (round >= 0) records.push(row)
      }
  }
  if (models && process.env.BENCH_TABLES)
    for (const row of records.filter((item) => item.round === 0))
      console.log(
        'tables',
        row.key,
        row.version,
        JSON.stringify(row.report.split('\n').filter((line) => line.startsWith('|'))),
      )
  for (const key of methods) {
    const pair = records.filter((row) => row.key === key)
    if (nativeBaseline) {
      if (new Set(pair.map((row) => row.hash)).size !== 1) throw Error('两版报告不一致 ' + key)
    } else if (models) {
      const tables = [0, 1].map((v) => modelRows(pair.find((row) => row.version === v)))
      if (!tables[0].length || tables[0].length !== tables[1].length)
        throw Error('报告表格数量异常 ' + key)
      for (let i = 0; i < tables[0].length; i++) {
        const a = tables[0][i],
          b = tables[1][i]
        if (a !== b) {
          const x = [],
            y = []
          if (
            categoryLayout(a, x) !== categoryLayout(b, y) ||
            !x.length ||
            x.length !== y.length ||
            x.some((value, j) => {
              // Scaling χ² by n amplifies MINRES stopping error.
              const chi = key === 'efaReport' && (i === 2 || i === 3) && j === 0
              return (
                Math.abs(value.number - y[j].number) >
                0.0010000001 + (chi ? 2e-6 * Math.abs(value.number) : 0)
              )
            })
          )
            throw Error('表格差异超出显示精度 ' + [key, i, a, b].join(' '))
          console.log('table diff', key, i, a, b)
        }
      }
    } else if (category(key)) {
      checkCategory(
        key,
        pair.find((row) => row.version === 0).report,
        pair.find((row) => row.version === 1).report,
      )
    } else if (new Set(pair.map((row) => row.hash)).size !== 1) throw Error('两版报告不一致 ' + key)
    if (target === '3.16' && new Set(pair.map((row) => row.chart)).size !== 1)
      throw Error('两版交互图不一致 ' + key)
    for (const version of [0, 1]) {
      const rows = pair.filter((row) => row.version === version)
      if (!rows.length) continue
      const { dataset, n, modules, calls, worker, hash, packageBytes, packageRequests } = rows[0]
      if (
        rows.some(
          (row) =>
            row.hash !== hash ||
            row.worker !== worker ||
            row.packageBytes !== packageBytes ||
            row.packageRequests !== packageRequests ||
            row.calls.gzip !== calls.gzip ||
            row.modules.gzip !== modules.gzip,
        )
      )
        throw Error('报告、请求量或 Worker 数不稳定 ' + key)
      const cold = rows.map((row) => row.cold),
        warm = rows.map((row) => row.warm)
      console.log(
        JSON.stringify({
          key,
          version,
          dataset,
          n,
          coldMs: median(cold),
          warmMs: median(warm),
          modules,
          calls,
          packageBytes,
          packageRequests,
          worker,
          hash,
          cold,
          warm,
        }),
      )
    }
  }
} finally {
  try {
    await browser?.close()
  } finally {
    for (const server of servers) {
      server.closeAllConnections()
      server.close()
    }
  }
}
