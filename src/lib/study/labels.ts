import type { ALLOWED_DISCRETE_METHODS, ALLOWED_INTERPOLATION_METHODS, Variable } from '../../types'
import { getLanguage } from '../locale'
import type { Role } from './fields'

type Setting =
  | Role
  | NonNullable<Variable['type']>
  | ALLOWED_DISCRETE_METHODS
  | ALLOWED_INTERPOLATION_METHODS
const names: Record<Setting, string> = {
  未指定: 'Unassigned',
  记录号: 'Record ID',
  '被试 ID': 'Subject ID',
  时点: 'Wave',
  组别: 'Group',
  量表题目: 'Scale item',
  答题时长: 'Duration',
  其他: 'Other',
  称名或等级数据: 'Categorical',
  等距或等比数据: 'Numeric',
  均值插值: 'Mean',
  中位数插值: 'Median',
  最临近点插值法: 'Nearest neighbor',
  拉格朗日插值法: 'Lagrange interpolation',
  等宽: 'Equal width',
  等频: 'Equal frequency',
  聚类分析: 'K-means',
}
export function fieldText(key: Setting, language = getLanguage()) {
  return language === 'en' ? names[key] : key
}

const scales = new Map([
  ['称名', 'Nominal'],
  ['等级', 'Ordinal'],
  ['标度', 'Scale'],
])
export function scaleText(scale: string, language = getLanguage()) {
  return language === 'en' ? (scales.get(scale) ?? scale) : scale
}
