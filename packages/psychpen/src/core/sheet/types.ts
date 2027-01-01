/**
 * File extensions accepted by readSheet, without the leading dot.
 *
 * readSheet 支持的文件扩展名，不含开头的点。
 */
export const importFormats = ['xls', 'xlsx', 'csv', 'txt', 'json', 'dta', 'sav', 'parquet'] as const

/**
 * File extensions accepted by writeSheet, without the leading dot.
 *
 * writeSheet 支持的文件扩展名，不含开头的点。
 */
export const exportFormats = ['xlsx', 'csv', 'json'] as const

/**
 * Input format, specified independently of the file name.
 *
 * 输入格式，与文件名分开指定。
 */
export type ImportFormat = (typeof importFormats)[number]

/**
 * Output format for a table of rows.
 *
 * 数据表的输出格式。
 */
export type ExportFormat = (typeof exportFormats)[number]

/**
 * A row ready for analysis. Missing cells are undefined or absent.
 *
 * 可直接用于分析的数据行。缺失单元格记为 undefined 或省略。
 */
export type SheetRow = Record<string, string | number | undefined>

/**
 * Control automatic conversion after decoding.
 *
 * 控制文件解码后的自动转换。
 *
 * @typeParam Raw - Whether to preserve decoded values.
 *
 * 是否保留解码原值。
 */
export interface ReadOptions<Raw extends boolean = boolean> {
  /**
   * Set to true to skip type inference and column-name trimming. Defaults to false.
   *
   * 设为 true 时跳过类型识别和列名修剪。默认为 false。
   */
  raw?: Raw
}

/**
 * SPSS variable metadata. User-defined missing values remain in the rows.
 *
 * SPSS 变量信息。用户定义的缺失值仍保留在数据行中。
 */
export interface SheetField {
  /**
   * Column name, using the long name when available.
   *
   * 列名，有长变量名时优先使用。
   */
  name: string
  /**
   * Variable label.
   *
   * 变量标签。
   */
  label?: string
  /**
   * Measurement level if specified.
   *
   * 文件中指定的测量尺度。
   */
  scale?: 'nominal' | 'ordinal' | 'scale'
  /**
   * Pairs of stored values and display labels.
   *
   * 原始取值与显示标签的对应关系。
   */
  values?: [string | number, string][]
  /**
   * Discrete user-defined missing codes.
   *
   * 用户定义的离散缺失码。
   */
  codes?: (string | number)[]
  /**
   * Inclusive lower and upper bounds of user-defined missing values.
   *
   * 用户定义的缺失区间，包含上下界。
   */
  range?: [number, number]
}

/**
 * A table in file order. Readers apply {@link prepareRows} by default.
 *
 * 按文件顺序排列的数据表。读取时默认按 {@link prepareRows} 的规则整理数据。
 *
 * @typeParam Raw - True for unconverted records, false for analysis-ready rows.
 *
 * true 表示未转换的记录，false 表示可直接分析的数据行。
 */
export interface Sheet<Raw extends boolean = false> {
  /**
   * Converted rows by default, or the original decoded values in raw mode.
   *
   * 默认返回转换后的数据行，原始模式下保留解码原值。
   */
  rows: Raw extends true ? Record<string, unknown>[] : SheetRow[]
  /**
   * Columns in header order for delimited text and Excel, otherwise in order of first appearance.
   *
   * 分隔文本和 Excel 按表头顺序排列，其他格式按列名首次出现的顺序排列。
   */
  cols: {
    /**
     * Key used in each record.
     *
     * 数据行中的列名。
     */
    name: string
  }[]
  /**
   * Column metadata for SAV files, in variable order.
   *
   * SAV 文件的列信息，按变量顺序排列。
   */
  fields?: SheetField[]
}
