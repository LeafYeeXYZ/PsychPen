/**
 * Bytes of a file, including a Node.js Buffer or a view into a larger buffer.
 *
 * 文件的字节数据，可以是 Node.js Buffer 或较大缓冲区中的一段视图。
 */
export type SheetBytes = ArrayBuffer | Uint8Array

/**
 * A sliceable file such as a browser File or Blob.
 *
 * 可分段读取的文件，例如浏览器中的 File 或 Blob。
 */
export interface SheetFile {
  /**
   * Total length in bytes.
   *
   * 文件总字节数。
   */
  readonly size: number
  /**
   * Read the entire file or slice.
   *
   * 读取整个文件或切片。
   */
  arrayBuffer(): Promise<ArrayBuffer>
  /**
   * Select a byte range without reading the rest of the file.
   *
   * 选取指定的字节范围，无需读取其余内容。
   *
   * @param start - First byte offset, starting at zero.
   *
   * 起始字节偏移，从零开始。
   * @param end - Exclusive end offset.
   *
   * 结束偏移，不含该位置。
   */
  slice(start: number, end: number): SheetFile
}

export function asBuffer(source: SheetBytes): ArrayBuffer {
  if (!ArrayBuffer.isView(source)) return source
  const { buffer, byteOffset, byteLength } = source
  // A pooled Node Buffer may expose unrelated data outside the view.
  if (buffer instanceof ArrayBuffer && !byteOffset && byteLength === buffer.byteLength)
    return buffer
  return Uint8Array.from(source).buffer
}
