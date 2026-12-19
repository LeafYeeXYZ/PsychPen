import type { Variable } from '../types.ts'
import { ALL_VARS_IDENTIFIER } from '../types.ts'

/**
 * 检查变量是否存在
 * @param variableNames 变量名列表
 * @param variables 变量列表
 * @param includeAllVars 是否包含所有变量标志符 (默认 false)
 * @throws 如果变量不存在, 则抛出异常
 */
export function isVariable(
  variableNames: string[],
  variables: Variable[],
  includeAllVars = false,
): void {
  for (const name of variableNames) {
    const variable = variables.find((v) => v.name === name)
    if (!variable) {
      if (includeAllVars && name === ALL_VARS_IDENTIFIER) {
        continue
      }
      throw new Error(`变量 ${name} 不存在`)
    }
  }
}

/**
 * 检查变量是否为数值型
 * @param variableNames 变量名列表
 * @param variables 变量列表
 * @param includeAllVars 是否包含所有变量标志符 (默认 false)
 * @throws 如果变量不存在或不是数值型, 则抛出异常
 */
export function isNumeric(
  variableNames: string[],
  variables: Variable[],
  includeAllVars = false,
): void {
  for (const name of variableNames) {
    const variable = variables.find((v) => v.name === name)
    if (!variable) {
      if (includeAllVars && name === ALL_VARS_IDENTIFIER) {
        continue
      }
      throw new Error(`变量 ${name} 不存在`)
    }
    if (variable.type !== '等距或等比数据') {
      throw new Error(`变量 ${name} 不是等距或等比数据`)
    }
  }
}

export function numericValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('变量中存在非数值数据')
  return value
}
