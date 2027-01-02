import { ArrowRight } from 'lucide-react'
import { tDensity, tTestObservation, tTestPower, type TTestDesign } from 'psychpen/power'
import { useId, useMemo, useState } from 'react'

import { showCalculation } from '../../hooks/useAnalysisState'
import { useLanguage, useText } from '../../hooks/useLanguage'
import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import { useUtility } from '../../hooks/useUtility'
import {
  changeHypothesis,
  formatProbability,
  initialHypothesis,
  type HypothesisState,
} from '../../lib/calculates/hypothesis'
import { powerReport } from '../../lib/calculates/power'
import { menuName } from '../../lib/menu'
import { notify } from '../controls/notify'
import { Select } from '../controls/Select'
import { Playback, useDemoFields } from './Playback'

import '../../styles/hypothesis.css'

const round = (x: number) => Number(x.toPrecision(6))

function Density({
  df,
  ncp,
  low,
  high,
  critical,
  two,
  observed,
  onChange,
}: {
  df: number
  ncp: number
  low: number
  high: number
  critical: number
  two: boolean
  observed?: number
  onChange?: (value: number) => void
}) {
  const tr = useText()
  const id = useId()
  const x = (t: number) => Math.max(0, Math.min(640, (640 * (t - low)) / (high - low)))
  const line = useMemo(() => {
    const points = Array.from({ length: 321 }, (_, i) =>
      tDensity(low + ((high - low) * i) / 320, df, ncp),
    )
    const top = low <= 0 && high <= 36 ? tDensity(0, df) : Math.max(...points)
    return points
      .map((p, i) => (i ? 'L' : 'M') + 2 * i + ' ' + (106 - (100 * p) / top).toFixed(3))
      .join('')
  }, [low, high, df, ncp])
  function tails(cut: number, fill: string) {
    const left = two ? x(-cut) : 0
    const right = x(cut)
    return (
      <>
        {two && <rect width={left} height="106" fill={fill} />}
        <rect x={right} width={640 - right} height="106" fill={fill} />
      </>
    )
  }
  const label =
    observed === undefined
      ? tr('备择假设下的 t 分布', 't distribution under the alternative')
      : tr('零假设下的 t 分布', 't distribution under the null')
  const unit = (high - low) / (high >= 1000 ? 3 : 6)
  const step = 10 ** Math.floor(Math.log10(unit))
  const interval = step * ([1, 2, 5, 10].find((v) => v * step >= unit) ?? 10)
  const ticks = []
  for (let i = Math.ceil(low / interval); i <= Math.floor(high / interval); i++) {
    const value = round(i * interval)
    const pos = x(value)
    ticks.push(
      <span
        key={i}
        style={{
          left: pos / 6.4 + '%',
          transform: pos < 35 ? 'none' : pos > 605 ? 'translateX(-100%)' : undefined,
        }}
      >
        {value}
      </span>,
    )
  }
  return (
    <div className="hypothesis-plot">
      <svg role="img" aria-label={label} viewBox="0 0 640 108" preserveAspectRatio="none">
        <defs>
          <clipPath id={id + 'clip'}>
            <path d={line + 'L640 106H0Z'} />
          </clipPath>
          <pattern id={id + 'p'} width="9" height="9" patternUnits="userSpaceOnUse">
            <path d="M0 9 9 0" stroke="var(--line)" strokeWidth="2" />
          </pattern>
        </defs>
        <g clipPath={'url(#' + id + 'clip)'}>
          <rect
            width="640"
            height="106"
            fill={observed === undefined ? 'var(--beta)' : 'var(--soft)'}
          />
          {tails(critical, observed === undefined ? 'var(--power)' : 'var(--alpha)')}
          {observed !== undefined &&
            tails(two ? Math.abs(observed) : observed, 'url(#' + id + 'p)')}
        </g>
        <path
          d={line}
          stroke="var(--line)"
          strokeWidth="1.6"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        <path d="M0 106H640" stroke="var(--field)" vectorEffect="non-scaling-stroke" />
        {(two ? [-critical, critical] : [critical]).map(
          (v) =>
            v >= low &&
            v <= high && (
              <path
                key={v}
                d={'M' + x(v) + ' 0V106'}
                stroke="var(--danger)"
                strokeWidth="1.6"
                strokeDasharray="4 4"
                vectorEffect="non-scaling-stroke"
              />
            ),
        )}
        {observed !== undefined && observed >= low && observed <= high && (
          <path
            d={'M' + x(observed) + ' 0V106'}
            stroke="var(--accent)"
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="hypothesis-ticks" aria-hidden>
        {ticks}
      </div>
      {observed !== undefined && onChange && (
        <input
          type="range"
          aria-label={tr('调整观测 t', 'Adjust observed t')}
          min={low}
          max={high}
          step={0.01}
          value={Math.min(high, Math.max(low, observed))}
          onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        />
      )}
    </div>
  )
}

function Results({ state, update }: { state: HypothesisState; update: (value: number) => void }) {
  const tr = useText()
  const lang = useLanguage()
  const { design, observed, source, count, rejected } = state
  const { df, ncp, critical, power, beta } = useMemo(() => tTestPower(design), [design])
  const { p, reject } = tTestObservation(design, observed)
  const two = design.alternative === 'two'
  // Keep the null curve readable when the alternative lies many standard errors away.
  const extent = Math.min(18, Math.max(4, Math.ceil(Math.abs(critical) * 1.4)))
  const spread = Math.ceil(4 * Math.hypot(1, ncp / Math.sqrt(2 * df)))
  const separate = ncp + spread > Math.max(22, extent * 2)
  const high = separate ? extent : Math.max(extent, Math.ceil(ncp + spread))
  const outside = Math.abs(critical) > extent || observed < -extent || observed > high
  const props = { df, critical, two, low: -extent, high }
  const target = source === 'null' ? 'α' : tr('检验力', 'power')
  return (
    <>
      <div
        className="hypothesis-verdict"
        role="status"
        aria-live={state.running ? 'off' : 'polite'}
      >
        <strong>{reject ? tr('拒绝 H₀', 'Reject H₀') : tr('不拒绝 H₀', 'Do not reject H₀')}</strong>
        <span>
          t({df}) = {round(observed)}
        </span>
        <span>
          {tr('拒绝域', 'Rejection region')} · {two ? '|t|' : 't'} ≥ {round(critical)}
        </span>
      </div>
      <figure>
        <figcaption>
          <strong>{tr('零假设 H₀', 'Null H₀')}</strong>
          <span className="hypothesis-alpha">
            {tr('拒绝域', 'Rejection region')} · α = {design.alpha}
          </span>
          <span className="hypothesis-p">{formatProbability('p', p, two && observed === 0)}</span>
        </figcaption>
        <Density {...props} ncp={0} observed={observed} onChange={update} />
      </figure>
      <figure>
        <figcaption>
          <strong>{tr('备择假设 H₁', 'Alternative H₁')}</strong>
          <span className="hypothesis-beta">
            {tr('第二类错误', 'Type II error')} · {formatProbability('β', beta)}
          </span>
          <span className="hypothesis-power">
            {tr('检验力', 'Power')} · {formatProbability('1 − β', power)}
          </span>
        </figcaption>
        <Density
          {...props}
          ncp={ncp}
          low={separate ? Math.floor(ncp - spread) : -extent}
          high={separate ? Math.ceil(ncp + spread) : high}
        />
      </figure>
      {(outside || separate) && (
        <p className="hypothesis-note">
          {separate && tr('两图的 t 轴范围不同。', 'The panels use different t ranges. ')}
          {tr(
            '图形只显示部分范围，概率按完整分布计算。',
            'Probabilities include tails outside the plot.',
          )}
        </p>
      )}
      <div className="hypothesis-foot">
        <span>
          {tr('模拟拒绝率', 'Simulated rejection rate')} ({source === 'null' ? 'H₀' : 'H₁'} ·{' '}
          {target}){' '}
          <strong>
            {count ? rejected + ' / ' + count + ' = ' + round((100 * rejected) / count) + '%' : '—'}
          </strong>
        </span>
        <button
          className="action-button"
          type="button"
          disabled={design.effect < 1e-6}
          onClick={() => void openPower(design)}
        >
          {menuName(TOOLS_VIEW_SUB_PAGES_LABELS.POWER, lang)} <ArrowRight size={15} aria-hidden />
        </button>
      </div>
      {design.effect === 0 && (
        <p className="hypothesis-note">
          {tr(
            'd = 0 时两条分布重合，拒绝概率为 α。',
            'At d = 0 the distributions coincide and the rejection probability is α.',
          )}
        </p>
      )}
      {design.effect < 1e-6 && (
        <p className="hypothesis-note">
          {tr('检验力工具要求 d ≥ 0.000001。', 'The power calculator requires d ≥ 0.000001.')}
        </p>
      )}
    </>
  )
}

async function openPower(design: TTestDesign) {
  const options = { ...design, mode: 'power' as const }
  try {
    const report = await powerReport([], options, new AbortController().signal)
    const nav = useNav.getState()
    if (
      nav.activeMainPage === '工具' &&
      nav.activeToolsViewSubPage === TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS
    )
      showCalculation(TOOLS_VIEW_SUB_PAGES_LABELS.POWER, options, { report })
  } catch (error) {
    if (error instanceof Error) notify.error(error.message)
  }
}

export function Hypothesis() {
  const tr = useText()
  const lang = useLanguage()
  const [initial] = useState(initialHypothesis)
  const state = useUtility((s) => s.hypothesis) ?? initial
  const { design, observed, source, seed, speed, running, count } = state
  const { kind, alternative, number, alpha, effect } = design
  function update(changes: Parameters<typeof changeHypothesis>[1]) {
    const active = useUtility.getState().hypothesis
    if (changes.samples && running && active !== state) return
    useUtility.setState({ hypothesis: changeHypothesis(state, changes) })
  }
  const { field, invalid, clearDrafts } = useDemoFields(() => update({ running: false }))
  return (
    <Playback
      title={menuName(TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS, lang)}
      seed={seed}
      running={running}
      speed={speed}
      count={count}
      disabled={invalid}
      onChange={(changes) => {
        if (changes.reset) clearDrafts()
        update(changes)
      }}
    >
      <div className="hypothesis">
        <div className="hypothesis-inputs">
          <label htmlFor="hypothesis-kind">
            {tr('研究设计', 'Study design')}
            <Select
              id="hypothesis-kind"
              value={kind}
              options={[
                { value: 'one', label: tr('单样本 t 检验', 'One-sample t-test') },
                { value: 'paired', label: tr('配对样本 t 检验', 'Paired t-test') },
                {
                  value: 'independent',
                  label: tr('等组独立样本 t 检验', 'Independent t (equal n)'),
                },
              ]}
              onChange={(v) => update({ kind: v })}
            />
          </label>
          <label htmlFor="hypothesis-tail">
            {tr('检验方向', 'Alternative')}
            <Select
              id="hypothesis-tail"
              value={alternative}
              options={[
                { value: 'two', label: tr('双尾', 'Two-tailed') },
                { value: 'one', label: tr('单尾（右尾）', 'Upper tail') },
              ]}
              onChange={(v) => update({ alternative: v })}
            />
          </label>
          <label htmlFor="hypothesis-source">
            {tr('抽样分布', 'Draw from')}
            <Select
              id="hypothesis-source"
              value={source}
              options={[
                { value: 'null', label: tr('零假设 H₀', 'H₀') },
                { value: 'alternative', label: tr('备择假设 H₁', 'H₁') },
              ]}
              onChange={(v) => update({ source: v })}
            />
          </label>
          {field(
            'hypothesis-n',
            kind === 'independent'
              ? tr('每组 n', 'n per group')
              : kind === 'paired'
                ? tr('配对数 n', 'Pairs n')
                : tr('样本量 n', 'Sample size n'),
            number,
            2,
            1e6,
            (v) => update({ number: v }),
          )}
          {field(
            'hypothesis-effect',
            kind === 'paired' ? tr('效应量 dᶻ', 'Effect dᶻ') : tr('效应量 d', 'Effect d'),
            effect,
            0,
            100,
            (v) => update({ effect: v }),
            false,
          )}
          {field(
            'hypothesis-alpha',
            tr('显著性 α', 'Level α'),
            alpha,
            0.000001,
            0.999999,
            (v) => update({ alpha: v }),
            false,
          )}
          {field(
            'hypothesis-observed',
            tr('观测 t', 'Observed t'),
            observed,
            -Infinity,
            Infinity,
            (v) => update({ observed: v }),
            false,
          )}
        </div>
        {!invalid && <Results state={state} update={(v) => update({ observed: v })} />}
      </div>
    </Playback>
  )
}
