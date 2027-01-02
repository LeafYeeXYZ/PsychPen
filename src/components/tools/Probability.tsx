import {
  distributionDensity,
  distributionProbability,
  type ProbabilityDistribution,
  type ProbabilityQuery,
} from 'psychpen/distributions'
import { useId, type PointerEvent } from 'react'

import { useText } from '../../hooks/useLanguage'
import { useUtility } from '../../hooks/useUtility'
import { eventText, format } from '../../lib/calculates/probability'
import { NumberInput, RadioGroup } from '../controls/Inputs'
import { Select } from '../controls/Select'

type Kind = ProbabilityDistribution['kind']
type Region = ProbabilityQuery['region']
type Result = ReturnType<typeof distributionProbability>
const defaults: Record<Kind, ProbabilityDistribution> = {
  normal: { kind: 'normal', mean: 0, sd: 1 },
  t: { kind: 't', df: 30 },
  chi: { kind: 'chi', df: 5 },
  f: { kind: 'f', df1: 5, df2: 30 },
  binomial: { kind: 'binomial', trials: 10, prob: 0.5 },
  poisson: { kind: 'poisson', lambda: 4 },
}
const initial = {
  distribution: defaults.normal,
  query: { region: 'left', value: 1 } satisfies ProbabilityQuery,
}

function isDiscrete(d: ProbabilityDistribution) {
  return d.kind === 'poisson' || d.kind === 'binomial'
}

function direct(region: Region, lower: number, upper: number): ProbabilityQuery {
  if (region === 'left' || region === 'right')
    return { region, value: region === 'left' ? upper : lower }
  return { region, lower, upper }
}

function calculate(d: ProbabilityDistribution, query: ProbabilityQuery) {
  try {
    return distributionProbability(d, query)
  } catch (error) {
    if (error instanceof RangeError) return error.message
    throw error
  }
}

function range(d: ProbabilityDistribution) {
  // Leave room for the center even when the upper tail is very long.
  if (d.kind === 'normal') return [d.mean - 4 * d.sd, d.mean + 4 * d.sd]
  const p = d.kind === 'f' && d.df2 <= 3 ? 0.1 : d.kind === 't' && d.df < 3 ? 0.04 : 0.001
  const { lower, upper } = distributionProbability(d, { region: 'outside', probability: 2 * p })
  if (d.kind === 't') return [-Math.ceil(upper), Math.ceil(upper)]
  if (d.kind === 'poisson' || d.kind === 'binomial') {
    const min = Math.max(0, lower - 2)
    const max = d.kind === 'binomial' ? Math.min(d.trials, upper + 2) : upper + 2
    return [min - 0.5, max + 0.5]
  }
  const span = upper - lower
  return [lower < span / 2 ? 0 : lower, upper]
}

function Plot({
  distribution: d,
  result,
  region,
  inverse,
  update,
}: {
  distribution: ProbabilityDistribution
  result: Result
  region: Region
  inverse: boolean
  update: (q: ProbabilityQuery) => void
}) {
  const tr = useText()
  const id = useId()
  const { lower, upper } = result
  const discrete = isDiscrete(d)
  const [min, max] = range(d)
  const span = max - min
  const start = discrete ? Math.ceil(min) : min
  const end = discrete ? Math.floor(max) : max
  const width = 800,
    height = 300
  const n = discrete ? end - start : 480
  const samples = Array.from({ length: n + 1 }, (_, i) => {
    const x = discrete ? start + i : min + span * (i / n)
    return Number.isFinite(x) ? distributionDensity(d, x) : NaN
  })
  const peak = Math.max(...samples.filter(Number.isFinite))
  if (!Number.isFinite(span) || !(span > 0) || !(peak > 0))
    return (
      <p role="alert">
        {tr('参数超出作图精度范围。', 'The parameters exceed the available plotting precision.')}
      </p>
    )
  const ratio = (x: number) => Math.max(0, Math.min(1, (x - min) / span))
  const position = (x: number) => width * ratio(x)
  const x1 = position(lower - (discrete ? 0.5 : 0))
  const x2 = position(upper + (discrete ? 0.5 : 0))
  const step = width / span
  const curve = samples
    .map((v, i) => {
      const y = height * (1 - Math.min(v / peak, 1))
      if (discrete) {
        const gap = Math.min(step * 0.1, 4)
        return `M${i * step + gap} ${height}V${y}h${step - 2 * gap}V${height}Z`
      }
      return (i ? 'L' : 'M') + (width * i) / n + ' ' + y
    })
    .join(' ')
  const area = discrete ? curve : curve + ' L800 300 H0Z'
  const ticks = discrete ? Math.min(4, n) : 4
  const digits = Math.min(
    16,
    Math.max(4, Math.ceil(Math.log10(Math.max(Math.abs(start), Math.abs(end)) / span)) + 2),
  )
  const bounds = region === 'left' ? [upper] : region === 'right' ? [lower] : [lower, upper]
  const single = bounds.length === 1
  const visible = bounds.filter(Number.isFinite)
  const clipped = visible.some((x) => x < min || x > max)
  const topLabel = discrete
    ? tr('概率质量', 'Probability mass')
    : tr('概率密度', 'Probability density')
  const handles = bounds.map((value, i) => {
    if (!Number.isFinite(value)) return null
    const first = !single && i === 0
    const lo = single || first ? start : Math.max(start, lower)
    const hi = single || !first ? end : Math.min(end, upper)
    const move = (x: number) => {
      const v = Math.max(lo, Math.min(hi, discrete ? Math.round(x) : Number(x.toPrecision(15))))
      update(direct(region, single || first ? v : lower, single || !first ? v : upper))
    }
    const pointer = (event: PointerEvent<HTMLDivElement>) => {
      const rect = event.currentTarget.parentElement?.getBoundingClientRect()
      if (!rect?.width) return
      const x = min + (span * (event.clientX - rect.left)) / rect.width
      const decimals = Math.max(0, Math.min(100, Math.ceil(Math.log10(rect.width / span))))
      move(Number(x.toFixed(decimals)))
    }
    const label = single
      ? tr('临界值', 'Cutoff')
      : first
        ? tr('下限', 'Lower bound')
        : tr('上限', 'Upper bound')
    const delta = discrete ? 1 : 10 ** Math.floor(Math.log10(span / 100))
    const canMove = lo <= hi && visible.length === bounds.length
    return (
      <div
        key={label}
        className={'probability-cutoff' + (!single && i === 1 ? ' second' : '')}
        role="slider"
        aria-label={label}
        aria-disabled={!canMove}
        aria-valuemin={Math.min(lo, value)}
        aria-valuemax={Math.max(hi, value)}
        aria-valuenow={value}
        aria-valuetext={format(value)}
        tabIndex={canMove ? 0 : -1}
        style={{ left: 100 * ratio(value) + '%' }}
        onKeyDown={(e) => {
          if (!canMove) return
          const change = delta * (e.shiftKey ? 10 : 1)
          switch (e.key) {
            case 'ArrowUp':
            case 'ArrowRight':
              move(value + change)
              break
            case 'ArrowDown':
            case 'ArrowLeft':
              move(value - change)
              break
            case 'Home':
              move(lo)
              break
            case 'End':
              move(hi)
              break
            default:
              return
          }
          e.preventDefault()
        }}
        onPointerDown={(e) => {
          if (!canMove || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.focus({ preventScroll: true })
        }}
        onPointerMove={(e) => {
          if (canMove && e.currentTarget.hasPointerCapture(e.pointerId)) pointer(e)
        }}
      >
        <span aria-hidden>{value < min ? '←' : value > max ? '→' : ''}</span>
      </div>
    )
  })
  return (
    <figure className="probability-plot">
      <div className="probability-label">{topLabel}</div>
      <div className="probability-frame">
        <svg
          viewBox="0 0 800 300"
          preserveAspectRatio="none"
          role="img"
          aria-label={eventText(result, region)}
        >
          <defs>
            <clipPath id={id}>
              {region === 'outside' ? (
                <>
                  <rect width={x1} height={height} />
                  <rect x={x2} width={width - x2} height={height} />
                </>
              ) : (
                <rect x={x1} width={Math.max(0, x2 - x1)} height={height} />
              )}
            </clipPath>
          </defs>
          <path d={area} fill="var(--field)" opacity={discrete ? 0.58 : 0.14} />
          <path
            d={area}
            fill="var(--accent)"
            opacity={discrete ? 1 : 0.55}
            clipPath={'url(#' + id + ')'}
          />
          {!discrete && (
            <path
              d={curve}
              fill="none"
              stroke="var(--line)"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const tick = start + (end - start) * (i / (ticks || 1))
          const x = discrete ? Math.round(tick) : tick
          return (
            <span className="probability-tick" key={x} style={{ left: 100 * ratio(x) + '%' }}>
              {discrete ? x : format(x, digits)}
            </span>
          )
        })}
        <span className="probability-peak">{format(peak, 3)}</span>
        {handles}
      </div>
      <figcaption>
        {visible.length === bounds.length &&
          tr(
            '拖动圆点或用方向键调整临界值。',
            'Drag a dot or use the arrow keys to change a cutoff.',
          )}
        {inverse &&
          visible.length === bounds.length &&
          tr('调整后切换到求概率。', ' Moving a cutoff switches to probability mode.')}
        {samples[0] === Infinity &&
          tr('零点密度无穷，图中已截顶。', ' The infinite density at zero is clipped.')}
        {clipped && tr('箭头表示临界值在图外。', ' Arrows indicate off-scale cutoffs.')}
        {tr('概率包含图外的尾部。', ' Probabilities include tails beyond the plot.')}
      </figcaption>
    </figure>
  )
}

function replace(distribution: ProbabilityDistribution, next: ProbabilityQuery) {
  useUtility.setState({ explorer: { distribution, query: next }, target: undefined })
}

function field(label: string, value: number, change: (v: number) => void, integer = false) {
  return (
    <label>
      <span>{label}</span>
      <NumberInput
        aria-label={label}
        value={value}
        step={integer ? 1 : undefined}
        onChange={(v) => change(v ?? NaN)}
      />
    </label>
  )
}

export function Probability() {
  const tr = useText()
  const { distribution: d, query } = useUtility((s) => s.explorer) ?? initial
  const { region } = query
  const inverse = 'probability' in query
  const discrete = isDiscrete(d)
  const result = calculate(d, query)
  const valid = typeof result !== 'string'
  const paired = region === 'inside' || region === 'outside'
  const options = [
    { value: 'normal', label: tr('正态分布', 'Normal') },
    { value: 't', label: tr('t 分布', 'Student’s t') },
    { value: 'chi', label: tr('卡方分布', 'Chi-square') },
    { value: 'f', label: tr('F 分布', 'F distribution') },
    { value: 'binomial', label: tr('二项分布', 'Binomial') },
    { value: 'poisson', label: tr('泊松分布', 'Poisson') },
  ] as const
  function update(next: ProbabilityQuery) {
    replace(d, next)
  }
  function changeDistribution(kind: Kind) {
    const distribution = defaults[kind]
    const { lower, upper } = distributionProbability(distribution, {
      region: 'inside',
      probability: 0.8,
    })
    replace(
      distribution,
      inverse ? query : direct(region, Number(lower.toPrecision(4)), Number(upper.toPrecision(4))),
    )
  }
  function changeRegion(next: Region) {
    if (inverse) update({ region: next, probability: query.probability })
    else if ('value' in query) {
      if (next === 'left' || next === 'right') update({ region: next, value: query.value })
      else {
        const middle = calculate(d, { region: 'left', probability: 0.5 })
        const x = typeof middle === 'string' ? 0 : middle.upper
        update(direct(next, Math.min(x, query.value), Math.max(x, query.value)))
      }
    } else update(direct(next, query.lower, query.upper))
  }
  function switchMode(toInverse: boolean) {
    if (toInverse) update({ region, probability: valid ? result.probability : 0.05 })
    else
      update(
        direct(
          region,
          valid && Number.isFinite(result.lower) ? result.lower : 0,
          valid && Number.isFinite(result.upper) ? result.upper : 1,
        ),
      )
  }
  return (
    <section className="probability">
      <div className="probability-controls">
        <div className="probability-fields">
          <label>
            <span>{tr('分布', 'Distribution')}</span>
            <Select
              options={options}
              aria-label={tr('分布', 'Distribution')}
              value={d.kind}
              onChange={changeDistribution}
            />
          </label>
          {d.kind === 'normal' && (
            <>
              {field(tr('均值 μ', 'Mean μ'), d.mean, (v) => replace({ ...d, mean: v }, query))}
              {field(tr('标准差 σ', 'SD σ'), d.sd, (v) => replace({ ...d, sd: v }, query))}
            </>
          )}
          {(d.kind === 't' || d.kind === 'chi') &&
            field(tr('自由度 df', 'Degrees of freedom'), d.df, (v) =>
              replace({ ...d, df: v }, query),
            )}
          {d.kind === 'f' && (
            <>
              {field(tr('分子自由度', 'Numerator df'), d.df1, (v) =>
                replace({ ...d, df1: v }, query),
              )}
              {field(tr('分母自由度', 'Denominator df'), d.df2, (v) =>
                replace({ ...d, df2: v }, query),
              )}
            </>
          )}
          {d.kind === 'binomial' && (
            <>
              {field(
                tr('试验次数 n', 'Trials n'),
                d.trials,
                (v) => replace({ ...d, trials: v }, query),
                true,
              )}
              {field(tr('成功概率 p', 'Success probability'), d.prob, (v) =>
                replace({ ...d, prob: v }, query),
              )}
            </>
          )}
          {d.kind === 'poisson' &&
            field(tr('平均次数 λ', 'Mean count λ'), d.lambda, (v) =>
              replace({ ...d, lambda: v }, query),
            )}
        </div>
        <RadioGroup<Region>
          aria-label={tr('概率区域', 'Region')}
          options={[
            { value: 'left', label: tr('左尾', 'Left tail') },
            { value: 'right', label: tr('右尾', 'Right tail') },
            { value: 'inside', label: tr('区间内', 'Inside') },
            { value: 'outside', label: tr('区间外', 'Outside') },
          ]}
          value={region}
          onChange={changeRegion}
        />
        <div className="probability-fields">
          <RadioGroup
            aria-label={tr('求解', 'Solve for')}
            value={inverse}
            onChange={switchMode}
            options={[
              { value: false, label: tr('求概率', 'Probability') },
              { value: true, label: tr('求分位数', 'Quantile') },
            ]}
          />
          {inverse ? (
            field(tr('目标概率', 'Target probability'), query.probability, (v) =>
              update({ region, probability: v }),
            )
          ) : 'value' in query ? (
            field(
              tr('临界值', 'Cutoff'),
              query.value,
              (v) => update({ ...query, value: v }),
              discrete,
            )
          ) : (
            <>
              {field(
                tr('下限', 'Lower bound'),
                query.lower,
                (v) => update({ ...query, lower: v }),
                discrete,
              )}
              {field(
                tr('上限', 'Upper bound'),
                query.upper,
                (v) => update({ ...query, upper: v }),
                discrete,
              )}
            </>
          )}
        </div>
      </div>
      {valid ? (
        <div className="probability-result">
          <output>{eventText(result, region)}</output>
          {inverse && paired && (
            <p>
              {tr(
                '两尾等分区间外的目标概率。',
                'The target probability outside the interval is split equally between tails.',
              )}
            </p>
          )}
          {inverse && discrete && (
            <p>
              {tr(
                '离散分位数为整数，上方为实际概率。',
                'Discrete quantiles use whole counts. The result shows the actual probability.',
              )}
            </p>
          )}
          <Plot
            distribution={d}
            result={result}
            region={region}
            inverse={inverse}
            update={update}
          />
        </div>
      ) : (
        <p role="alert">{result}</p>
      )}
    </section>
  )
}
