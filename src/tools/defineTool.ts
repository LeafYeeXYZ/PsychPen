import type OpenAI from 'openai'
import { z } from 'zod'

import type { Funcs } from './enum'

/** 从运行时校验规则生成工具参数。含可省略字段的工具不能声明所有字段必填的严格模式。 */
export function defineTool<N extends Funcs, S extends z.ZodObject>(
  name: N,
  label: string,
  description: string,
  schema: S,
) {
  const parameters = z.toJSONSchema(schema, { target: 'draft-7', io: 'input' })
  delete parameters.$schema
  const tool: OpenAI.ChatCompletionTool = {
    type: 'function',
    function: {
      name,
      description,
      parameters,
      strict: isStrict(parameters),
    },
  }
  return { name, label, tool, schema }
}

function isStrict(node: unknown): boolean {
  if (!node || typeof node !== 'object') return true
  if ('oneOf' in node || 'default' in node) return false
  if ('properties' in node && node.properties && typeof node.properties === 'object') {
    if (!('additionalProperties' in node) || node.additionalProperties !== false) return false
    const required = 'required' in node && Array.isArray(node.required) ? node.required : []
    if (required.length !== Object.keys(node.properties).length) return false
  }
  return Object.values(node).every(isStrict)
}
