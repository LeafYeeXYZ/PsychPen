import type { acceleratedOrdinal } from 'psychpen/sem'

type Compute = Parameters<typeof acceleratedOrdinal>[1]

async function timed<T>(pending: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      pending,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error('WebGPU timeout')), ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

// One device per analysis Worker. No probing during page load or small jobs.
export async function gpuSession() {
  if (!globalThis.navigator?.gpu) return
  const adapter = await timed(navigator.gpu.requestAdapter(), 1500)
  if (!adapter || adapter.info?.isFallbackAdapter) return
  const device = await timed(adapter.requestDevice(), 1500)
  const programs = new Map<string, GPUComputePipeline>()
  let failed = false
  void device.lost.then(() => {
    failed = true
  })
  device.addEventListener('uncapturederror', () => {
    failed = true
  })
  const compute: Compute = async ({ input, scratch, output, passes, shader, repeat }) => {
    if (failed) throw Error('WebGPU unavailable')
    const buffers: GPUBuffer[] = []
    function allocate(size: number, usage: number) {
      if (size > device.limits.maxStorageBufferBindingSize) throw RangeError('GPU buffer too large')
      const buffer = device.createBuffer({ size, usage })
      buffers.push(buffer)
      return buffer
    }
    let values: ArrayBuffer
    let error: GPUError | null
    device.pushErrorScope('validation')
    device.pushErrorScope('out-of-memory')
    try {
      const U = GPUBufferUsage
      const storage = input.map((data) => {
        const buffer = allocate(data.byteLength, U.STORAGE | U.COPY_DST)
        device.queue.writeBuffer(buffer, 0, data)
        return buffer
      })
      for (const size of scratch) storage.push(allocate(size, U.STORAGE))
      const result = allocate(output, U.STORAGE | U.COPY_SRC)
      storage.push(result)
      const read = allocate(output, U.COPY_DST | U.MAP_READ)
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
          let pipeline = programs.get(key)
          if (!pipeline) {
            module ??= device.createShaderModule({ code: shader })
            pipeline = await timed(
              device.createComputePipelineAsync({
                layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
                compute: { module, entryPoint },
              }),
              5000,
            )
            programs.set(key, pipeline)
          }
          return { pipeline, x, y }
        }),
      )
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setBindGroup(0, group)
      for (let step = 0; step < repeat; step++)
        for (const { pipeline, x, y } of kernels) {
          pass.setPipeline(pipeline)
          pass.dispatchWorkgroups(x, y)
        }
      pass.end()
      encoder.copyBufferToBuffer(result, 0, read, 0, output)
      device.queue.submit([encoder.finish()])
      await timed(read.mapAsync(GPUMapMode.READ), 15000)
      values = read.getMappedRange().slice(0)
      read.unmap()
      if (failed) throw Error('GPU device lost')
    } finally {
      for (const buffer of buffers) buffer.destroy()
      const memory = await device.popErrorScope(),
        validation = await device.popErrorScope()
      error = memory ?? validation
    }
    if (error) throw Error(error.message)
    return values
  }
  return { compute, close: () => device.destroy() }
}

export async function withGpu<T>(gpu: (run: Compute) => Promise<T>, cpu: () => T) {
  try {
    const session = await gpuSession()
    if (session) {
      try {
        return await gpu(session.compute)
      } finally {
        session.close()
      }
    }
  } catch {
    // The Worker retains all inputs. Terminating it also cancels any pending retry.
  }
  return cpu()
}
