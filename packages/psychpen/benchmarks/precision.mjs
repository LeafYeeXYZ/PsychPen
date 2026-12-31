// One key per statistical quantity. Keep estimators, scales and interval endpoints distinct.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { labels } from './methods.mjs'
import { difference } from './results.mjs'

const names = {
  iqr: ['四分位距', 'IQR'],
  mad: ['绝对离差中位数', 'MAD'],
  cv: ['变异系数', 'CV'],
  percentile90: ['第 90 百分位数', '90th percentile'],
  rank40: ['40 分的百分等级', 'Percentile rank of 40'],
  rateDiff: ['比例差', 'Proportion difference'],
  estimate: ['均值或均值差', 'Mean or mean difference'],
  variance: ['样本方差', 'Sample variance'],
  ratio: ['方差比', 'Variance ratio'],
  phi: ['φ 系数', 'Phi coefficient'],
  fisherP: ['Fisher 双侧 p 值', 'Fisher’s two-sided p'],
  tau: ['τ-b', 'τ-b'],
  ss: ['效应平方和', 'Effect SS'],
  ms: ['效应均方', 'Effect MS'],
  errorSS: ['误差平方和', 'Error SS'],
  mse: ['误差均方', 'Error MS'],
  eta: ['偏 η²', 'Partial η²'],
  path: ['路径系数', 'Path coefficient'],
  contrast: ['组间差值', 'Group difference'],
  stdEffect: ['标准化系数与效应', 'Standardized coefficients and effects'],
  mean: ['均值', 'Mean'],
  sd: ['标准差', 'SD'],
  median: ['中位数', 'Median'],
  unique: ['不同取值数', 'Distinct values'],
  mode: ['众数', 'Mode'],
  min: ['最小值', 'Minimum'],
  max: ['最大值', 'Maximum'],
  whiskerLo: ['下须', 'Lower whisker'],
  whiskerHi: ['上须', 'Upper whisker'],
  outliers: ['离群值数', 'Outlier count'],
  theory: ['理论分位数', 'Theoretical quantile'],
  sample: ['样本分位数', 'Sample quantile'],
  size: ['簇大小', 'Cluster size'],
  center: ['簇中心', 'Cluster center'],
  chiSquare: ['χ²', 'χ²'],
  scaled: ['校正 χ²', 'Scaled χ²'],
  positive: ['正号数', 'Positive signs'],
  negative: ['负号数', 'Negative signs'],
  zero: ['相等数', 'Ties'],
  proportion: ['比例', 'Proportion'],
  exact: ['精确 p', 'Exact p'],
  lower: ['区间下限', 'Lower limit'],
  upper: ['区间上限', 'Upper limit'],
  power: ['检验力', 'Power'],
  n: ['样本量', 'Sample size'],
  skewness: ['偏度', 'Skewness'],
  excess: ['超额峰度', 'Excess kurtosis'],
  skewZ: ['偏度 z', 'Skewness z'],
  skewP: ['偏度 p', 'Skewness p'],
  kurtZ: ['峰度 z', 'Kurtosis z'],
  kurtP: ['峰度 p', 'Kurtosis p'],
  diff: ['均值差', 'Mean difference'],
  halfWidth: ['区间半宽', 'Interval half-width'],
  holm: ['Holm 校正 p', 'Holm p'],
  BH: ['BH 校正 p', 'BH p'],
  rho: ['ρ', 'ρ'],
  difference: ['相关系数差', 'Difference in r'],
  intercept: ['截距', 'Intercept'],
  interceptSE: ['截距标准误', 'Intercept SE'],
  slope: ['斜率', 'Slope'],
  slopeSE: ['斜率标准误', 'Slope SE'],
  R2: ['R²', 'R²'],
  adjustedR2: ['调整 R²', 'Adjusted R²'],
  linear: ['一次项系数', 'Linear coefficient'],
  quadratic: ['二次项系数', 'Quadratic coefficient'],
  R2change: ['ΔR²', 'ΔR²'],
  Fchange: ['ΔF', 'ΔF'],
  selected: ['入选变量编号', 'Selected predictor index'],
  cut: ['阈值', 'Threshold'],
  LR: ['似然比 χ²', 'Likelihood ratio χ²'],
  auc: ['AUC', 'AUC'],
  se: ['标准误', 'SE'],
  nullICC: ['零模型 ICC', 'Null model ICC'],
  logLik: ['对数似然', 'Log likelihood'],
  residualVar: ['残差方差', 'Residual variance'],
  interceptVar: ['随机截距方差', 'Random intercept variance'],
  slopeVar: ['随机斜率方差', 'Random slope variance'],
  covariance: ['截距与斜率协方差', 'Intercept–slope covariance'],
  direct: ['直接效应', 'Direct effect'],
  indirect: ['间接效应', 'Indirect effect'],
  total: ['总效应', 'Total effect'],
  index: ['调节中介指数', 'Index of moderated mediation'],
  alpha: ['α', 'α'],
  kappa: ['κ', 'κ'],
  citc: ['校正题总相关', 'Corrected item–total r'],
  deleted: ['删除题目后的 α', 'α if deleted'],
  discrimination: ['区分度', 'Discrimination'],
  spearmanBrown: ['Spearman–Brown 系数', 'Spearman–Brown'],
  omega: ['ω', 'ω'],
  loading: ['载荷', 'Loading'],
  eigenvalue: ['特征值', 'Eigenvalue'],
  suggested: ['建议因子数', 'Suggested factors'],
  standardized: ['标准化载荷', 'Standardized loading'],
  raw: ['非标准化载荷', 'Unstandardized loading'],
  loadingSE: ['载荷标准误', 'Loading SE'],
  entropy: ['熵', 'Entropy'],
  directSE: ['直接效应标准误', 'Direct effect SE'],
  aSE: ['路径 a 标准误', 'Path a SE'],
  bSE: ['路径 b 标准误', 'Path b SE'],
}

function quantity(method, f) {
  if (method === 'Factorial' || method === 'FactorialRM') return f.split('.').at(-1)
  if (method.startsWith('SEM') && f.includes('.')) {
    const field = f.split('.').at(-1)
    if (field === 'standardized') return 'stdEffect'
    if (field === 'estimate')
      return f.startsWith('difference.') ? 'contrast' : f.replace(/^[01]\./, '').split('.')[0]
    return field
  }
  if (method === 'Box' && ['lo', 'hi'].includes(f)) return f === 'lo' ? 'whiskerLo' : 'whiskerHi'
  if (method === 'QQ') return f.startsWith('z') ? 'theory' : 'sample'
  if (method === 'KMeans') return f.startsWith('n') ? 'size' : 'center'
  if (['TwoWay', 'Jury', 'MixedANOVA'].includes(method)) return f.endsWith('F') ? 'F' : 'p'
  if (['CFA', 'CFAml', 'FIML', 'WLSMV'].includes(method)) {
    if (f === 'chiSquare' && method !== 'CFAml') return 'scaled'
    if (f.startsWith('std.')) return 'standardized'
    if (/^[xNEA]\d/.test(f)) return f.endsWith('SE') ? 'loadingSE' : 'raw'
  }
  if (method === 'Weighted') return f
  if (method === 'Ordinal' && /^N\d/.test(f)) return 'slope'
  if (method === 'CompareR' && /^r\d/.test(f)) return 'r'
  if (
    [
      'Tukey',
      'GamesHowell',
      'Adjustment',
      'Items',
      'Reverse',
      'Ordinal',
      'EFA',
      'Multinomial',
    ].includes(method)
  )
    f = f.replace(/\d+$/, '')
  if (/^(?:first|second|third)$/.test(f)) return 'selected'
  if (/^(?:education|verbal|math|age|speed|days|SES|b\d+|(?:high|mean|low)B)$/.test(f))
    return 'slope'
  if (/^(?:(?:education|verbal|math|age|speed|days|high|mean|low)SE|SESse|se\d+)$/.test(f))
    return 'slopeSE'
  if (f === 'lo' || f === 'hi') return f === 'lo' ? 'lower' : 'upper'
  return f
}
function statistic(method, key, lang) {
  if (method === 'Weighted') {
    const linear = key.startsWith('linear')
    const suffix = key.replace(/^(linear|quadratic)/, '')
    const term = linear ? ['线性加权 κ', 'Linear κ'] : ['二次加权 κ', 'Quadratic κ']
    const extra = { SE: 'se', Lo: 'lower', Hi: 'upper' }[suffix]
    return term[lang] + (extra ? ' ' + names[extra][lang] : '')
  }
  if (names[key]) return names[key][lang]
  assert(
    /^(?:Q[13]|df[12]?|[ptwVFqUHWDzrab]|Pillai|ICC[123]k?|KMO|CFI|TLI|RMSEA|SRMR|AIC|BIC)$/.test(
      key,
    ),
    key,
  )
  return key
}

const notes = {
  WLSMVBig5: 'g',
  LPABig5: 'h',
  HLM: 'f',
  LMM: 'f',
  Ordinal: 'b',
  Multinomial: 'c',
  EFA: 'd',
  Omega: 'e',
  Logistic: 'a',
}

// Convert the input double exactly to an integer times a power of ten.
// Subtracting two Numbers here would erase errors smaller than half an ulp.
function decimalParts(x) {
  if (x === 0) return [0n, 0]
  const data = new DataView(new ArrayBuffer(8))
  data.setFloat64(0, Math.abs(x))
  const bits = data.getBigUint64(0)
  const exponent = Number(bits >> 52n)
  const unit = 1n << 52n
  const mantissa = ((bits % unit) + (exponent ? unit : 0n)) * (x < 0 ? -1n : 1n)
  const power = Math.max(1, exponent) - 1075
  return power < 0 ? [mantissa * 5n ** BigInt(-power), power] : [mantissa << BigInt(power), 0]
}

export function error(x, ref) {
  // Tiny tail probabilities can have five-digit exponents.
  if (x === 0) return Math.abs(Number(ref))
  const [a, i] = decimalParts(x)
  const [m, e = '0'] = ref.split('e')
  const b = BigInt(m.replace('.', ''))
  const j = Number(e) - (m.split('.')[1]?.length ?? 0)
  const exp = Math.min(i, j)
  const d = a * 10n ** BigInt(i - exp) - b * 10n ** BigInt(j - exp)
  return Number((d < 0n ? -d : d).toString() + 'e' + exp)
}

// Use the per-result accuracy limits in development.md. The tolerances in methods.mjs
// detect drift in each implementation’s default output.
export function scaleFor(field, ref, sampleSize) {
  const n = /^(logLik|ll|aic|bic|sabic)$/i.test(field.split('.').at(-1)) ? sampleSize : 1
  return Math.max(n, Math.abs(Number(ref)))
}
export function boundFor(method, field, ref, sampleSize) {
  const name = field.split('.').at(-1)
  const fractional =
    field.startsWith('correction') ||
    (method === 'Welch' && field === 'df') ||
    (method === 'WelchANOVA' && field === 'df2') ||
    method === 'GamesHowell'
  if (
    /^(unique|outliers|first|second|third|suggested|n[123]?|count\d*|row\d+|column\d+|tied|zero|groups|extreme|tailSize|tp|fp|tn|fn|positive|negative|parameters|bestK)$/.test(
      name,
    ) ||
    (/^df([12ABERT]|Error|Subj)?$/.test(name) && !fractional)
  ) {
    assert(Number.isSafeInteger(Number(ref)), method + '.' + field)
    return 0
  }
  return 1e-12 * scaleFor(field, ref, sampleSize)
}

// A BIG5 statistic enters the aggregate once. Verify both implementations
// against the reference before counting the CPU value in the common table.
export function big5Precision(rows) {
  const [header, ...lines] = readFileSync(
    new URL('./results/big5-precision.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
  assert.equal(
    header,
    'method,field,section,psychpen,gpu,R,adjustedR,rSource,referenceType,reference,relativeDrift,absError,gpuAbsError',
  )
  const primary = [],
    expanded = []
  const keys = new Set()
  for (const line of lines) {
    const cells = line.split(',')
    const [m, f, section, x, gpu, r, adjusted, source, kind, ref, drift, gap, gpuGap] = cells
    const key = m + '.' + f
    const row = rows.get(m)
    assert(cells.length === 13 && row?.sample === 'BIG5' && f && !keys.has(key), key)
    keys.add(key)
    assert(
      [x, gpu, r, adjusted, ref, drift, gap, gpuGap].every((v) => v && Number.isFinite(+v)),
      key,
    )
    assert(+drift >= 0 && +drift <= 1e-30, key)
    const bound = boundFor(m, f, ref, row.n)
    for (const [value, delta] of [
      [x, gap],
      [gpu, gpuGap],
    ]) {
      const e = error(+value, ref)
      assert(e <= bound && Math.abs(e - Number(delta)) <= e * 1e-14, key)
      if (+ref === 0 && Number(ref.split('e')[0]) !== 0) {
        assert.equal(+value, 0, key)
        assert.equal(delta.split('e')[1], ref.split('e')[1], key)
        assert.equal(+delta.split('e')[0], +ref.split('e')[0], key)
      }
    }
    if (section === 'primary') {
      const dr = Math.abs(+x - Number(r))
      row.maxR = Math.max(row.maxR, dr)
      row.values.set(f, { psychpen: +x, r: +r, dr })
      primary.push([m, f, x, kind, ref, gap, adjusted])
    } else {
      assert.equal(section, 'expanded')
      expanded.push([m, f, x, r, source, adjusted, ref, gap])
    }
  }
  assert.equal(rows.get('WLSMVBig5').values.size, 91)
  assert.equal(rows.get('LPABig5').values.size, 4)
  assert.equal(expanded.length, 95)
  return { primary, expanded }
}

export function precisionResults(rows, primary) {
  const exceptions = []
  const adjustedR = { count: 0, before: 0, after: 0 }
  let largeDifferences = 0,
    closer = 0,
    rPassed = 0,
    direct = 0
  const [header, ...lines] = readFileSync(
    new URL('./results/package-precision.csv', import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/)
  assert.equal(header, 'method,field,psychpen,referenceType,reference,absError,adjustedR')
  const detail = new Map()
  for (const cells of [...lines.map((line) => line.split(',')), ...primary]) {
    const [m, f, x, kind, ref, gap, adjusted] = cells
    const k = m + '.' + f
    const original = rows.get(m)?.values.get(f)
    assert(cells.length === 7 && original && !detail.has(k), k)
    assert(x && Number(x) === original.psychpen && ref && gap, k)
    assert(['direct', 'numeric'].includes(kind), k)
    const e = error(original.psychpen, ref)
    assert(Number.isFinite(e) && Math.abs(e - Number(gap)) <= e * 1e-14, k)
    if (kind === 'direct') direct++
    const bound = boundFor(m, f, ref, rows.get(m).n)
    if (e > bound) exceptions.push(k)
    const rError = error(original.r, ref)
    const rPass = rError <= bound
    if (rPass) rPassed++
    if (original.dr > 1e-6) {
      largeDifferences++
      if (e < rError) closer++
    }
    // Some large samples have true p values below binary64 range.
    let tiny
    if (Number(ref) === 0 && Number.parseFloat(ref.split('e')[0]) !== 0) {
      const [mantissa, power] = gap.split('e').map(Number)
      tiny = { mantissa, power }
      assert.equal(original.psychpen, 0, k)
      assert.equal(gap.split('e')[1], ref.split('e')[1], k)
      assert.equal(Number(gap.split('e')[0]), Number(ref.split('e')[0]), k)
    }
    const tuned = notes[m] && (m !== 'EFA' || f.startsWith('loading'))
    assert.equal(Boolean(adjusted), Boolean(tuned), k)
    const dr = adjusted ? Math.abs(original.psychpen - Number(adjusted)) : null
    assert(dr === null || Number.isFinite(dr), k)
    const adjustedError = adjusted ? error(Number(adjusted), ref) : rError
    if (adjusted) {
      adjustedR.count++
      if (rPass) adjustedR.before++
      if (adjustedError <= bound) adjustedR.after++
    }
    detail.set(k, {
      kind,
      tiny,
      e,
      dr,
      errors: [e, rError, adjustedError],
      bound,
      scale: scaleFor(f, ref, rows.get(m).n),
    })
  }
  return {
    detail,
    groups: aggregate(rows, detail),
    largeDifferences,
    closer,
    rPassed,
    adjustedR,
    exceptions,
    direct,
    numeric: detail.size - direct,
  }
}

function aggregate(rows, detail) {
  const groups = new Map()
  for (const id of [...labels.keys(), 'WLSMVBig5', 'LPABig5']) {
    const base = id.replace(/Big5$/, '')
    const label = labels.get(base).map((v) => (base === id ? v : v + ' · BIG5'))
    for (const [field, v] of rows.get(id).values) {
      const d = detail.get(id + '.' + field)
      assert(d, id + '.' + field)
      const stat = quantity(base, field)
      const key = label[1] + '.' + stat
      if (!groups.has(key))
        groups.set(key, { label, id, stat, kind: d.kind, gap: 0, defaultR: 0, adjustedR: d.dr })
      const g = groups.get(key)
      assert(g.kind === d.kind && (g.adjustedR === null) === (d.dr === null), key)
      g.gap = Math.max(g.gap, d.e)
      // Preserve the leading digits of probabilities outside the binary64 range.
      if (
        d.tiny &&
        (!g.tiny ||
          d.tiny.power > g.tiny.power ||
          (d.tiny.power === g.tiny.power && d.tiny.mantissa > g.tiny.mantissa))
      )
        g.tiny = d.tiny
      g.defaultR = Math.max(g.defaultR, v.dr)
      if (d.dr !== null) g.adjustedR = Math.max(g.adjustedR, d.dr)
    }
  }
  return [...groups.values()]
}

function render(cells) {
  return '| ' + cells.join(' | ') + ' |'
}

export function precisionTable(groups, lang) {
  const header = lang
    ? [
        'Method',
        'Statistic',
        'vs. direct calculation',
        'vs. high-precision solution',
        'vs. R (default)',
        'vs. R (adjusted)',
      ]
    : [
        '统计方法',
        '统计量',
        '与直接计算值之差',
        '与高精度数值解之差',
        '与 R（默认）之差',
        '与 R（调整后）之差',
      ]
  const lines = [render(header), render(['---', '---', '---:', '---:', '---:', '---:'])]
  for (const { label, id, stat, kind, gap, tiny, defaultR, adjustedR } of groups) {
    lines.push(
      render([
        label[lang],
        statistic(id, stat, lang),
        kind === 'direct' ? difference(gap, tiny) : '–',
        kind === 'numeric' ? difference(gap, tiny) : '–',
        difference(defaultR),
        adjustedR === null ? '–' : difference(adjustedR) + '<sup>' + notes[id] + '</sup>',
      ]),
    )
  }
  return lines.join('\n')
}
