import { createRoot } from 'react-dom/client'

import { Form } from '../src/components/controls/Form'
import { FormStore } from '../src/components/controls/formStore'
import { MediationDiagram } from '../src/components/statistics/MediationDiagram'

async function waitFor(ready: () => boolean, message: string) {
  for (let i = 0; i < 180; i++) {
    if (ready()) return
    await new Promise(requestAnimationFrame)
  }
  throw new Error(message)
}

export async function checkMediationDiagrams() {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const store = new FormStore({ model: 'parallel', stage: 'first' })

  async function open(model: 'multiple' | 'moderation' | 'conditional') {
    root.render(
      <Form key={model} form={store} onFinish={() => {}}>
        <MediationDiagram model={model} />
      </Form>,
    )
    await waitFor(() => !!host.querySelector('details:not([open])'), '示意图未默认收起')
    host.querySelector('summary')?.click()
  }
  // Check the rendered geometry because Mermaid assigns the SVG edge IDs.
  async function checkTarget(target: string) {
    await waitFor(() => {
      const edge = host.querySelector<SVGPathElement>(`[data-id="L_${target}_0"] > path`)
      const arrow = host.querySelector<SVGPathElement>('figure svg > path')
      if (!edge || !arrow || !host.querySelector('[data-id="W"]')) return false
      const mid = edge.getPointAtLength(edge.getTotalLength() / 2)
      const tip = arrow.getPointAtLength(0)
      return Math.hypot(mid.x - tip.x, mid.y - tip.y) < 0.1
    }, '调节箭头未指向 ' + target)
  }
  try {
    await open('multiple')
    await waitFor(() => !!host.querySelector('[data-id="M2"]'), '并行中介图未渲染')
    const chain = '[data-id="L_M1_M2_0"]'
    if (host.querySelector(chain)) throw new Error('并行中介出现链式路径')
    store.setFieldValue('model', 'serial')
    await waitFor(() => !!host.querySelector(chain), '切换链式中介未更新路径')
    await open('moderation')
    await checkTarget('X_Y')
    await open('conditional')
    await checkTarget('X_M')
    store.setFieldValue('stage', 'second')
    await checkTarget('M_Y')
  } finally {
    root.unmount()
    host.remove()
  }
}
