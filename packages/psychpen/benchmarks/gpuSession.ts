import type { Compute } from '../src/core/compute'

// Benchmark rounds share compiled pipelines and must fail if the hardware adapter is lost.
export async function gpuSession() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info.isFallbackAdapter) throw Error('No hardware WebGPU adapter')
  const device = await adapter.requestDevice()
  const pipelines = new Map<string, GPUComputePipeline>()
  let failure: string | undefined
  void device.lost.then(({ message }) => {
    failure = message || 'GPU device lost'
  })
  device.addEventListener('uncapturederror', (event) => {
    failure = event.error.message
  })

  const compute: Compute = async ({ shader, input, scratch, output, passes, repeat }) => {
    if (failure) throw Error(failure)
    const buffers: GPUBuffer[] = []
    function allocate(size: number, usage: number) {
      if (size > device.limits.maxStorageBufferBindingSize) throw RangeError('GPU buffer too large')
      const buffer = device.createBuffer({ size, usage })
      buffers.push(buffer)
      return buffer
    }

    device.pushErrorScope('validation')
    device.pushErrorScope('out-of-memory')
    let values: ArrayBuffer
    let error: GPUError | null
    try {
      const flags = GPUBufferUsage
      const storage = input.map((column) => {
        const buffer = allocate(column.byteLength, flags.STORAGE | flags.COPY_DST)
        device.queue.writeBuffer(buffer, 0, column)
        return buffer
      })
      for (const size of scratch) storage.push(allocate(size, flags.STORAGE))
      const result = allocate(output, flags.STORAGE | flags.COPY_SRC)
      storage.push(result)
      const readback = allocate(output, flags.COPY_DST | flags.MAP_READ)

      // The profile kernels share a group even when an individual pass omits a binding.
      const layout = device.createBindGroupLayout({
        entries: storage.map((_, binding) => ({
          binding,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: binding < input.length ? 'read-only-storage' : 'storage' },
        })),
      })
      const group = device.createBindGroup({
        layout,
        entries: storage.map((buffer, binding) => ({ binding, resource: { buffer } })),
      })
      let module: GPUShaderModule | undefined
      const kernels = await Promise.all(
        passes.map(async ([entryPoint, x, y]) => {
          const key = shader + entryPoint
          let pipeline = pipelines.get(key)
          if (!pipeline) {
            module ??= device.createShaderModule({ code: shader })
            pipeline = await device.createComputePipelineAsync({
              layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
              compute: { module, entryPoint },
            })
            pipelines.set(key, pipeline)
          }
          return { pipeline, x, y }
        }),
      )
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setBindGroup(0, group)
      for (let i = 0; i < repeat; i++)
        for (const { pipeline, x, y } of kernels) {
          pass.setPipeline(pipeline)
          pass.dispatchWorkgroups(x, y)
        }
      pass.end()
      encoder.copyBufferToBuffer(result, 0, readback, 0, output)
      device.queue.submit([encoder.finish()])
      await readback.mapAsync(GPUMapMode.READ)
      values = readback.getMappedRange().slice(0)
      readback.unmap()
    } finally {
      for (const buffer of buffers) buffer.destroy()
      const memory = await device.popErrorScope()
      const validation = await device.popErrorScope()
      error = memory ?? validation
    }
    if (error) throw Error(error.message)
    if (failure) throw Error(failure)
    return values
  }
  return { compute, close: () => device.destroy() }
}
