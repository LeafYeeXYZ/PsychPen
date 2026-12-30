import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { resolve, extname, join, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const [baseline, mode = 'small', target = '3.13'] = process.argv.slice(2)
// Two post-migration builds should return the same report without any runtime downloads.
const nativeBaseline = process.env.NATIVE_BASELINE === '1'
const byVersion = {
  3.13: ['mcnemarReport', 'partialAnalysis', 'welchAnalysis'],
  3.14: ['shapiroReport', 'repeatedAnalysis', 'iccReport'],
  3.15: ['mann', 'wilcoxon', 'kruskal', 'friedman'],
  3.16: ['twoWay', 'mixed', 'ancovaReport', 'manovaReport', 'mancova'],
  3.17: ['model7', 'model14', 'parallel', 'serialGroup'],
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
  if (mediation)
    return key.startsWith('model') ? 'conditionalAnalysis' : 'multipleMediationAnalysis'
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
          const prefix = '| ' + (i === 0 ? '组别' : i === 1 ? ':---:' : '全样本') + ' | '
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
    const old = large ? ' | 6 | <i><.001***</i> |' : ' | 6 | <i>.353</i> |'
    const current = large ? ' | 4 | <i><.001***</i> |' : ' | 4 | <i>.155</i> |'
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
    const useMixed = ['multilevelReport', 'longitudinalReport'].includes(key)
    await page.evaluate(
      async ({ method, entry, url, expand, rankTest, exact, linear, raw, cluster }) => {
        const [names, ...data] = raw
          .trim()
          .split(/\r?\n/)
          .map((s) => s.split(','))
        const rows = data.map((lines) =>
          Object.fromEntries(
            lines.map((x, i) => [names[i], Number.isNaN(Number(x)) ? x : Number(x)]),
          ),
        )
        if (rows.length !== (cluster ? 169 : 240)) throw Error('练习数据的行数已改变')
        const fn = (await import(url))[entry]
        const boot = { x: '支持', y: '投入', B: expand ? 100 : 1000, seed: 2026 }
        const power = {
          mode: 'size',
          alpha: 0.05,
          target: 0.8,
          loss: 10,
          alternative: 'two',
          effect: 0.5,
        }
        const items = names.slice(16)
        const factors = [
          { name: 'F1', items: items.slice(0, 4) },
          { name: 'F2', items: items.slice(4) },
        ]
        const cfa = { factors, estimator: 'MLR', missing: 'listwise' }
        const sem = {
          ...cfa,
          equations: [
            { outcome: 'F1', predictors: ['支持'] },
            { outcome: 'F2', predictors: ['F1'] },
            { outcome: '投入', predictors: ['F2', '支持'] },
          ],
        }
        const opts = {
          cfaReport: cfa,
          cfaFiml: { ...cfa, missing: 'fiml' },
          cfaOrdinal: { ...cfa, estimator: 'WLSMV', group: '组别', invariance: 'strict' },
          structuralReport: sem,
          semGroup: { ...sem, group: '组别' },
          semBootstrap: {
            estimator: 'ML',
            missing: 'listwise',
            B: 100,
            seed: 2026,
            equations: [
              { outcome: '动机', predictors: ['支持'] },
              { outcome: '投入', predictors: ['动机', '支持'] },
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
            cluster: '被试',
            within: ['投入'],
            between: ['基础'],
            interaction: '投入',
            moderator: '基础',
            y: '表现',
          },
          longitudinalReport: {
            subject: '被试',
            time: '时间',
            group: '组别',
            reference: '对照组',
            controls: ['投入'],
            y: '表现',
            random: 'slope',
          },
          ordinal: { kind: 'ordinal', y: '效能1', x: ['前测', '动机'] },
          multinomial: { kind: 'multinomial', y: '年级', x: ['前测', '动机'] },
          powerIndependent: { ...power, kind: 'independent' },
          powerPaired: { ...power, kind: 'paired', mode: 'sensitivity', number: 34 },
          powerOne: { ...power, kind: 'one', mode: 'power', alternative: 'one', number: 34 },
          powerAnova: { ...power, kind: 'anova', groups: 3, effect: 0.25 },
          powerRegression: { ...power, kind: 'regression', predictors: 4, tested: 1, effect: 0.15 },
          binary: { kind: 'binary', y: '再次达标', x: ['前测', '动机'], event: '1' },
          binaryFactor: {
            kind: 'binary',
            y: '再次达标',
            x: ['前测', '动机'],
            factor: '年级',
            reference: '高二',
            event: '0',
          },
          model7: { ...boot, m: '动机', w: '效能', kind: 'continuous', stage: 'first' },
          model14: {
            ...boot,
            m: '动机',
            w: '组别',
            kind: 'categorical',
            stage: 'second',
            controls: ['前测'],
          },
          parallel: { ...boot, mediators: ['动机', '效能'], model: 'parallel' },
          serialGroup: {
            ...boot,
            mediators: ['动机', '效能'],
            model: 'serial',
            group: '组别',
            controls: ['前测'],
          },
          mcnemarReport: { variables: ['首次达标', '再次达标'] },
          partialAnalysis: {
            variables: ['动机', '效能', '投入'],
            controls: ['前测'],
            correction: 'holm',
          },
          welchAnalysis: { value: '后测', group: '年级' },
          shapiroReport: { variables: ['前测', '后测'] },
          repeatedAnalysis: { value: ['前测', '中测', '后测'] },
          iccReport: { variables: ['评分甲', '评分乙'] },
          mann: { value: '后测', group: '组别' },
          wilcoxon: { variables: ['前测', '后测'] },
          kruskal: { value: '后测', group: '年级' },
          friedman: { variables: ['前测', '中测', '后测'] },
          twoWay: { value: '后测', factorA: '年级', factorB: '组别', correction: 'holm' },
          mixed: { group: '组别', variables: ['前测', '中测', '后测'], correction: 'holm' },
          ancovaReport: { value: '后测', group: '组别', controls: ['前测'], correction: 'holm' },
          manovaReport: { group: '组别', variables: ['后测', '投入'] },
          mancova: {
            group: '年级',
            variables: ['后测', '投入', '效能'],
            controls: ['前测', '中测'],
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
        let d = rows
        if (exact) {
          d = rows.slice(0, 24)
          for (const row of d)
            for (const name of opts.friedman.variables) row[name] = Math.round(row[name] / 5)
        } else if (expand && cluster) {
          d = Array.from({ length: rows.length * 30 }, (_, i) => ({
            ...rows[i % rows.length],
            被试: rows[i % rows.length].被试 + 36 * Math.floor(i / rows.length),
          }))
        } else if (expand && (rankTest || linear)) {
          d = Array.from({ length: 12000 }, (_, i) => ({ ...rows[i % rows.length] }))
        } else if (expand) {
          let seed = 313
          const random = () => {
            seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
            return seed / 4294967296
          }
          const fields = Array.from({ length: 20 }, (_, i) => 'v' + i)
          d = Array.from({ length: method === 'shapiroReport' ? 5000 : 12000 }, (_, i) => ({
            ...rows[i % rows.length],
            ...Object.fromEntries(fields.map((n) => [n, random()])),
          }))
          opts.partialAnalysis = {
            variables: fields.slice(0, 16),
            controls: fields.slice(16),
            correction: 'holm',
          }
        }
        if (method === 'cfaFiml')
          d.forEach((row, i) => {
            if (i % 11 === 0) row[items[3]] = undefined
            if (i % 7 === 1) row[items[5]] = undefined
          })
        const signal = new AbortController().signal
        window.work = rankTest
          ? () => fn(d, opts[method], method, signal)
          : () => fn(method.startsWith('power') ? [] : d, opts[method], signal)
      },
      {
        cluster: useMixed,
        raw: useMixed
          ? readFileSync('tests/fixtures/mixed.csv', 'utf8')
          : readFileSync('tests/fixtures/practice.csv', 'utf8'),
        method: key,
        entry: exportName(key),
        url: src.entries[key],
        expand: large,
        rankTest: rank,
        linear: target === '3.16' || threaded || target === '3.18' || target === '3.19',
        exact: mode === 'exact',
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
      const { modules, calls, worker, hash, packageBytes, packageRequests } = rows[0]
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
