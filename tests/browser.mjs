import { chromium, webkit } from 'playwright'
import { createServer, defaultClientConditions } from 'vite-plus'

const server = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-browser',
  resolve: { conditions: ['psychpen-source', ...defaultClientConditions] },
  optimizeDeps: { entries: ['tests/browser.html'] },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})

async function check(engine, url) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage()
    page.on('pageerror', (error) => {
      console.error(engine.name(), error)
      process.exitCode = 1
    })
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text())
    })
    const response = await page.goto(url)
    if (!response?.ok()) throw new Error(`Cannot load ${url} (${response?.status()})`)
    await page.locator('#run').click()
    const result = page.locator('#log[data-status="passed"], #log[data-status="failed"]')
    try {
      await result.waitFor({ timeout: 300_000 })
      if ((await result.getAttribute('data-status')) !== 'passed')
        throw new Error('Browser checks failed')
    } finally {
      console.log(await page.locator('#log').innerText())
    }
  } finally {
    await browser.close()
  }
}

try {
  await server.listen()
  const url = new URL('/tests/browser.html', server.resolvedUrls.local[0]).href
  for (const engine of [chromium, webkit]) {
    console.log(engine.name(), url)
    try {
      await check(engine, url)
    } catch (error) {
      console.error(engine.name(), error)
      process.exitCode = 1
    }
  }
} finally {
  await server.close()
}
