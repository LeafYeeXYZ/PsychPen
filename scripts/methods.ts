import { writeFile } from 'node:fs/promises'

import type { Language } from '../src/lib/locale.ts'
import { menuName } from '../src/lib/menu.ts'
import { statistics, STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods.ts'
import { exercises } from './methodExamples.ts'

const examples = {
  zh: { practice: '统计练习', mixed: '多层与追踪', profiles: '潜在剖面' },
  en: {
    practice: 'Statistics practice',
    mixed: 'Multilevel and longitudinal data',
    profiles: 'Latent profiles',
  },
}

export function methodIndex(language: Language = 'zh') {
  const en = language === 'en'
  const lines = en
    ? [
        '[User guide](README.md) · [中文](zh-CN/methods.md)',
        '# Statistical methods and examples',
        'In Data, use the arrow beside **Open example** to select the dataset named below. Use English when opening the example so the column names match. Each example gives the variables to select and the question to test.',
        '**Statistics practice** has 240 simulated records across three grades, two groups and three waves. A pass is 1 and a fail is 0. Motivation and Efficacy each average four items scored from 1 to 5.',
      ]
    : [
        '[统计方法](statistics.md) · [使用手册](README.md) · [English](../methods.md)',
        '# 统计方法与示例',
        '在「数据」页点击「打开示例数据」右侧的箭头，选择各例标出的数据集。用中文打开，列名与本页一致。',
        '「统计练习」含 240 行模拟数据，覆盖三个年级、两个组别和三个时点。达标记 1，未达标记 0。动机和效能分别取对应四题的均分，每题 1 至 5 分。',
      ]
  let last = ''
  const cases = new Map(Object.entries(exercises))
  for (const [id, label] of Object.entries(labels)) {
    const m = statistics[label]
    if (m.group !== last) {
      lines.push('## ' + menuName(m.group, language))
      last = m.group
    }
    const dataset = examples[language][m.sample]
    const exercise = cases.get(id)
    if (!exercise) throw new Error('Missing exercise for ' + id)
    lines.push(
      '### ' + menuName(label, language),
      en ? m.enGuide : m.guide,
      en ? '**' + dataset + '.** ' + exercise[1] : '**' + dataset + '**　' + exercise[0],
    )
  }
  return lines.join('\n\n') + '\n'
}

if (import.meta.main) {
  await writeFile(new URL('../docs/zh-CN/methods.md', import.meta.url), methodIndex())
  await writeFile(new URL('../docs/methods.md', import.meta.url), methodIndex('en'))
}
