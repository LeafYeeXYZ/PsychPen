import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { Application, Comment, ReflectionKind as Kind } from 'typedoc'

import { articleSource } from './guides.mjs'
import {
  alternate,
  contentDir,
  library,
  pkg,
  prefix,
  repo,
  root,
  sibling,
  site,
  tools,
  tr,
} from './paths.mjs'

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

function checkComments(project) {
  const errors = []
  function check(member, parts, tag = '') {
    const paragraphs = Comment.combineDisplayParts(parts ?? [])
      .trim()
      .split(/\n\s*\n/)
    const [english, ...chinese] = paragraphs
    if (
      !/[a-z]/i.test(english) ||
      /\p{Script=Han}/u.test(english) ||
      !chinese.length ||
      chinese.some((p) => !/\p{Script=Han}/u.test(p))
    )
      errors.push(member.getFullName() + tag)
  }

  for (const member of project.getReflectionsByKind(Kind.All)) {
    // Re-exports share their target's comment. Each overload has its own signature.
    if (member.kindOf(Kind.Reference | Kind.SignatureContainer)) continue
    if (member.kindOf(Kind.SomeSignature) && member.parent.kindOf(Kind.TypeLiteral)) continue
    if (member.kindOf(Kind.Property)) {
      let owner = member.parent
      while (owner.kindOf(Kind.TypeLiteral | Kind.Property)) owner = owner.parent
      // Inferred return objects are described by the function that produces them.
      if (owner.kindOf(Kind.SomeSignature) && !member.comment) continue
    }
    if (member.kindOf(Kind.SomeExport | Kind.SomeSignature | Kind.Property) || member.comment)
      check(member, member.comment?.summary)
    for (const { tag, content } of member.comment?.blockTags ?? []) {
      if (tag === '@returns' || tag === '@throws') check(member, content, ' ' + tag)
    }
  }
  if (errors.length)
    throw new Error(
      'Expected separate English and Chinese paragraphs in JSDoc:\n' + errors.join('\n'),
    )
}

// Link the function names in the tables to the routes actually emitted by TypeDoc.
function linkMembers(folder, html) {
  const links = new Map()
  for (const kind of ['functions', 'classes']) {
    for (const name of readdirSync(join(folder, kind))) {
      const member = name.split('.').at(-1)
      links.set(member, links.has(member) ? null : kind + '/' + name + '/')
    }
  }
  // Option names such as "mode" can also be function names.
  return html.replace(/(<tr>\s*<td>)<code>(\w+)(?:\.(\w+))?<\/code>/g, (_, cell, name, method) => {
    const href = links.get(name)
    if (!href) throw new Error('Unknown or ambiguous API member: ' + name)
    const anchor = method ? '#' + method.toLowerCase() : ''
    const label = method ? name + '.' + method : name
    return `${cell}<a href="${href}${anchor}"><code>${label}</code></a>`
  })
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
    lang,
    locales: {
      zh: {
        theme_returns: '返回值',
        theme_on_this_page: '本页目录',
        theme_theme: '主题',
        theme_os: '跟随系统',
        theme_preparing_search_index: '正在准备搜索索引…',
        theme_loading: '加载中…',
      },
    },
    includeHierarchySummary: false,
    githubPages: false,
    router: 'kind-dir',
    readme: 'none',
    navigationLinks: {
      [t('返回文档', 'Back to docs')]: base,
    },
    sidebarLinks: {
      [t('English', '简体中文')]: other,
    },
    customCss: join(tools, 'reference.css'),
    excludePrivate: true,
    excludeProtected: true,
    groupReferencesByType: true,
    hideGenerator: false,
  })
  const project = await app.convert()
  if (!project) throw new Error('TypeDoc conversion failed')
  checkComments(project)
  const introduction = articleSource(contentDir(lang) + '/api.md')
    .replace(/^# .+\n+/, '')
    .replaceAll(site + path, path)
    .replaceAll('](plots.md)', `](${base}plots/)`)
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
    writeFileSync(file, route ? html : linkMembers(folder, html))
    pages++
  }
  if (script) writeFileSync(join(out, 'assets/typedoc-theme.js'), script)
  console.log(`TypeDoc ${lang} · ${entries.length} entry points · ${pages} pages`)
}
