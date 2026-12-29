import { tx, type Translate } from '../locale'

// A saved classification table may use a different language from the current page.
export function posteriorHeader(count: number, tr: Translate = tx) {
  return [
    tr('筛选后行号', 'Filtered row'),
    tr('最可能类别', 'Most likely class'),
    ...Array.from({ length: count }, (_, i) =>
      tr('类别 {0} 后验概率', 'Class {0} posterior probability', i + 1),
    ),
  ].join(',')
}
