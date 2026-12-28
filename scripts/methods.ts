import { writeFile } from 'node:fs/promises'

import type { Language } from '../src/lib/locale.ts'
import { menuName } from '../src/lib/menu.ts'
import { statistics, STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods.ts'
import { exampleText } from '../src/lib/sheet/exampleText.ts'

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
        '[User guide](README.md) · [中文](../methods.md)',
        '# Statistical methods and examples',
        'In Data, use the arrow beside **Open example** to select the dataset named below. Use English when opening the example so the column names match. Each entry lists the method ID and the settings used to reproduce the analysis.',
        '**Statistics practice** has 240 simulated records across three grades, two groups and three waves. A pass is 1 and a fail is 0. Motivation and Efficacy each average four items scored from 1 to 5.',
      ]
    : [
        '[统计方法](statistics.md) · [使用手册](README.md) · [English](en/methods.md)',
        '# 统计方法与练习参数',
        '在数据页点击「打开示例数据」右侧的箭头，选择对应示例。下方列出方法编号和复现分析的参数。使用中文打开示例，列名与本页一致。',
        '「统计练习」含 240 行模拟数据，覆盖三个年级、两个组别和三个时点。达标记 1，未达标记 0。动机和效能分别取对应四题的均分，每题 1 至 5 分。',
      ]
  let last = ''
  for (const [id, label] of Object.entries(labels)) {
    const m = statistics[label]
    if (m.group !== last) {
      lines.push('## ' + menuName(m.group, language))
      last = m.group
    }
    const dataset = examples[language][m.sample]
    const params = JSON.stringify(m.parameters)
    lines.push(
      '### ' + menuName(label, language),
      en ? m.enGuide : m.guide,
      (en ? dataset : '[' + dataset + '](../public/' + m.sample + '.csv)') +
        ' · `' +
        id +
        '` · `' +
        (en ? exampleText(params) : params) +
        '`',
    )
  }
  return lines.join('\n\n') + '\n'
}

if (import.meta.main) {
  await writeFile(new URL('../docs/methods.md', import.meta.url), methodIndex())
  await writeFile(new URL('../docs/en/methods.md', import.meta.url), methodIndex('en'))
}
