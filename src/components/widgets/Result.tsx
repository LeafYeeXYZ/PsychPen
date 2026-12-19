import { useStates } from '../../hooks/useStates'
import { renderMarkdown } from '../../lib/markdown'

import themeCss from '../../styles/statResult.css?raw'

export function Result({ result, fitHeight }: { result: string; fitHeight?: boolean }) {
  const dark = useStates((s) => s.isDarkMode)
  const html = `<!doctype html><html lang="zh-CN" class="${dark ? 'dark' : 'light'}">
 <head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'">
 <style>${themeCss}</style></head>
 <body>${renderMarkdown(result)}</body></html>`
  return (
    <iframe
      title="统计结果"
      className="size-full"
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
