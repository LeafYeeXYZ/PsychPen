import { Maximize, Minimize, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'

import { useText } from '../../hooks/useLanguage'

import '../../styles/playback.css'

export interface PlaybackChange {
  samples?: number
  running?: boolean
  reset?: boolean
  seed?: number
  speed?: number
}

interface PlaybackProps {
  children: ReactNode
  title: string
  count: number
  seed: number
  running: boolean
  speed: number
  disabled?: boolean
  repetitions?: number
  onRepetitions?: (value: number) => void
  onChange: (changes: PlaybackChange) => void
}

export function useDemoFields(pause: () => void) {
  const tr = useText()
  const [drafts, setDrafts] = useState<Record<string, string | number>>({})
  function field(
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    update: (v: number) => void,
    integer = true,
    deferBelow = -Infinity,
  ) {
    const draft = drafts[id]
    const invalid = typeof draft === 'string'
    function clear() {
      if (draft === undefined) return
      setDrafts((old) => {
        const next = { ...old }
        delete next[id]
        return next
      })
    }
    function commit() {
      if (typeof draft === 'number') {
        clear()
        update(draft)
      }
    }
    return (
      <label htmlFor={id}>
        {label}
        <input
          id={id}
          aria-label={label}
          className="text-control no-arrows"
          type="number"
          value={draft ?? value}
          min={Number.isFinite(min) ? min : undefined}
          max={Number.isFinite(max) ? max : undefined}
          step={integer ? 1 : 'any'}
          required
          aria-invalid={invalid}
          aria-describedby={invalid ? id + '-error' : undefined}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit()
            if (event.key === 'Escape' && draft !== undefined) {
              event.stopPropagation()
              clear()
            }
          }}
          onChange={(event) => {
            const input = event.currentTarget
            if (!input.validity.valid) {
              pause()
              setDrafts({ ...drafts, [id]: input.value })
              return
            }
            // A prefix of a larger target must not discard completed draws.
            if (input.valueAsNumber < deferBelow) {
              pause()
              setDrafts({ ...drafts, [id]: input.valueAsNumber })
              return
            }
            clear()
            if (input.valueAsNumber !== value) update(input.valueAsNumber)
          }}
        />
        {invalid && (
          <span id={id + '-error'} role="alert">
            {!Number.isFinite(min) || !Number.isFinite(max)
              ? tr('请输入有限数值', 'Enter a finite number.')
              : integer
                ? tr('请输入 {0} 至 {1} 的整数', 'Enter an integer from {0} to {1}.', min, max)
                : tr('请输入 {0} 至 {1} 的数值', 'Enter a number from {0} to {1}.', min, max)}
          </span>
        )}
      </label>
    )
  }
  return {
    field,
    invalid: Object.values(drafts).some((draft) => typeof draft === 'string'),
    clearDrafts: () => setDrafts({}),
  }
}

export function Playback({
  children,
  title,
  count,
  seed,
  running,
  speed,
  disabled,
  repetitions,
  onRepetitions,
  onChange,
}: PlaybackProps) {
  const tr = useText()
  const host = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const { field, invalid, clearDrafts } = useDemoFields(() => {
    if (running) onChange({ running: false })
  })
  const done = repetitions !== undefined && count >= repetitions
  const blocked = disabled || invalid || done
  const tick = useEffectEvent(() => {
    if (running && !blocked) onChange({ samples: speed, running: true })
  })
  useEffect(() => {
    if (!running || blocked) return
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [running, blocked])
  useEffect(() => {
    function leave() {
      if (!document.fullscreenElement) setExpanded(false)
    }
    document.addEventListener('fullscreenchange', leave)
    return () => document.removeEventListener('fullscreenchange', leave)
  }, [])
  useEffect(() => {
    if (!expanded) return
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !document.fullscreenElement) setExpanded(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [expanded])
  function toggle() {
    const node = host.current
    if (!node) return
    if (expanded) {
      if (document.fullscreenElement === node) void document.exitFullscreen()
      setExpanded(false)
    } else {
      // Keep an in-window presentation mode on browsers without element fullscreen.
      setExpanded(true)
      if (document.fullscreenEnabled) void node.requestFullscreen().catch(() => {})
    }
  }
  const fullscreen = expanded ? tr('退出全屏', 'Exit full screen') : tr('全屏', 'Full screen')
  const reset = tr('重置', 'Reset')
  return (
    <section ref={host} aria-label={title} className="playback" data-expanded={expanded}>
      {expanded && <h2>{title}</h2>}
      <div className="playback-bar">
        <button
          type="button"
          className="action-button primary"
          disabled={!running && blocked}
          onClick={() => onChange({ running: !running })}
        >
          {running ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}
          {running ? tr('暂停', 'Pause') : tr('开始', 'Start')}
        </button>
        <div className="playback-steps">
          {[1, 10, 100, 1000].map((n) => {
            const label = n === 1 ? tr('单步', 'Step') : tr('抽样 {0} 次', 'Draw {0} samples', n)
            return (
              <button
                key={n}
                className="action-button"
                type="button"
                title={label}
                aria-label={label}
                disabled={blocked || (repetitions !== undefined && count + n > repetitions)}
                onClick={() => onChange({ samples: n, running: false })}
              >
                {n === 1 ? label : '+' + n}
              </button>
            )
          })}
        </div>
        <span className="playback-count">
          {count}
          {repetitions !== undefined ? ' / ' + repetitions : tr(' 次', ' draws')}
        </span>
        <button
          type="button"
          className="action-button"
          title={reset}
          aria-label={reset}
          onClick={() => {
            clearDrafts()
            onChange({ reset: true, running: false })
          }}
        >
          <RotateCcw size={16} aria-hidden />
          <span>{reset}</span>
        </button>
        <button
          type="button"
          className="action-button"
          title={fullscreen}
          aria-label={fullscreen}
          onClick={toggle}
        >
          {expanded ? <Minimize size={16} aria-hidden /> : <Maximize size={16} aria-hidden />}
          <span>{fullscreen}</span>
        </button>
      </div>
      <div className="playback-settings">
        {repetitions !== undefined &&
          onRepetitions &&
          field(
            'demo-repetitions',
            tr('重复次数', 'Repetitions'),
            repetitions,
            1,
            100000,
            onRepetitions,
            true,
            count,
          )}
        {field('demo-speed', tr('每半秒次数', 'Draws / 0.5 s'), speed, 1, 100, (v) =>
          onChange({ speed: v }),
        )}
        {field('demo-seed', tr('随机种子', 'Seed'), seed, 0, 2147483647, (v) =>
          onChange({ seed: v, reset: true, running: false }),
        )}
      </div>
      {children}
    </section>
  )
}
