import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const old = process.env.OLD_ASSETS
if (!old) throw Error('请用 OLD_ASSETS 指定上一版的生产资源目录')
const oldVersion = process.env.OLD_VERSION ?? '3.21.0'
const newVersion = process.env.NEW_VERSION ?? '3.22.0'
const types = {
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
function homepage(directory) {
  const files = new Map([
    ['/', { type: 'text/html; charset=utf-8', bytes: readFileSync(join(directory, 'index.html')) }],
  ])
  for (const name of readdirSync(directory, { recursive: true })) {
    const type = types[extname(name)]
    if (type) files.set('/' + name, { type, bytes: readFileSync(join(directory, name)) })
  }
  return files
}
const builds = [homepage(old), homepage('.cloudflare/output/v1/workers/default/assets')]
let files
const server = createServer((req, res) => {
  const file = files?.get(req.url)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': file.type, 'Cache-Control': 'no-store' })
  res.end(file.bytes)
})
let browser
async function run(index, round) {
  files = builds[index]
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1248, height: 824 } })
  try {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const button = document.querySelector(
          '.landing-actions > button[aria-haspopup="dialog"], .example-choice button',
        )
        if (
          button &&
          ['公开数据集', '示例数据', '打开示例数据'].includes(button.textContent.trim()) &&
          button.getBoundingClientRect().width > 0
        ) {
          performance.mark('home-layout')
          observer.disconnect()
        }
      })
      observer.observe(document, { childList: true, subtree: true })
    })
    const origin = 'http://127.0.0.1:' + server.address().port
    await page.goto(origin + '/')
    await page.waitForFunction(() => performance.getEntriesByName('home-layout').length > 0)
    const layout = await page.evaluate(async () => {
      await document.fonts.ready
      return performance.getEntriesByName('home-layout')[0].startTime
    })
    const switches = []
    const bilingual = index === 1 || oldVersion !== '3.21.0'
    if (bilingual)
      for (const target of ['en', 'zh-CN']) {
        const result = await page.evaluate((lang) => {
          const label = lang === 'en' ? 'Switch to English' : '切换到中文'
          const expected =
            lang === 'en'
              ? ['Public datasets', 'Example data', 'Open example']
              : ['公开数据集', '示例数据', '打开示例数据']
          const button = document.querySelector('button[aria-label="' + label + '"]')
          const start = performance.now()
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('语言切换超时')), 3000)
            const observer = new MutationObserver(() => {
              const datasetButton = document.querySelector(
                '.landing-actions > button[aria-haspopup="dialog"], .example-choice button',
              )
              if (
                document.documentElement.lang !== lang ||
                !expected.includes(datasetButton.textContent.trim()) ||
                datasetButton.getBoundingClientRect().width <= 0
              )
                return
              const time = performance.now() - start
              observer.disconnect()
              clearTimeout(timer)
              resolve(time)
            })
            observer.observe(document.body, { childList: true, characterData: true, subtree: true })
            button.click()
          })
        }, target)
        switches.push(result)
      }
    assert.deepEqual(errors, [])
    if (round)
      console.log(
        [
          round,
          index ? newVersion : oldVersion,
          ...[layout, ...switches].map((n) => n.toFixed(1)),
        ].join(',') + (bilingual ? '' : ',,'),
      )
  } finally {
    await page.close()
  }
}
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  browser = await chromium.launch()
  console.error('Chromium', browser.version())
  console.log('round,version,layout_ms,to_english_ms,to_chinese_ms')
  for (let round = 0; round <= 11; round++) {
    for (const i of round % 2 ? [1, 0] : [0, 1]) await run(i, round)
  }
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
