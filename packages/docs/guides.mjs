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

// Public chapters are explicit. Repository notes and future drafts stay out of the site.
const chapters = {
  guide: ['data', 'variables', 'study', 'records', 'publication', 'tools', 'assistant'],
  methods: ['statistics', 'basic-statistics', 'anova', 'regression', 'cluster-models', 'factors'],
  plots: [],
  benchmarks: [],
  library: [],
}
const pages = new Map()
const topics = new Map()
for (const lang of languages) {
  const base = prefix(lang)
  for (const [section, articles] of Object.entries(chapters)) {
    for (const name of [section, ...articles]) {
      const stem = name === 'guide' ? 'README' : name === 'library' ? 'api' : name
      const file = base.slice(1) + stem + '.md'
      const route = base + name + '/'
      pages.set(file, route)
      topics.set(route, { name, section, lang, file })
    }
  }
}

function navigation(lang) {
  const t = tr(lang)
  return [
    [
      'guide',
      t('使用手册', 'User guide'),
      t('从导入数据到编排报告', 'Import data and prepare a report'),
    ],
    [
      'methods',
      t('统计方法', 'Methods'),
      t('选择分析方法，练习 48 个示例', 'Choose a method and try 48 examples'),
    ],
    [
      'plots',
      t('绘图', 'Plots'),
      t('选择图形、误差棒和导出尺寸', 'Choose plots, error bars and print size'),
    ],
    [
      'library',
      t('统计库', 'Library'),
      t(
        '安装 psychpen，在 TypeScript 中分析数据',
        'Install psychpen and analyze data in TypeScript',
      ),
    ],
    ['api', 'API', t('查找方法、类型定义和源码', 'Look up functions, types and source code')],
    [
      'benchmarks',
      t('性能对照', 'Benchmarks'),
      t('比较计算速度，用 R 核对结果', 'Compare speed and check results against R'),
    ],
  ]
}

// The first link row serves GitHub readers. The site has its own localized header.
function articleSource(file) {
  const blocks = readFileSync(join(root, file), 'utf8').trim().split(/\n\n+/)
  const navIndex = blocks[0].startsWith('# ') ? 1 : 0
  const links = blocks[navIndex]?.split(' · ') ?? []
  if (links.length > 1 && links.every((link) => /^\[[^\]]+\]\([^\n]+\)$/.test(link)))
    blocks.splice(navIndex, 1)
  return blocks.join('\n\n')
}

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
  if (/^readme\/.+\.(?:png|svg)$/.test(path) || /^docs\/[^/]+\.csv$/.test(path)) {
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

// Narrow screens group timings and absolute differences under each method.
// Derive the labels from the same table headings in both languages.
function benchmarkTable(table) {
  const columns = [...table.matchAll(/<th\b[^>]*>([^<]*)<\/th>/g)].map(([, name]) => name)
  // The three-column intercept comparison has no sample-size column.
  if (columns.length === 3) return table.replaceAll('<th ', '<th scope="col" ')
  if (![5, 6, 7].includes(columns.length)) throw new Error('Unexpected benchmark columns')
  const style = columns.length === 6 ? 'benchmarks precision' : 'benchmarks'
  return table
    .replace('<table ', `<table class="${style}" `)
    .replaceAll('<th ', '<th scope="col" ')
    .replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (row) => {
      let index = 0
      return row.replace(/<td /g, () => {
        const column = index++
        return column >= 2 ? '<td data-column="' + escapeHtml(columns[column]) + '" ' : '<td '
      })
    })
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
    const markdown = articleSource(file)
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
    let content = html
    if (file === base + 'api.md') content = linkCalls(out, '/' + base, html)
    if (file === base + 'benchmarks.md')
      content = html.replace(/<table\b[\s\S]*?<\/table>/g, benchmarkTable)
    return { html: content, sections, title }
  } finally {
    renderer.dispose()
  }
}

function shell(lang, route, other, title, body) {
  const base = prefix(lang)
  const t = tr(lang)
  const current = topics.get(route)
  const links = navigation(lang).map(([name, label]) => {
    const selected =
      current?.section === name ? (current.name === name ? 'page' : 'location') : null
    return `<a href="${base}${name}/"${selected ? ` aria-current="${selected}"` : ''}>${label}</a>`
  })
  const nav = current
    ? `<nav aria-label="${t('文档导航', 'Documentation')}">${links.join('')}</nav>`
    : ''
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} · PsychPen</title>
${alternate(lang, route, other)}<link rel="icon" href="/psychpen.svg">
<link rel="stylesheet" href="/docs/assets/fonts.css"><link rel="stylesheet" href="/docs/assets/site.css">
${current ? '<script src="/docs/assets/outline.js" defer></script>' : ''}</head>
<body>
<a class="skip" href="#main">${t('跳到正文', 'Skip to content')}</a>
<header><div class="frame bar">
<a class="brand" href="${base}" aria-label="${t('PsychPen 文档首页', 'PsychPen documentation home')}"><img width="28" height="28" alt="" src="/psychpen.svg">PsychPen</a>
${nav}
<div class="tools"><a hreflang="${sibling(lang)}" href="${other}">${t('English', '简体中文')}</a><a class="button" href="/">${t('进入应用', 'Open app')} ↗</a></div>
</div></header>
<main class="frame" id="main">${body}</main>
<footer class="frame"><a href="${repo}">GitHub</a><a href="https://www.npmjs.com/package/psychpen">npm</a>${current ? `<a class="top" href="#main">${t('回到页首', 'Back to top')} ↑</a>` : ''}</footer>
</body></html>`
}

function homeGroup(title, items) {
  return `<section><h2>${title}</h2><ul>${items.join('')}</ul></section>`
}

function home(lang) {
  const t = tr(lang)
  const base = prefix(lang)
  const links = navigation(lang).map(
    ([route, title, text]) =>
      `<li><a href="${base}${route}/">${title}<span aria-hidden="true"> →</span></a><p>${text}</p></li>`,
  )
  return `<div class="intro"><h1>${t('PsychPen 文档', 'PsychPen documentation')}</h1><span>v${pkg.version}</span></div>
<div class="directory">${homeGroup(t('网页应用', 'Web app'), links.slice(0, 3))}${homeGroup('TypeScript', links.slice(3))}</div>`
}

export function guides(out) {
  function save(path, html) {
    const dest = join(out, path.slice('/docs/'.length))
    mkdirSync(dest, { recursive: true })
    writeFileSync(join(dest, 'index.html'), html)
  }
  for (const lang of languages) {
    const base = prefix(lang)
    const t = tr(lang)
    save(base, shell(lang, base, prefix(sibling(lang)), t('文档', 'Documentation'), home(lang)))
  }
  const contents = new Map([...topics].map(([route, { file }]) => [route, render(out, file)]))
  for (const [route, { lang, name, section }] of topics) {
    const t = tr(lang)
    const { html, sections, title } = contents.get(route)
    const other = prefix(sibling(lang)) + name + '/'
    const outline = sections
      .map(([id, text]) => `<a href="#${id}">${escapeHtml(text)}</a>`)
      .join('')
    const related =
      name === 'guide' || name === 'statistics' ? [] : chapters[section].filter((n) => n !== name)
    const group =
      section === 'guide' ? t('手册章节', 'Guide chapters') : t('方法详解', 'Choosing a method')
    const siblings = related
      .map((n) => {
        const href = prefix(lang) + n + '/'
        return `<a href="${href}">${escapeHtml(contents.get(href).title)}</a>`
      })
      .join('')
    const right = siblings
      ? `<details><summary>${group}</summary><nav aria-label="${group}">${siblings}</nav></details>`
      : ''
    const label = t('本页目录', 'On this page')
    const body = `<div class="reader">
${html.match(/<h1\b[^>]*>.*?<\/h1>/)[0]}
<aside><details><summary>${label}</summary><nav aria-label="${label}">${outline}</nav></details>${right}</aside>
<article>${html.replace(/<h1\b[^>]*>.*?<\/h1>/, '')}</article>
</div>`
    save(route, shell(lang, route, other, title, body))
  }
  console.log(`Guides · ${pages.size} Markdown pages · ${languages.length} indexes`)
}
