import { tx, type Translate } from '../locale'

// 分类表可能来自另一种语言的历史分析。
export function posteriorHeader(count: number, tr: Translate = tx) {
  return [
    tr('筛选后行号', 'Filtered row'),
    tr('最可能类别', 'Most likely class'),
    ...Array.from({ length: count }, (_, i) =>
      tr('类别 {0} 后验概率', 'Class {0} posterior probability', i + 1),
    ),
  ].join(',')
}
