import { createStore, getMany, promisifyRequest } from 'idb-keyval'

// Open the same database as idb-keyval's default store so existing workspaces stay accessible.
const database = createStore('keyval-store', 'keyval')

export const read = (keys: string[]) => getMany<unknown>(keys, database)

export function change(keys: string[], prepare: (values: unknown[]) => Record<string, unknown>) {
  return database('readwrite', (store) => {
    const requests = keys.map((key) => store.get(key))
    const done = promisifyRequest(store.transaction)
    let failure: unknown
    // Queue every write in the final read callback while the transaction is still active.
    requests[requests.length - 1].onsuccess = () => {
      try {
        const writes = prepare(requests.map((request) => request.result))
        for (const [key, value] of Object.entries(writes)) {
          if (value === undefined) store.delete(key)
          else store.put(value, key)
        }
      } catch (error) {
        failure = error
        store.transaction.abort()
      }
    }
    return done.catch((error) => {
      throw failure ?? error
    })
  })
}
