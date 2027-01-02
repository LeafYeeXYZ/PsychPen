export const ALL_VARS_IDENTIFIER = '__ALL_VARIABLES__'

export const ALLOWED_INTERPOLATION_METHODS = {
  MEAN: '均值插值',
  MEDIAN: '中位数插值',
  NEAREST: '最临近点插值法',
  LAGRANGE: '拉格朗日插值法',
} as const
export type ALLOWED_INTERPOLATION_METHODS =
  (typeof ALLOWED_INTERPOLATION_METHODS)[keyof typeof ALLOWED_INTERPOLATION_METHODS]

export const ALLOWED_DISCRETE_METHODS = {
  EQUAL_WIDTH: '等宽',
  EQUAL_FREQUENCY: '等频',
  CLUSTER: '聚类分析',
} as const
export type ALLOWED_DISCRETE_METHODS =
  (typeof ALLOWED_DISCRETE_METHODS)[keyof typeof ALLOWED_DISCRETE_METHODS]

export type { SheetRow as DataRow } from 'psychpen/sheet'
export type Variable = {
  name: string
  type?: '称名或等级数据' | '等距或等比数据'
  /** Total rows, including missing values. 总行数，含缺失值。 */
  count?: number
  /** Values still missing after imputation. 插值后仍缺失的观测数。 */
  missing?: number
  /** Valid observations, including imputed values. 有效观测数，含插值。 */
  valid?: number
  /** Distinct nonmissing values. 非缺失值的不同取值数。 */
  unique?: number
  min?: number
  max?: number
  mean?: number
  /**
   * Smallest mode. Undefined when two or more observations are all distinct.
   * 众数并列时取最小值。若有多个观测且取值互异，则无众数。
   */
  mode?: number
  /** 25th percentile. 第 25 百分位数。 */
  q1?: number
  /** Median. 中位数。 */
  q2?: number
  /** 75th percentile. 第 75 百分位数。 */
  q3?: number
  /** Sample standard deviation. 样本标准差。 */
  std?: number
  /**
   * Missing-value codes match both numbers and their string representations.
   * 缺失值编码可同时匹配数值及其字符串形式。
   */
  missingValues?: unknown[]
  /** Inclusive range of numeric missing values. 视为缺失的数值区间，含两端。 */
  missingRange?: [number, number]
  reversed?: boolean
  scored?: { scale: string; original?: string; reversed?: boolean }
  /**
   * Imputation runs after missing values are marked. Omit to leave them missing.
   * 先标记缺失值，再插值。未指定方法时保留缺失值。
   */
  missingMethod?: ALLOWED_INTERPOLATION_METHODS
  /** Numeric reference column for interpolation. 插值所用的数值参考列名。 */
  missingRefer?: string
  /** Derived columns cannot generate further columns. 派生列不能再生成子变量。 */
  derived?: true
  /** Reference and column prefix for dummy coding. 虚拟编码的参照组和列名前缀。 */
  dummy?: { reference: string; prefix: string }
  /** Source variable of this indicator column. 此虚拟变量对应的源变量名。 */
  dummySource?: string
  /** Transformations applied to this source column. 对此源列应用的变换。 */
  subVars?: {
    /** Transformations whose output names use English suffixes. 生成列名使用英文后缀的变换。 */
    english?: ('standard' | 'center' | 'discrete')[]
    /** Generate z scores. 生成标准分数。 */
    standard?: boolean
    /** Subtract the column mean. 减去列均值。 */
    center?: boolean
    discrete?: {
      method: ALLOWED_DISCRETE_METHODS
      /** Requested number of bins. 指定的分组数。 */
      groups: number
    }
  }
}
