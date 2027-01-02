export function memoryDatabase(storage: Map<string, unknown>) {
  const read = (keys: string[]) => structuredClone(keys.map((key) => storage.get(key)))
  return {
    read: (keys: string[]) => Promise.resolve().then(() => read(keys)),
    change: (keys: string[], prepare: (values: unknown[]) => Record<string, unknown>) =>
      Promise.resolve().then(() => {
        const writes = structuredClone(prepare(read(keys)))
        for (const [key, value] of Object.entries(writes)) {
          if (value === undefined) storage.delete(key)
          else storage.set(key, value)
        }
      }),
  }
}
