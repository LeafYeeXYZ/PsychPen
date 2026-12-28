import { useEffect, useRef } from 'react'

import { renderMermaid } from './mermaid'

export function ModelDiagram({ source, label }: { source: string; label: string }) {
  const host = useRef<HTMLElement>(null)
  useEffect(() => {
    const figure = host.current
    if (!figure) return
    const controller = new AbortController()
    const fallback = document.createElement('div')
    fallback.textContent = label
    figure.replaceChildren(fallback)
    void renderMermaid(fallback, source, controller.signal)
    return () => controller.abort()
  }, [source, label])
  return <figure ref={host} aria-label={label} />
}
