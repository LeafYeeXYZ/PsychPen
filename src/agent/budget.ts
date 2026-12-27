// 窗口按 1M 规划。输入达到四成时压缩旧对话，回落到约 20 万，避免每轮都移动起点。
export const contextWindow = 1_000_000
export const contextLimit = contextWindow * 0.4
export const compactTarget = contextWindow * 0.2
export const requestByteLimit = 8 * 1024 * 1024

/**
 * 已发送的前缀使用服务端实测输入量。接口未上报时和新增内容用本地近似值。
 * 工具定义中的英文键名和 JSON 分隔符常成组编码，统计表则以数字和标记为主。
 */
export function estimateTokens(text: string) {
  let tokens = 0
  let run = 0
  let previous = ''
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    const kind =
      (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
        ? 'word'
        : code >= 48 && code <= 57
          ? 'number'
          : code === 32
            ? 'space'
            : ''
    run = kind === previous ? run + 1 : 1
    previous = kind
    if (kind === 'word') {
      if (run === 1 || (run >= 7 && (run - 7) % 4 === 0)) tokens++
    } else if (kind === 'number') {
      if (run % 3 === 1) tokens++
    } else if (kind === 'space') {
      if (run % 8 === 0) tokens++
    } else if (code < 128) {
      tokens += '"\\[]{}:,'.includes(text[i]) ? 0.32 : 0.75
    } else if (code >= 0x4e00 && code <= 0x9fff) tokens++
    else tokens += 1.5
  }
  return Math.ceil(tokens)
}
