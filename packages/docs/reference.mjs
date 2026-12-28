import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { Application, Comment } from 'typedoc'

import { alternate, library, pkg, prefix, repo, root, sibling, tools, tr } from './paths.mjs'

function revision() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'main'
  }
}

export async function reference(out, lang) {
  const t = tr(lang)
  const base = prefix(lang)
  const path = base + 'api/'
  const other = prefix(sibling(lang)) + 'api/'
  const folder = join(out, path.slice('/docs/'.length))
  const app = await Application.bootstrap({
    name: 'PsychPen API',
    includeVersion: true,
    entryPoints: Object.values(pkg.exports).map((e) => resolve(library, e['psychpen-source'])),
    tsconfig: join(library, 'tsconfig.json'),
    basePath: join(library, 'src'),
    disableGit: true,
    gitRevision: revision(),
    sourceLinkTemplate: repo + '/blob/{gitRevision}/packages/psychpen/src/{path}#L{line}',
    // Localize navigation and controls, keeping TypeDoc's API terminology in English.
    lang: lang === 'zh' ? 'zh-CN' : 'en',
    locales: {
      'zh-CN': {
        theme_settings: '设置',
        theme_theme: '主题',
        theme_os: '跟随系统',
        theme_light: '浅色',
        theme_dark: '深色',
        theme_on_this_page: '本页目录',
        theme_copy: '复制',
        theme_copied: '已复制',
        theme_menu: '菜单',
        theme_permalink: '永久链接',
        theme_loading: '加载中…',
        theme_search: '搜索',
        theme_search_placeholder: '搜索文档',
        theme_preparing_search_index: '正在准备搜索索引…',
        theme_search_index_not_available: '搜索索引不可用',
        theme_search_no_results_found_for_0: '未找到与 {0} 匹配的结果',
      },
    },
    includeHierarchySummary: false,
    githubPages: false,
    router: 'kind-dir',
    readme: 'none',
    navigationLinks: {
      [t('文档', 'Docs')]: base,
      [t('调用示例', 'Examples')]: base + 'library/',
      [t('English', '简体中文')]: other,
    },
    customCss: join(tools, 'reference.css'),
    excludePrivate: true,
    groupReferencesByType: true,
    hideGenerator: false,
  })
  const project = await app.convert()
  if (!project) throw new Error('TypeDoc conversion failed')
  const introduction = readFileSync(join(tools, `api.${lang}.md`), 'utf8')
  project.comment = new Comment([{ kind: 'text', text: introduction }])
  app.validate(project)
  const entries = Object.keys(pkg.exports).map((key) => (key === '.' ? pkg.name : key.slice(2)))
  const names = project.children?.map((m) => m.name) ?? []
  if (
    entries.length !== names.length ||
    entries.some((name) => !names.includes(name)) ||
    project.packageVersion !== pkg.version
  )
    throw new Error(
      `Unexpected API entry points or version: ${names.join(', ')} ${project.packageVersion}`,
    )
  await app.generateDocs(project, folder)
  if (app.logger.hasErrors() || app.logger.hasWarnings()) throw new Error('TypeDoc reported issues')

  // Move the theme bootstrap to one same-origin file. No extra CSP exceptions are needed.
  const theme = '/docs/assets/typedoc-theme.js'
  let script
  let pages = 0
  for (const relative of readdirSync(folder, { recursive: true }).filter((file) =>
    file.endsWith('.html'),
  )) {
    const file = join(folder, relative)
    const route = relative.replaceAll('\\', '/').replace(/index\.html$/, '')
    const html = readFileSync(file, 'utf8')
      .replace(/<script>([\s\S]*?)<\/script>/g, (_, body) => {
        if (!body.includes('tsd-theme') || (script && body !== script))
          throw new Error('Unexpected inline script from TypeDoc')
        script = body
        return `<script src="${theme}"></script>`
      })
      // The toolbar title already points to the API index. Keep the module tree
      // and TypeDoc's separate narrow-screen navigation intact.
      .replace(
        /(<nav class="tsd-navigation">)<a [^>]+>PsychPen API - v[^<]+<\/a>\s*(?=<ul [^>]*id="tsd-nav-container")/,
        '$1',
      )
      .replaceAll(`href="${other}"`, `href="${other}${route}"`)
      .replaceAll(/href="(?:\.\.\/)*index\.html"/g, `href="${path}"`)
      .replace(
        '</head>',
        `<link rel="icon" href="/psychpen.svg">${alternate(lang, path + route, other + route)}</head>`,
      )
    writeFileSync(file, html)
    pages++
  }
  if (script) writeFileSync(join(out, 'assets/typedoc-theme.js'), script)
  console.log(`TypeDoc ${lang} · ${entries.length} entry points · ${pages} pages`)
}
