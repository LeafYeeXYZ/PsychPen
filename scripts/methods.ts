import { writeFile } from 'node:fs/promises'

import { engines, statistics, STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods.ts'

const data = { practice: '统计练习', mixed: '多层与追踪', profiles: '潜在剖面' }

export function methodIndex() {
  const methods = Object.entries(labels)
  const lines = [
    '[统计方法](statistics.md) · [使用手册](README.md)',
    '# 统计方法与练习参数',
    '在数据页打开「选择示例数据」，按下列数据集和变量练习。统计练习是 240 行模拟数据，包含三个年级、两个组别、三个测量时间点和两组自评题。练习仅用来了解操作，不能作为真实研究证据。达标以 1 表示，0 表示未达标。量表题的取值为 1 至 5，动机和效能分别是对应四题的均分。',
    '下列 ' +
      methods.length +
      ' 项按菜单顺序排列。各项给出使用场景、数据形态、计算方式、分析记录中的稳定编号和助手工具参数。参数中的变量名与示例表头对应。自助法次数供练习，正式研究要根据估计精度决定。涉及 webR 的计算见[数据保存与隐私](data.md#数据保存和隐私)。',
  ]
  let last = ''
  for (const [id, label] of methods) {
    const m = statistics[label]
    if (m.group !== last) {
      lines.push('## ' + m.group)
      last = m.group
    }
    lines.push(
      '### ' + label,
      m.summary + '。' + m.shape + '。' + engines[m.engine] + '。',
      '`' +
        id +
        '` · [' +
        data[m.sample] +
        '](../public/' +
        m.sample +
        '.csv) · `' +
        JSON.stringify(m.parameters) +
        '`',
    )
  }
  return lines.join('\n\n') + '\n'
}

if (import.meta.main) await writeFile(new URL('../docs/methods.md', import.meta.url), methodIndex())
