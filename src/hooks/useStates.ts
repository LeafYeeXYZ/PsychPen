import type { MessageInstance } from 'antd/es/message/interface'
import type { WebR } from 'webr'
import { create } from 'zustand'

const system = matchMedia('(prefers-color-scheme: dark)')
const colorScheme = document.querySelector<HTMLMetaElement>('meta[name=color-scheme]')
function prefersDark() {
  const mode = colorScheme?.content
  return mode === 'dark' || (mode !== 'light' && system.matches)
}

interface GlobalState {
  getR: () => Promise<WebR>
  titleContent: string
  statResult: string
  setStatResult: (statResult: string) => void
  messageApi: MessageInstance | null
  setMessageApi: (api: MessageInstance) => void
  isDarkMode: boolean
  toggleTheme: () => void
  disabled: boolean
  setDisabled: (disabled: boolean) => void
}

export const useStates = create<GlobalState>()((set, get) => {
  let ready: Promise<WebR> | undefined
  async function initR() {
    set({ titleContent: '正在加载 R 语言模块…' })
    let session: WebR | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const { WebR } = await import('webr')
      const r = new WebR({
        baseUrl: new URL('/_webr/', location.origin).href,
        downloadTimeout: 60_000,
      })
      session = r
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('R 初始化超时')), 120000)
      })
      await Promise.race([r.init(), timeout])
      set({ titleContent: '正在安装 R 依赖包…' })
      await Promise.race([r.installPackages(['jsonlite', 'psych']), timeout])
      await r.evalRVoid('library(jsonlite)\nlibrary(psych)')
      return r
    } catch (cause) {
      ready = undefined
      session?.close()
      throw new Error('R 语言模块加载失败，请检查网络后重试', { cause })
    } finally {
      clearTimeout(timer)
      set({ titleContent: '' })
    }
  }
  return {
    getR: () => (ready ??= initR()),
    titleContent: '',
    statResult: '',
    setStatResult: (statResult) => set({ statResult }),
    messageApi: null,
    setMessageApi: (messageApi) => set({ messageApi }),
    disabled: false,
    setDisabled: (disabled) => set({ disabled }),
    isDarkMode: prefersDark(),
    toggleTheme: () => {
      const dark = !get().isDarkMode
      const mode = dark === system.matches ? null : dark ? 'dark' : 'light'
      if (colorScheme) colorScheme.content = mode ?? 'light dark'
      set({ isDarkMode: dark })
      try {
        if (mode) localStorage.setItem('psychpen-theme', mode)
        else localStorage.removeItem('psychpen-theme')
      } catch {
        /* 禁用站点存储时仅切换当前页面 */
      }
    },
  }
})
system.addEventListener('change', () => useStates.setState({ isDarkMode: prefersDark() }))
