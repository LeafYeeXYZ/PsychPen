import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)

export async function withWebR(files, benchmark, timeoutMs = 600000) {
  const { WebR } = require('webr')
  const version = JSON.parse(
    readFileSync(join(dirname(require.resolve('webr')), '..', 'package.json'), 'utf8'),
  ).version
  const r = new WebR({ interactive: false })
  let timer
  async function run() {
    await r.init()
    await r.installPackages(['nlme', 'lavaan', 'nortest', 'MASS', 'nnet', 'Ckmeans.1d.dp'], {
      quiet: true,
    })
    for (const [name, bytes] of Object.entries(files))
      await r.FS.writeFile('/tmp/' + name, new Uint8Array(bytes))
    await r.evalRVoid('setwd("/tmp")')
    return benchmark(r, version)
  }
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('webR timed out')), timeoutMs)
    })
    return await Promise.race([run(), timeout])
  } finally {
    clearTimeout(timer)
    r.close()
  }
}

export function big5WebR(input, selection) {
  const files = { 'BIG5.bin': input }
  for (const name of ['io.R', 'run.R', 'big5.R'])
    files[name] = readFileSync(new URL(name, import.meta.url))
  return withWebR(
    files,
    async (r, version) => {
      console.log('webR', version, 'BIG5')
      await r.evalRVoid(
        `Sys.setenv(BIG5_INPUT = "BIG5.bin", BIG5_METHODS = ${JSON.stringify(selection)})`,
      )
      const lines = await r.evalRString('paste(capture.output(source("big5.R")), collapse = "\\n")')
      console.log('R/nlme/lavaan/nortest/MASS/nnet/Ckmeans.1d.dp', await r.evalRString('versions'))
      return lines.split('\n')
    },
    3600000,
  )
}
