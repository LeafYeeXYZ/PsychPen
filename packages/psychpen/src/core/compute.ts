// Each dispatch uses the same storage bindings. The host owns device lifetimes.
/**
 * Run the requested WebGPU passes and return the contents of the output buffer.
 *
 * 执行指定的 WebGPU 计算步骤，返回输出缓冲区的内容。
 *
 * @inline
 */
export type Compute = (job: {
  /**
   * WGSL source shared by the compute passes.
   *
   * 各计算步骤共用的 WGSL 着色器源码。
   */
  shader: string
  /**
   * Read-only input buffers in binding order.
   *
   * 按绑定顺序排列的只读输入缓冲区。
   */
  input: ArrayBufferView<ArrayBuffer>[]
  /**
   * Sizes in bytes of temporary buffers bound after the inputs.
   *
   * 各临时缓冲区的字节数，绑定顺序在输入缓冲区之后。
   */
  scratch: number[]
  /**
   * Size in bytes of the final buffer to read back.
   *
   * 最终要读回的输出缓冲区的字节数。
   */
  output: number
  /**
   * Entry point and workgroup counts along the x and y axes for each dispatch.
   *
   * 每次调度的入口函数名和 x、y 方向的工作组数。
   */
  passes: [string, number, number][]
  /**
   * Number of times to run the full sequence of passes.
   *
   * 整组计算步骤的执行次数。
   */
  repeat: number
}) => Promise<ArrayBuffer>
