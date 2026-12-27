import type { WebR } from 'webr'

import { progressFor, trackEngine } from '../task'
import wrapper from './wrapper.R?raw'

type Dependency = 'psych' | 'lavaan' | 'semTools' | 'MASS' | 'nnet' | 'nlme'
type Session = { r: WebR; packages: Set<Dependency>; versions: Map<string, string> }
interface Job {
  script: string
  dependency?: Dependency
  columns: number[][]
  params: Record<string, number | string | boolean | number[]>
  failure: string
}

// 一次只借出一个实例给一个任务。取消长时间拟合时直接关闭该 Worker，不影响并发分析。
let active = 0
let idle: Session | undefined
export function rSessionCounts() {
  return { active, idle: idle ? 1 : 0 }
}
let expiry: ReturnType<typeof setTimeout> | undefined
let lifecycle = new AbortController()
export function closeR() {
  lifecycle.abort()
  lifecycle = new AbortController()
  closeIdleR()
}

if (import.meta.hot) import.meta.hot.dispose(closeR)

export function closeIdleR() {
  clearTimeout(expiry)
  idle?.r.close()
  idle = undefined
}

async function prepareSession(
  session: Session,
  signal: AbortSignal,
  dependency?: Dependency,
  progress?: (label: string) => void,
) {
  const { r, packages } = session
  await r.init()
  signal.throwIfAborted()
  if (dependency && !packages.has(dependency)) {
    progress?.(`正在加载 ${dependency} 扩展包`)
    try {
      await r.installPackages([dependency])
    } catch (error) {
      // 依赖可能来自多个下载地址，只重试一次明确的传输失败。
      if (signal.aborted || !/download|network|fetch|timeout/i.test(String(error))) throw error
      await r.installPackages([dependency])
    }
    signal.throwIfAborted()
    if (
      !(await r.evalRBoolean('requireNamespace(pkg, quietly=TRUE)', { env: { pkg: dependency } }))
    )
      throw new Error('无法加载 R 包')
    packages.add(dependency)
    if (dependency === 'semTools') packages.add('lavaan')
  }
}

function unpack(lines: string[]) {
  const result = new Map<string, number[][]>()
  for (const line of lines) {
    const [key, width, ...values] = line.split('\t')
    const size = Number(width)
    if (!key || !Number.isInteger(size) || size < 1 || values.length % size !== 0)
      throw new Error('R 计算结果格式异常')
    const rows: number[][] = []
    for (let i = 0; i < values.length; i += size) rows.push(values.slice(i, i + size).map(Number))
    result.set(key, rows)
  }
  function matrix(key: string) {
    const data = result.get(key)
    if (!data) throw new Error('R 计算结果不完整')
    return data
  }
  return { matrix, row: (key: string) => matrix(key)[0], has: (key: string) => result.has(key) }
}

export async function runR(
  { script, dependency, columns, params, failure }: Job,
  owner: AbortSignal,
) {
  const timeout = new AbortController()
  const signal = AbortSignal.any([owner, lifecycle.signal, timeout.signal])
  signal.throwIfAborted()
  const progress = progressFor(owner)
  if (!idle) progress?.('正在启动 R 计算环境')
  const { WebR } = await import('webr')
  signal.throwIfAborted()
  clearTimeout(expiry)
  const session: Session = idle ?? {
    r: new WebR({
      ...(typeof location !== 'undefined'
        ? { baseUrl: new URL('/_webr/', location.origin).href }
        : {}),
      downloadTimeout: 60000,
    }),
    packages: new Set(),
    versions: new Map(),
  }
  idle = undefined
  active++
  const { promise: interrupted, reject } = Promise.withResolvers<never>()
  const cancel = () => reject(signal.reason)
  signal.addEventListener('abort', cancel, { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  let ready = false
  try {
    timer = setTimeout(() => timeout.abort(new Error('R 初始化超时')), 120000)
    await Promise.race([prepareSession(session, signal, dependency, progress), interrupted])
    const pkg = dependency ?? 'stats'
    let version = session.versions.get(pkg)
    if (!version) {
      version = await Promise.race([
        session.r.evalRString(
          'paste(R.version.string, pkg, as.character(utils::packageVersion(pkg)))',
          { env: { pkg } },
        ),
        interrupted,
      ])
      session.versions.set(pkg, version)
      if (import.meta.env.MODE === 'test' && version.startsWith('R version '))
        console.info('[runtime]', version)
    }
    trackEngine(owner, version)
    clearTimeout(timer)
    signal.throwIfAborted()
    ready = true
    progress?.('正在计算')
    const n = columns[0].length
    const buffer = new Float64Array(n * columns.length)
    columns.forEach((column, j) => {
      if (column.length !== n) throw new Error('样本量不一致')
      buffer.set(column, j * n)
    })
    // 脚本均来自构建时的静态文件。参数按值绑定，列名、标签和用户表达式不进入 R 源码。
    const output = await Promise.race([
      session.r.evalRRaw(
        wrapper.replace('# ANALYSIS', () => script),
        'string[]',
        {
          // PostMessage 按 Uint8Array 元素传输，必须传底层字节，不能直接传 Float64Array。
          env: {
            ...params,
            dataBytes: new Uint8Array(buffer.buffer),
            nRows: n,
            nCols: columns.length,
          },
          captureGraphics: false,
        },
      ),
      interrupted,
    ])
    signal.throwIfAborted()
    // 清空包安装与计算期间的输出消息，避免复用时不断积累。
    await Promise.race([session.r.flush(), interrupted])
    signal.throwIfAborted()
    const result = unpack(output)
    if (!idle) {
      idle = session
      expiry = setTimeout(closeIdleR, 60_000)
    } else session.r.close()
    return result
  } catch (cause) {
    session.r.close()
    if (!timeout.signal.aborted) signal.throwIfAborted()
    throw new Error(ready ? failure : `webR ${dependency ?? ''} 加载失败，请检查网络后重试`, {
      cause,
    })
  } finally {
    active--
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}
