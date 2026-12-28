import { useLayoutEffect, useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import type { Figure } from '../../lib/plots/paper'
import { figureSVG, readyFonts } from '../../lib/plots/svg'

export function FigureView({
  figure,
  id,
  stale = false,
  table = true,
}: {
  figure: Figure
  id: string
  stale?: boolean
  table?: boolean
}) {
  const tr = useText()
  const host = useRef<HTMLDivElement>(null)
  const [warning, setWarning] = useState('')
  const [show, setShow] = useState(false)
  useLayoutEffect(() => {
    const container = host.current
    if (!container) return
    const svg = figureSVG(figure)
    container.replaceChildren(svg)
    let active = true
    void readyFonts(svg).then(
      (missing) => {
        if (active)
          setWarning(
            missing
              ? tr(
                  '本地字库缺少「{0}」，请在导出前检查这些字符。',
                  'The bundled fonts lack “{0}”. Check these characters before exporting.',
                  missing,
                )
              : '',
          )
      },
      (error) => {
        if (active)
          setWarning(
            error instanceof Error ? error.message : tr('字库尚未加载。', 'Fonts have not loaded.'),
          )
      },
    )
    return () => {
      active = false
      container.replaceChildren()
    }
  }, [figure, tr])
  return (
    <>
      <div className="paper-figure" data-stale={stale ? 'true' : undefined} id={id} ref={host} />
      {warning && (
        <p role="status" className="plot-warning">
          {warning}
        </p>
      )}
      {table && figure.table.length > 1 && (
        <details className="plot-data" onToggle={(e) => setShow(e.currentTarget.open)}>
          <summary>{tr('查看图表数据', 'View figure data')}</summary>
          {show && (
            <div className="overflow-auto">
              <table className="three-line-table">
                <caption>{figure.title}</caption>
                <thead>
                  <tr>
                    {figure.table[0].map((value, i) => (
                      <th scope="col" key={i}>
                        {value}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {figure.table.slice(1).map((row, i) => (
                    <tr key={i}>
                      {row.map((value, j) => (
                        <td key={j}>{value}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      )}
    </>
  )
}
