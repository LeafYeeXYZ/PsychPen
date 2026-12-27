import { useStates } from '../../hooks/useStates'
import { renderMarkdown } from '../../lib/markdown'

import themeCss from '../../styles/statResult.css?raw'

export function Result({
  result,
  fitHeight,
  title = '统计结果',
}: {
  result: string
  fitHeight?: boolean
  title?: string
}) {
  // srcdoc 不继承站点样式，手动主题也可能与系统偏好不同。
  const scheme = useStates((s) => (s.isDarkMode ? 'dark' : 'light'))
  const html = `<!doctype html><html lang="zh-CN" class="${scheme}${fitHeight ? ' chat' : ''}">
 <head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'">
 <style>${themeCss}</style></head>
 <body>${renderMarkdown(result)}</body></html>`
  return (
    <iframe
      title={title}
      className="size-full"
      style={{ colorScheme: scheme }}
      sandbox="allow-same-origin"
      srcDoc={html}
      onLoad={(event) => {
        const frame = event.currentTarget
        if (fitHeight && frame.parentElement && frame.contentDocument)
          frame.parentElement.style.height = frame.contentDocument.body.scrollHeight + 32 + 'px'
      }}
    />
  )
}
