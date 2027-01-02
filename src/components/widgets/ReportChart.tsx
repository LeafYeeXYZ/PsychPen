import { useId, useMemo, useState, type PointerEvent, type ReactNode } from 'react'

import { useText } from '../../hooks/useLanguage'
import { numberLabel, type Figure } from '../../lib/plots/paper'
import { reportFigure } from '../../lib/publication/chart'
import type { PublicationChart } from '../../lib/publication/linked'
import type { CaseMark } from '../../lib/publication/multivariateFigure'
import { NumberInput } from '../controls/Inputs'
import { FigureView } from './FigureView'
import { SaveImage } from './SaveImage'

function Cases({ figure, id, points }: { figure: Figure; id: string; points: CaseMark[] }) {
  const tr = useText()
  const [row, setRow] = useState<number | null>(null)
  const selected = points.find((p) => p.row === row)
  function locate(event: PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.querySelector('svg')?.getBoundingClientRect()
    if (!bounds || event.clientY > bounds.bottom) return
    const pixels = bounds.width / figure.width
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const nearest: number[] = []
    let distance = 14 ** 2
    for (const { row: index, position } of points) {
      const d = (position[0] * pixels - x) ** 2 + (position[1] * pixels - y) ** 2
      if (d > distance) continue
      if (d < distance) nearest.length = 0
      distance = d
      nearest.push(index)
    }
    // Repeated taps cycle through cases at exactly the same coordinates.
    const next = row == null ? 0 : nearest.indexOf(row) + 1
    setRow(nearest[next] ?? nearest[0] ?? null)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2 text-sm">
        <label className="flex items-center gap-2">
          {tr('筛选后行号', 'Filtered row')}
          <NumberInput integer min={1} className="w-24!" value={row} onChange={setRow} />
        </label>
        <output className="min-w-0 break-words">
          {selected
            ? selected.name +
              ' · (' +
              selected.values.map((v) => numberLabel(v, 4)).join(', ') +
              ')'
            : row == null
              ? tr('点选个案或输入行号', 'Select a point or enter a row number')
              : tr('该行未参与聚类', 'This row was not clustered')}
        </output>
      </div>
      <div className="relative cursor-crosshair" onPointerDown={locate}>
        {selected && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 mx-auto max-w-[70rem]"
            style={{ aspectRatio: figure.width / figure.height }}
          >
            <span
              className="absolute size-4 -translate-1/2 rounded-full border-2 border-black ring-2 ring-white"
              style={{
                left: (100 * selected.position[0]) / figure.width + '%',
                top: (100 * selected.position[1]) / figure.height + '%',
              }}
            />
          </div>
        )}
        <FigureView figure={figure} id={id} />
      </div>
    </>
  )
}

export function ChartPanel({
  chart,
  children,
}: {
  chart: PublicationChart | Figure
  children?: ReactNode
}) {
  const id = useId()
  const result = useMemo(() => {
    try {
      const points: CaseMark[] = []
      const figure = 'marks' in chart ? chart : reportFigure(chart, points)
      return { figure, points }
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }, [chart])
  if (result instanceof Error) return <p role="alert">{result.message}</p>
  const { figure, points } = result
  return (
    <div className="report-figure flex min-h-0 w-full flex-1 flex-col">
      <div
        className="min-h-0 flex-1 overflow-auto"
        data-biplot={'vectors' in chart && chart.vectors ? true : undefined}
      >
        {children}
        {points.length ? (
          <Cases figure={figure} id={id} points={points} />
        ) : (
          <FigureView figure={figure} id={id} />
        )}
      </div>
      <SaveImage plotId={id} />
    </div>
  )
}
