import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, posix } from 'node:path'

import { createHtmlRenderer, defaultUrlTransform, escapeHtml } from '@pierre/words/html'
import Slugger from 'github-slugger'

import { alternate, languages, pkg, prefix, repo, root, sibling, site, tr } from './paths.mjs'

const sources = readdirSync(join(root, 'docs'), { recursive: true })
  .filter((f) => f.endsWith('.md'))
  .map((f) => 'docs/' + f.replaceAll('\\', '/'))
const pages = new Map(
  sources.map((file) => {
    const name = posix.basename(file, '.md')
    const route = name === 'README' ? 'guide' : name === 'api' ? 'library' : name
    return [file, '/' + posix.dirname(file) + '/' + route + '/']
  }),
)

function localLink(out, file, url, attribute) {
  if (url.startsWith(site + '/docs/')) url = url.slice(site.length)
  if (url.startsWith('#') || url.startsWith('/') || /^[\w+.-]+:/.test(url)) {
    if (attribute === 'src' && !url.startsWith('/'))
      throw new Error(`External image in ${file}: ${url}`)
    return defaultUrlTransform(url)
  }
  const [relative, hash] = url.split('#')
  const path = posix.join(posix.dirname(file), decodeURIComponent(relative))
  const target = join(root, path)
  if (path.startsWith('../') || !existsSync(target))
    throw new Error(`Missing link in ${file}: ${url}`)
  const anchor = hash ? '#' + hash : ''
  if (pages.has(path)) return pages.get(path) + anchor
  if (path.startsWith('public/') && path !== 'public/licenses')
    return '/' + path.slice('public/'.length) + anchor
  if (/^readme\/.+\.png$/.test(path) || /^docs\/[^/]+\.csv$/.test(path)) {
    const asset = path.slice(path.indexOf('/') + 1)
    const dest = join(out, 'assets', asset)
    if (!existsSync(dest)) {
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(target, dest)
    }
    return '/docs/assets/' + asset + anchor
  }
  return repo + (path === 'public/licenses' ? '/tree/main/' : '/blob/main/') + path + anchor
}

// Link calls in the library guide to the routes actually emitted by TypeDoc.
function linkCalls(out, base, html) {
  const links = new Map()
  for (const kind of ['functions', 'classes']) {
    const folder = base + 'api/' + kind + '/'
    for (const name of readdirSync(join(out, folder.slice('/docs/'.length)))) {
      const member = name.split('.').at(-1)
      links.set(member, links.has(member) ? null : folder + name + '/')
    }
  }
  return html.replace(
    /<code data-markdown="code">(?:await |new )?(\w+)\([^<]*<\/code>/g,
    (code, name) => {
      const href = links.get(name)
      return href ? `<a href="${href}">${code}</a>` : code
    },
  )
}

function render(out, file) {
  const slug = new Slugger()
  const sections = []
  const renderer = createHtmlRenderer({
    cjk: true,
    math: false,
    controls: false,
    lineNumbers: false,
    allowedHtml: { br: [], sub: [], sup: [], details: [], summary: [] },
    urlTransform: (url, attr) => localLink(out, file, url, attr),
  })
  try {
    let title = ''
    const markdown = readFileSync(join(root, file), 'utf8')
    const html = renderer
      .render(markdown, false)
      .html.replace(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/g, (_, level, content) => {
        const text = content.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&')
        const id = slug.slug(text)
        if (level === '1') title = text
        if (level === '2') sections.push([id, text])
        return `<h${level} id="${id}">${content}</h${level}>`
      })
      .replaceAll('<table ', '<div class="table-wrap"><table ')
      .replaceAll('</table>', '</table></div>')
    if (!title) throw new Error('Missing title in ' + file)
    const base = posix.dirname(file) + '/'
    const content = file === base + 'api.md' ? linkCalls(out, '/' + base, html) : html
    return { html: content, sections, title }
  } finally {
    renderer.dispose()
  }
}

function shell(lang, route, other, title, body) {
  const base = prefix(lang)
  const t = tr(lang)
  const links = [
    [base, t('文档', 'Docs')],
    [base + 'guide/', t('使用手册', 'User guide')],
    [base + 'methods/', t('统计方法', 'Methods')],
    [base + 'plots/', t('绘图', 'Plots')],
    [base + 'api/', 'API'],
  ]
  const metadata = other
    ? alternate(lang, route, other)
    : `<link rel="canonical" href="${site}${route}">`
  const path = other || prefix(sibling(lang)) + 'guide/'
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} · PsychPen</title>
${metadata}<link rel="icon" href="/psychpen.svg">
<link rel="stylesheet" href="/docs/assets/fonts.css"><link rel="stylesheet" href="/docs/assets/site.css"></head>
<body>
<a class="skip" href="#main">${t('跳到正文', 'Skip to content')}</a>
<header><div class="frame bar">
<a class="brand" href="${base}"><img width="28" height="28" alt="" src="/psychpen.svg">PsychPen</a>
<nav aria-label="${t('文档导航', 'Documentation')}">${links.map(([url, label]) => `<a href="${url}"${route === url ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
<div class="tools"><a hreflang="${sibling(lang)}" href="${path}">${t('English', '简体中文')}</a><a class="button" href="/">${t('进入应用', 'Open app')} ↗</a></div>
</div></header>
<main class="frame" id="main">${body}</main>
<footer class="frame"><a href="${repo}">GitHub</a><a href="https://www.npmjs.com/package/psychpen">npm</a><a href="${base}development/">${t('开发与部署', 'Development')}</a>${route === base ? '' : `<span>v${pkg.version}</span>`}</footer>
</body></html>`
}

function home(lang) {
  const t = tr(lang)
  const base = prefix(lang)
  const items = [
    [
      'methods/',
      t('统计方法', 'Statistical methods'),
      t('查看 48 种分析的变量要求和示例。', 'Find inputs and examples for 48 analyses.'),
    ],
    [
      'plots/',
      t('绘图', 'Plots'),
      t('选择图形，设置误差棒和导出尺寸。', 'Choose a plot, error bars and print size.'),
    ],
    [
      'library/',
      t('统计库用法', 'Library examples'),
      t('用 TypeScript 计算相关系数。', 'Calculate a correlation in TypeScript.'),
    ],
    [
      'api/',
      t('API 参考', 'API reference'),
      t(
        '查阅类型定义、返回值和源码。',
        'Search functions and inspect parameters, return types and source.',
      ),
    ],
  ]
  return `<section class="intro">
<p class="label">PsychPen / v${pkg.version}</p>
<h1>${t('使用与开发文档', 'Documentation')}</h1>
<p>${t('在网页上分析数据、绘图和导出报告，或在 TypeScript 中调用相同的统计方法。', 'Analyze data, plot figures and export reports in the app, or use the same statistical methods in TypeScript.')}</p>
<div class="actions"><a class="button primary" href="${base}guide/">${t('打开使用手册', 'Read the guide')} →</a><a class="button" href="${base}api/">${t('查阅 API', 'Browse API')}</a></div>
</section>
<section class="directory" aria-label="${t('文档目录', 'Documentation sections')}">${items.map(([url, name, summary]) => `<a href="${base}${url}"><h2>${name} <span>↗</span></h2><p>${summary}</p></a>`).join('')}</section>`
}

export function guides(out) {
  function save(path, html) {
    const dest = join(out, path.slice('/docs/'.length))
    mkdirSync(dest, { recursive: true })
    writeFileSync(join(dest, 'index.html'), html)
  }
  for (const lang of languages)
    save(
      prefix(lang),
      shell(
        lang,
        prefix(lang),
        prefix(sibling(lang)),
        tr(lang)('使用与开发文档', 'Documentation'),
        home(lang),
      ),
    )
  for (const [file, route] of pages) {
    const lang = file.startsWith('docs/en/') ? 'en' : 'zh'
    const t = tr(lang)
    const { html, sections, title } = render(out, file)
    const other = pages.get(prefix(sibling(lang)).slice(1) + posix.basename(file))
    const outline = sections
      .map(([id, text]) => `<a href="#${id}">${escapeHtml(text)}</a>`)
      .join('')
    const body = `<div class="reader">
<aside><details open><summary>${t('本页目录', 'On this page')}</summary><nav>${outline}</nav></details>
<a class="source" href="${repo}/blob/main/${file}">${t('查看原文', 'View source')} ↗</a></aside>
<article>${html}</article>
</div>`
    save(route, shell(lang, route, other, title, body))
  }
  console.log(`Guides · ${pages.size} Markdown pages · ${languages.length} indexes`)
}
