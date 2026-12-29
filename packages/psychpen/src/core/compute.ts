// Each dispatch uses the same storage bindings. The host owns device lifetimes.
/** @inline */
export type Compute = (job: {
  shader: string
  input: ArrayBufferView<ArrayBuffer>[]
  scratch: number[]
  output: number
  passes: [string, number, number][]
  repeat: number
}) => Promise<ArrayBuffer>
