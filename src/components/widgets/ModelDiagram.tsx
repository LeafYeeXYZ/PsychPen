import { ChevronDown, Workflow } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useText } from '../../hooks/useLanguage'
import { renderMermaid } from './mermaid'

type Props = {
  source: string
  label: string
  moderatedPath?: 'X_Y' | 'X_M' | 'M_Y'
}

// Anchor W to the rendered curve, not to either variable at its ends.
function placeModerator(svg: SVGSVGElement, target: string) {
  const edge = svg.querySelector<SVGPathElement>(`[data-id="L_${target}_0"] > path`)
  const node = svg.querySelector<SVGGElement>('.pele-node[data-id="W"]')
  if (!edge || !node) {
    svg.remove()
    return
  }
  const { x, y } = edge.getPointAtLength(edge.getTotalLength() / 2)
  const height = node.getBBox().height
  const top = y - 44
  node.setAttribute('transform', `translate(${x},${top - height / 2})`)
  const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  arrow.setAttribute('d', `M${x},${y}l-3.5,-8h3V${top}h1v36h3Z`)
  svg.append(arrow)
  const bounds = svg.getBBox()
  svg.viewBox.baseVal.y = bounds.y - 8
  svg.viewBox.baseVal.height = bounds.height + 16
  svg.setAttribute('height', String(bounds.height + 16))
}

export function ModelDiagram({ source, label, moderatedPath }: Props) {
  const tr = useText()
  const [open, setOpen] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const container = host.current
    if (!open || !container) return
    const controller = new AbortController()
    const block = document.createElement('div')
    container.replaceChildren(block)
    void renderMermaid(block, source, controller.signal).then((svg) => {
      if (svg && moderatedPath && !controller.signal.aborted) placeModerator(svg, moderatedPath)
    })
    return () => controller.abort()
  }, [open, source, moderatedPath])
  return (
    <details className="model-help" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <Workflow size={16} aria-hidden />
        {tr('模型示意图', 'Model diagram')}
        <ChevronDown size={16} aria-hidden />
      </summary>
      {open && (
        <figure aria-label={label}>
          <div ref={host} aria-hidden />
        </figure>
      )}
    </details>
  )
}
