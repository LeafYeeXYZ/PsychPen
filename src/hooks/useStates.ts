import { create } from 'zustand'

const system = matchMedia('(prefers-color-scheme: dark)')
const colorScheme = document.querySelector<HTMLMetaElement>('meta[name=color-scheme]')
function prefersDark() {
  const mode = colorScheme?.content
  return mode === 'dark' || (mode !== 'light' && system.matches)
}

interface GlobalState {
  isDarkMode: boolean
  toggleTheme: () => void
  disabled: boolean
  setDisabled: (disabled: boolean) => void
}

export const useStates = create<GlobalState>()((set, get) => {
  return {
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
        // Keep the theme in memory when site storage is unavailable.
      }
    },
  }
})
const update = () => useStates.setState({ isDarkMode: prefersDark() })
export function watchTheme() {
  system.addEventListener('change', update)
  return () => system.removeEventListener('change', update)
}
