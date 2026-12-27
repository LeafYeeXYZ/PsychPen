import { getInstanceByDom } from 'echarts/core'

import { chartFor, watchChart } from '../src/hooks/useChart'
import { multilevelReport } from '../src/lib/calculates/mixed'
import { calculate, prepareRows } from '../src/lib/calculates/pipeline'
import { closeR, rSessionCounts } from '../src/lib/calculates/r/runtime'
import { profileReport } from '../src/lib/calculates/runProfiles'
import { activeWorkers, engineFor } from '../src/lib/calculates/task'
import { printChart } from '../src/lib/publication/capture'
import { loadRows } from '../src/lib/sheet/load'

function get<T extends HTMLElement>(item: T | null, name: string): T {
  if (!item) throw new Error(name)
  return item
}
const button = get(document.querySelector<HTMLButtonElement>('#run'), 'run')
const stop = get(document.querySelector<HTMLButtonElement>('#stop'), 'stop')
const log = get(document.getElementById('log'), 'log')
const host = get(document.getElementById('chart'), 'chart')
let current: AbortController | undefined

function note(line: string) {
  log.textContent += line + '\n'
}
function check(ok: unknown, message: string) {
  if (!ok) throw new Error(message)
}
async function cancel(job: (signal: AbortSignal) => Promise<unknown>) {
  const controller = new AbortController()
  const result = job(controller.signal)
  controller.abort()
  try {
    await result
    throw new Error('取消后仍返回了结果')
  } catch (error) {
    if (error !== controller.signal.reason) throw error
  }
}
async function largeFile(signal: AbortSignal) {
  const file = new File(
    ['a,b,c,d,e,f,g,h,i,j,k,l\n', '12345,2,3,4,5,6,7,8,9,10,11,12\n'.repeat(34000)],
    'bench.csv',
  )
  check(file.size > 1024 * 1024, '需使用大文件')
  await cancel((s) => loadRows(file, s))
  const t = performance.now()
  const result = await loadRows(file, signal)
  const parsed = performance.now()
  const { data, cols } = prepareRows(result.rows)
  const { dataRows } = calculate(cols, data)
  check(result.large && dataRows.length === 34000 && dataRows === data, '导入或源行共享异常')
  note(
    `34,000 × 12　解析 ${Math.round(parsed - t)} ms，整理 ${Math.round(performance.now() - parsed)} ms`,
  )
}

async function run(signal: AbortSignal) {
  await largeFile(signal)
  const mixed = prepareRows((await loadRows(undefined, signal, 'mixed')).rows).data
  const profiles = prepareRows((await loadRows(undefined, signal, 'profiles')).rows).data
  const hlm = (s: AbortSignal) => multilevelReport(mixed, { y: '表现', cluster: '被试' }, s)
  const lpa = (s: AbortSignal) =>
    profileReport(
      profiles,
      {
        variables: ['动机', '效能'],
        scale: 'z',
        maxClasses: 4,
        starts: 20,
        seed: 1234,
        variance: 'equal',
      },
      s,
    )
  await cancel(hlm)
  check(!rSessionCounts().active, '取消未释放会话')
  let start = performance.now()
  for (let round = 1; round <= 10; round++) {
    signal.throwIfAborted()
    const result = await hlm(signal)
    const duration = Math.round(performance.now() - start)
    check(mixed.length === 169 && result.includes('ICC = <i>.573'), 'HLM 数值偏差')
    if (round === 1) note(engineFor(signal) ?? 'R 版本未知')
    await cancel(lpa)
    const model = await lpa(signal)
    check(
      profiles.length === 180 &&
        model.report.includes('972.749') &&
        model.report.includes('BIC 最小的是 2 类'),
      'LPA 数值偏差',
    )
    const count = document.body.childElementCount
    check(printChart(model.chart).startsWith('data:image/png;base64,'), '报告插图生成失败')
    check(document.body.childElementCount === count, '报告插图容器未释放')
    const release = watchChart(host)
    try {
      const chart = chartFor(host)
      chart.setOption({
        animation: false,
        xAxis: { type: 'category', data: model.chart.categories },
        yAxis: {},
        series: model.chart.series.map(({ name, data }) => ({ type: 'line', name, data })),
      })
      host.style.width = (round % 2 ? 320 : 390) + 'px'
      chart.resize()
    } finally {
      release()
    }
    const { active, idle } = rSessionCounts()
    check(
      !host.querySelector('canvas') &&
        !getInstanceByDom(host) &&
        activeWorkers() === 0 &&
        active === 0 &&
        idle <= 1,
      '资源未释放',
    )
    const heap =
      'memory' in performance &&
      performance.memory &&
      typeof performance.memory === 'object' &&
      'usedJSHeapSize' in performance.memory
        ? '，JS 堆约 ' + Math.round(Number(performance.memory.usedJSHeapSize) / 1048576) + ' MiB'
        : ''
    note(`第 ${round} 轮　HLM ${duration} ms，后台任务 0，图表 0，空闲 R ${idle}${heap}`)
    start = performance.now()
  }
  note('10 轮通过，等待空闲回收')
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, 62_000)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason)
      },
      { once: true },
    )
  })
  check(rSessionCounts().idle === 0, 'R 未按时回收')
  note('全部通过，空闲会话 0')
}

const listeners = new AbortController()
function begin() {
  if (current) return
  current = new AbortController()
  button.disabled = true
  stop.disabled = false
  log.textContent = ''
  void run(current.signal)
    .catch((reason) => note(current?.signal.aborted ? '已停止' : String(reason)))
    .finally(() => {
      closeR()
      current?.abort()
      current = undefined
      button.disabled = false
      stop.disabled = true
    })
}
button.addEventListener('click', begin, { signal: listeners.signal })
function halt() {
  current?.abort()
  closeR()
}
stop.addEventListener('click', halt, { signal: listeners.signal })
window.addEventListener('pagehide', halt, { signal: listeners.signal })
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    listeners.abort()
    halt()
  })
