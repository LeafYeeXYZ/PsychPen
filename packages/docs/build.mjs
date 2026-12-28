import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { guides } from './guides.mjs'
import { languages, root, tools } from './paths.mjs'
import { reference } from './reference.mjs'
import { verify } from './verify.mjs'

// Keep the last complete site available until all pages pass validation.
const dist = join(tools, 'dist')
const target = join(root, 'public/docs')
mkdirSync(dist, { recursive: true })
const out = mkdtempSync(join(dist, 'site-'))
try {
  const assets = join(out, 'assets')
  mkdirSync(assets)
  for (const name of ['site.css', 'outline.js']) copyFileSync(join(tools, name), join(assets, name))
  const fonts = ['fonts', 'chill'].map((name) =>
    readFileSync(join(root, 'src/styles', name + '.css'), 'utf8'),
  )
  writeFileSync(join(assets, 'fonts.css'), fonts.join('\n'))
  copyFileSync(join(tools, 'node_modules/typedoc/LICENSE'), join(assets, 'typedoc-license.txt'))
  for (const lang of languages) await reference(out, lang)
  guides(out)
  verify(out)
  if (existsSync(target)) {
    if (!existsSync(join(target, 'assets/typedoc-theme.js')))
      throw new Error('Unrecognized directory: ' + target)
    rmSync(target, { recursive: true })
  }
  renameSync(out, target)
} finally {
  rmSync(out, { recursive: true, force: true })
}
