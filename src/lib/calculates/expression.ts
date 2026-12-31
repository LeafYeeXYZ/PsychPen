import jsep from 'jsep'

import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'

type Value = string | number | boolean | undefined | null
type Evaluate = (row: DataRow) => Value

export const expressionSummaries = ['min', 'max', 'mean', 'mode', 'std', 'q1', 'q2', 'q3'] as const
const mathFunctions: Record<string, (...args: number[]) => number> = {
  abs: Math.abs,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  exp: Math.exp,
  log: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  log1p: Math.log1p,
  expm1: Math.expm1,
  min: Math.min,
  max: Math.max,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  trunc: Math.trunc,
  pow: Math.pow,
  cos: Math.cos,
  sin: Math.sin,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  asinh: Math.asinh,
  acosh: Math.acosh,
  atanh: Math.atanh,
  sign: Math.sign,
  hypot: Math.hypot,
  fround: Math.fround,
  imul: Math.imul,
  clz32: Math.clz32,
}
const mathConstants = new Map([
  ['PI', Math.PI],
  ['E', Math.E],
  ['LN2', Math.LN2],
  ['LN10', Math.LN10],
  ['LOG10E', Math.LOG10E],
  ['LOG2E', Math.LOG2E],
  ['SQRT2', Math.SQRT2],
  ['SQRT1_2', Math.SQRT1_2],
])
function binary(op: string, left: Evaluate, right: Evaluate): Evaluate {
  return (row) => {
    const a = left(row)
    if (op === '&&') return a && right(row)
    if (op === '||') return a || right(row)
    if (op === '??') return a ?? right(row)
    const b = right(row)
    const x = Number(a)
    const y = Number(b)
    const strings = typeof a === 'string' && typeof b === 'string'
    switch (op) {
      case '+':
        return typeof a === 'string' || typeof b === 'string' ? String(a) + String(b) : x + y
      case '-':
        return x - y
      case '*':
        return x * y
      case '/':
        return x / y
      case '%':
        return x % y
      case '**':
        return x ** y
      case '===':
        return a === b
      case '!==':
        return a !== b
      case '==':
        return a == b
      case '!=':
        return a != b
      case '>':
        return strings ? a > b : x > y
      case '<':
        return strings ? a < b : x < y
      case '>=':
        return strings ? a >= b : x >= y
      case '<=':
        return strings ? a <= b : x <= y
      default:
        throw new Error(tx('不支持的运算符 {0}', 'Unsupported operator {0}', op))
    }
  }
}

function isNode(node: jsep.Expression): node is jsep.CoreExpression {
  return [
    'BinaryExpression',
    'CallExpression',
    'ConditionalExpression',
    'Identifier',
    'Literal',
    'MemberExpression',
    'UnaryExpression',
  ].includes(node.type)
}

function mathMember(node: jsep.Expression) {
  if (
    isNode(node) &&
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.object.type === 'Identifier' &&
    node.object.name === 'Math' &&
    node.property.type === 'Identifier' &&
    typeof node.property.name === 'string'
  )
    return node.property.name
  return ''
}

/**
 * Compile once and pass row values as data so cell contents cannot change the expression.
 * 表达式只编译一次，逐行传入数据，单元格内容不参与语法解析。
 */
export function compileExpression(expression: string, variables: Variable[], random = Math.random) {
  const refs = new Map<string, Variable>()
  const source = expression.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|:::(.+?):::/g,
    (match: string, name?: string) => {
      if (!name) return match
      const col = variables.find((v) => v.name === name)
      if (!col) throw new Error(tx('变量 {0} 不存在', 'Variable {0} does not exist', name))
      const id = '$column' + refs.size
      refs.set(id, col)
      return id
    },
  )
  const build = (node: jsep.Expression): Evaluate => {
    if (!isNode(node)) throw new Error(tx('不支持的表达式', 'Unsupported expression'))
    switch (node.type) {
      case 'Literal': {
        const value = node.value
        if (!(value instanceof RegExp)) return () => value
        break
      }
      case 'Identifier': {
        if (node.name === 'undefined') return () => undefined
        const col = refs.get(node.name)
        if (col) return (row) => row[col.name]
        break
      }
      case 'ConditionalExpression': {
        const test = build(node.test),
          yes = build(node.consequent),
          no = build(node.alternate)
        return (row) => (test(row) ? yes(row) : no(row))
      }
      case 'UnaryExpression': {
        const arg = build(node.argument)
        if (node.operator === '!') return (row) => !arg(row)
        if (node.operator === '-') return (row) => -Number(arg(row))
        if (node.operator === '+') return (row) => Number(arg(row))
        break
      }
      case 'BinaryExpression':
        return binary(node.operator, build(node.left), build(node.right))
      case 'MemberExpression': {
        const value = mathConstants.get(mathMember(node))
        if (value !== undefined) return () => value
        break
      }
      case 'CallExpression': {
        const name = mathMember(node.callee)
        if (name === 'random') return () => random()
        if (Object.hasOwn(mathFunctions, name)) {
          const args = node.arguments.map(build)
          return (row) => mathFunctions[name](...args.map((arg) => Number(arg(row))))
        }
        const key = expressionSummaries.find(
          (k) => node.callee.type === 'Identifier' && k === node.callee.name,
        )
        const param = node.arguments[0]
        if (
          key &&
          node.arguments.length === 1 &&
          param.type === 'Identifier' &&
          typeof param.name === 'string'
        ) {
          const col = refs.get(param.name)
          const value = col?.[key]
          if (value === undefined || !Number.isFinite(value))
            throw new Error(
              tx(
                '变量没有可用的 {0} 统计量',
                'Statistic {0} is unavailable for this variable',
                key,
              ),
            )
          return () => value
        }
      }
    }
    throw new Error(
      tx(
        '表达式仅支持变量、常量、运算符、统计量和 Math 数学函数',
        'Use variables, constants, operators, statistics or Math functions',
      ),
    )
  }
  let parsed: jsep.Expression
  try {
    parsed = jsep(source)
  } catch (cause) {
    throw new Error(
      tx(
        '表达式语法有误，请检查变量名、运算符和括号',
        'Check variable names, operators and parentheses',
      ),
      { cause },
    )
  }
  const run = build(parsed)
  const columns = [...new Set(refs.values())]
  const evaluate: Evaluate = (row) =>
    columns.some((c) => !Object.hasOwn(row, c.name) || row[c.name] === undefined)
      ? undefined
      : run(row)
  return Object.assign(evaluate, { columns })
}
