import { create } from 'zustand'

export interface Notice {
  id: number
  kind: 'success' | 'info' | 'error'
  text: string
  seconds: number
}

export const useNotices = create<Notice[]>(() => [])
let sequence = 0

function announce(kind: Notice['kind']) {
  return (text: string, seconds = kind === 'error' ? 6 : 3) => {
    const notice = { id: ++sequence, kind, text, seconds }
    useNotices.setState(
      (items) => [...items.filter((n) => n.text !== text).slice(-2), notice],
      true,
    )
  }
}

export const notify = {
  success: announce('success'),
  info: announce('info'),
  error: announce('error'),
}
