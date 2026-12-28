import { useSyncExternalStore } from 'react'

import { getLanguage, subscribeLanguage, translators } from '../lib/locale'

export function useLanguage() {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage)
}

export function useText() {
  return translators[useLanguage()]
}
