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

import { catalog } from '../../src/lib/catalog.ts'
import { alternate, languages, pkg, prefix, repo, root, sibling, site, tr } from './paths.mjs'

// Public chapters are explicit. Repository notes and future drafts stay out of the site.
function navigation(lang) {
  const t = tr(lang)
  const base = prefix(lang)
  const groups = [
    ['', [['', t('快速开始', 'Quick start')]]],
    [
      t('使用指南', 'User guide'),
      [
        ['data', t('数据导入与导出', 'Import and export')],
        ['variables', t('变量与数据处理', 'Prepare variables')],
        ['study', t('问卷计分与追踪', 'Scoring and follow-up')],
        ['plots', t('绘图', 'Plots')],
        ['records', t('分析记录与复算', 'History and reruns')],
        ['publication', t('报告编排与导出', 'Build and export reports')],
        ['tools', t('实用工具', 'Statistical tools')],
        ['assistant', t('AI 助手', 'AI assistant')],
      ],
    ],
    [
      t('统计方法', 'Statistics'),
      [
        ['statistics', t('如何选择统计方法', 'Choose a method')],
        ['basic-statistics', t('描述、差异和前提检验', 'Counts and tests')],
        ['anova', t('方差分析', 'Analysis of variance')],
        ['regression', t('相关、回归、中介与调节', 'Correlation and regression')],
        ['cluster-models', t('多层、追踪与潜在剖面', 'Multilevel and profiles')],
        ['factors', t('信度与因素分析', 'Reliability and factors')],
      ],
    ],
    [
      t('开发与参考', 'Library and reference'),
      [
        ['library', t('参数与返回值', 'Parameters and results')],
        ['api', t('API 参考', 'API reference')],
        ['benchmarks', t('性能与精度', 'Speed and accuracy')],
      ],
    ],
  ]
  return groups.map(([group, entries]) => ({
    group,
    items: entries.map(([name, label]) => {
      const suffix = name ? name + '/' : ''
      const stem = name === 'library' ? 'api' : name || 'README'
      const file = name === 'api' ? null : base.slice(1) + stem + '.md'
      return { label, file, href: base + suffix, other: prefix(sibling(lang)) + suffix }
    }),
  }))
}

const pages = new Map()
// Keep abbreviations such as CFA searchable without changing existing heading anchors.
const methodNames = new Map()
for (const [label, { title }] of Object.entries(catalog)) {
  for (const name of [label, title]) {
    const match = /^(.+) \([A-Z]+\)$/.exec(name)
    if (match) methodNames.set(match[1], name)
  }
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
  if (
    /^readme\/.+\.(?:png|svg)$/.test(path) ||
    /^(?:docs|packages\/psychpen\/benchmarks\/results)\/[^/]+\.csv$/.test(path)
  ) {
    const asset = path.endsWith('.csv') ? posix.basename(path) : path.slice(path.indexOf('/') + 1)
    const dest = join(out, 'assets', asset)
    if (!existsSync(dest)) {
      mkdirSync(dirname(dest), { recursive: true })
      copyFileSync(target, dest)
    }
    return '/docs/assets/' + asset + anchor
  }
  return repo + (path === 'public/licenses' ? '/tree/main/' : '/blob/main/') + path + anchor
}

// Link API members in the library guide to the routes actually emitted by TypeDoc.
function linkMembers(out, base, html) {
  const links = new Map()
  for (const kind of ['functions', 'classes']) {
    const folder = base + 'api/' + kind + '/'
    for (const name of readdirSync(join(out, folder.slice('/docs/'.length)))) {
      const member = name.split('.').at(-1)
      links.set(member, links.has(member) ? null : folder + name + '/')
    }
  }
  return html.replace(/<code data-markdown="code">(\w+)<\/code>/g, (code, name) => {
    const href = links.get(name)
    return href ? `<a href="${href}">${code}</a>` : code
  })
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

function render(out, file, homeTitle) {
  const slug = new Slugger()
  const sections = []
  const headings = []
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
    // The repository needs its own task directory. On the site the chapter list replaces it.
    const source = articleSource(file)
    const markdown = homeTitle
      ? source.replace(/^## (?:按任务查找|Find a task)\n[\s\S]*?(?=^## )/m, '')
      : source
    const html = renderer
      .render(markdown, false)
      .html.replace(/<h([1-6])\b[^>]*>(.*?)<\/h\1>/g, (_, level, content) => {
        const text = content.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&')
        const id = slug.slug(text)
        if (level === '1') {
          title = homeTitle || text
          return `<h1 id="${id}">${homeTitle || content}</h1>`
        }
        if (level === '2' || level === '3') headings.push([id, text])
        if (level === '2') sections.push([id, text])
        return `<h${level} id="${id}">${content}</h${level}>`
      })
      .replaceAll('<table ', '<div class="table-wrap"><table ')
      .replaceAll('</table>', '</table></div>')
    if (!title) throw new Error('Missing title in ' + file)
    const base = posix.dirname(file) + '/'
    let content = html
    if (file === base + 'api.md') content = linkMembers(out, '/' + base, html)
    if (file === base + 'benchmarks.md')
      content = html.replace(/<table\b[\s\S]*?<\/table>/g, benchmarkTable)
    return { html: content, sections, headings, title }
  } finally {
    renderer.dispose()
  }
}

function chapterList(groups, current) {
  return groups
    .map(({ group, items }) => {
      const heading = group ? `<h2>${group}</h2>` : ''
      return (
        heading +
        items
          .map(
            (item) =>
              `<a href="${item.href}"${item === current ? ' aria-current="page"' : ''}>${item.label}</a>`,
          )
          .join('')
      )
    })
    .join('')
}

function shell(lang, groups, current, content) {
  const base = prefix(lang)
  const t = tr(lang)
  const { href, other } = current
  const { title, sections, html } = content
  const chapters = t('全部章节', 'Chapters')
  const outline = t('本页目录', 'On this page')
  const search = t('搜索文档', 'Search docs')
  const links = sections.map(([id, text]) => `<a href="#${id}">${escapeHtml(text)}</a>`).join('')
  const toc =
    sections.length < 3
      ? ''
      : `<details class="outline" open>
<summary>${outline}</summary><nav aria-label="${outline}">${links}</nav></details>`
  return `<!doctype html>
<html lang="${lang === 'zh' ? 'zh-CN' : 'en'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} · PsychPen</title>
${alternate(lang, href, other)}<link rel="icon" href="/psychpen.svg">
<link rel="stylesheet" href="/docs/assets/fonts.css"><link rel="stylesheet" href="/docs/assets/site.css">
<script src="/docs/assets/outline.js" defer></script></head>
<body>
<a class="skip" href="#main">${t('跳到正文', 'Skip to content')}</a>
<header><div class="frame bar">
<a class="brand" href="${base}" aria-label="${t('PsychPen 文档首页', 'PsychPen documentation home')}">PsychPen<span>${t('文档', 'Docs')}</span></a>
<button class="search" hidden aria-haspopup="dialog" aria-label="${search}">${t('搜索', 'Search')}<kbd>⌘ K</kbd></button>
<a hreflang="${sibling(lang)}" href="${other}">${t('English', '简体中文')}</a>
<a class="button" href="/">${t('进入应用', 'Open app')} ↗</a>
</div></header>
<dialog aria-label="${search}" data-index="${base}search.json">
<div class="query"><input type="search" autofocus aria-label="${search}" placeholder="${t('搜索章节、方法或 API', 'Find a chapter, method or API')}"><button>${t('关闭', 'Close')}</button></div>
<p role="status"></p><div class="results"></div>
</dialog>
<div class="frame reader">
<div class="menus">
<details class="chapters" id="${t('按任务查找', 'find-a-task')}" open>
<summary>${chapters}</summary><nav aria-label="${chapters}">${chapterList(groups, current)}</nav></details>
${toc}
</div>
<main id="main" tabindex="-1"><article>${html}</article>
<footer><a href="${repo}">GitHub</a><a href="https://www.npmjs.com/package/psychpen">npm v${pkg.version}</a><a class="top" href="#main">${t('回到页首', 'Back to top')} ↑</a></footer>
</main>
</div>
</body></html>`
}

function apiEntries(out, href) {
  const folder = join(out, href.slice('/docs/'.length))
  const entries = []
  for (const kind of readdirSync(folder, { withFileTypes: true })) {
    if (!kind.isDirectory() || kind.name === 'assets') continue
    for (const name of readdirSync(join(folder, kind.name))) {
      entries.push([name, 'API', href + kind.name + '/' + name + '/'])
    }
  }
  return entries
}

export function guides(out) {
  for (const lang of languages) {
    const groups = navigation(lang)
    const items = groups.flatMap((section) => section.items)
    for (const { file, href } of items) {
      if (file) pages.set(file, href)
    }
    const index = []
    for (const item of items) {
      const { label, file, href } = item
      index.push([label, '', href])
      if (!file) {
        index.push(...apiEntries(out, href))
        continue
      }
      const content = render(out, file, href === prefix(lang) ? label : '')
      for (const [id, text] of content.headings)
        index.push([methodNames.get(text) ?? text, label, href + '#' + id])
      const dest = join(out, href.slice('/docs/'.length))
      mkdirSync(dest, { recursive: true })
      writeFileSync(join(dest, 'index.html'), shell(lang, groups, item, content))
    }
    writeFileSync(
      join(out, prefix(lang).slice('/docs/'.length), 'search.json'),
      JSON.stringify(index),
    )
  }
  console.log(`Guides · ${pages.size} Markdown pages`)
}
