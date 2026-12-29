/**
 * Compile the app’s TypeScript and CSS into Markdown for software copyright registration.
 * 将应用的 TypeScript 和 CSS 源码汇编为 Markdown，供软件著作权登记使用。
 */

import fs from 'node:fs/promises'
import { resolve } from 'node:path'

const FILE_TYPES = ['.ts', '.tsx', '.css']
const CODE_PATH = resolve(import.meta.dirname, '../src')
const OUTPUT_PATH = resolve(import.meta.dirname, 'code.md')

console.time('Generate code markdown file done')

const files = await fs.readdir(CODE_PATH, { recursive: true })
const tsFiles = files.filter((file) => FILE_TYPES.some((type) => file.endsWith(type)))

const code = await Promise.all(
  tsFiles.map(async (file) => {
    const content = await fs.readFile(resolve(CODE_PATH, file), 'utf-8')
    return `// File: ${file}\n${content}`
  }),
)
await fs.writeFile(OUTPUT_PATH, `\`\`\`\n${code.join('\n\n')}\n\`\`\``)

console.timeEnd('Generate code markdown file done')
