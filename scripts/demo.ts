import { writeFile } from 'node:fs/promises'

import { generator } from '../packages/psychpen/src/distributions.ts'

const score = (v: number) => Math.max(0, Math.min(100, Math.round((68 + 10 * v) * 10) / 10))

/**
 * Simulate reading data for three groups of 100, with five-point items measuring three constructs.
 * 生成阅读练习模拟数据，分三组，每组 100 人，含测量三个维度的五级评分题项。
 */
export function demoCsv() {
  const random = generator(32117)
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  const item = (v: number) => Math.max(1, Math.min(5, Math.round(3 + 0.8 * v + 0.76 * normal())))
  const rows = [
    '编号,阅读兴趣,自主支持,学习投入,组别,前测,后测,追踪,达标,支持1,支持2,支持3,兴趣1,兴趣2,兴趣3,投入1,投入2,投入3',
  ]
  for (let i = 0; i < 300; i++) {
    const group = i % 3
    const support = normal()
    const interest = 0.43 * support + 0.9 * normal()
    const engagement = 0.12 * support + 0.42 * interest + 0.86 * normal()
    const pre = 0.27 * interest + 0.95 * normal()
    const post = 0.62 * pre + 0.29 * engagement + 0.17 * group + 0.69 * normal()
    const later = 0.28 * pre + 0.48 * post + 0.11 * group + 0.63 * normal()
    rows.push(
      [
        i + 1,
        score(interest),
        score(support),
        score(engagement),
        ['自主阅读', '同伴阅读', '教师导读'][group],
        score(pre),
        score(post),
        score(later),
        Number(score(post) >= 75),
        ...[support, interest, engagement].flatMap((v) => [item(v), item(v), item(v)]),
      ].join(','),
    )
  }
  return rows.join('\n') + '\n'
}

if (import.meta.main)
  await writeFile(new URL('../public/datasets/demo.csv', import.meta.url), demoCsv())
