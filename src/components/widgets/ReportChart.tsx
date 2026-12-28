import { useId, useMemo } from 'react'

import type { Figure } from '../../lib/plots/paper'
import { reportFigure } from '../../lib/publication/chart'
import type { PublicationChart } from '../../lib/publication/linked'
import { FigureView } from './FigureView'
import { SaveImage } from './SaveImage'

export function ChartPanel({ chart }: { chart: PublicationChart | Figure }) {
  const id = useId()
  const figure = useMemo(() => {
    try {
      return 'marks' in chart ? chart : reportFigure(chart)
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error))
    }
  }, [chart])
  if (figure instanceof Error) return <p role="alert">{figure.message}</p>
  return (
    <div className="report-figure flex min-h-0 w-full flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <FigureView figure={figure} id={id} />
      </div>
      <SaveImage plotId={id} />
    </div>
  )
}
