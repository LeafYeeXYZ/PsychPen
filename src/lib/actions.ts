import { flushSync } from 'react-dom'

import { tx } from './locale'

function action(task: () => Promise<void>) {
  void task().catch((error) => console.error(tx('操作失败', 'Action failed'), error))
}

export function submit<T>(
  setDisabled: (value: boolean) => void,
  handle: (values: T) => Promise<void>,
  values: T,
) {
  action(async () => {
    flushSync(() => setDisabled(true))
    try {
      await handle(values)
    } finally {
      setDisabled(false)
    }
  })
}
