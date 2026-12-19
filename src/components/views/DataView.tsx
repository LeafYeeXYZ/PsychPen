import { lazy } from 'react'

import { useData } from '../../hooks/useData'
import { ImportData } from '../data/ImportData'

const PreviewData = lazy(() =>
  import('../data/PreviewData').then((m) => ({ default: m.PreviewData })),
)

export function DataViewElement() {
  const loaded = useData((s) => Boolean(s.data))
  return loaded ? <PreviewData /> : <ImportData />
}
