import { generator } from '../packages/psychpen/src/distributions.ts'
import { exampleText } from '../src/lib/sheet/exampleText.ts'

const average = (a: number[]) => a.reduce((sum, n) => sum + n, 0) / a.length
const score = (z: number) => Math.min(100, Math.max(0, Math.round((65 + 9 * z) * 10) / 10))

/**
 * Simulate classroom data for two groups of 120 across three grades of 80 students each.
 * 生成教学模拟数据，两组各 120 人，三个年级各 80 人。
 */
export function practiceCsv() {
  const random = generator(390)
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())
  const items = (trait: number) =>
    Array.from({ length: 4 }, () =>
      Math.min(5, Math.max(1, Math.round(3 + 0.8 * trait + 0.73 * normal()))),
    )
  const rows = [
    '编号,年级,组别,前测,中测,后测,支持,动机,效能,投入,首次达标,再次达标,评分甲,评分乙,分类甲,分类乙,动机1,动机2,动机3,动机4,效能1,效能2,效能3,效能4',
  ]
  for (let i = 0; i < 240; i++) {
    const group = i % 2,
      grade = i % 3
    const support = normal()
    const motive = 0.5 * support + 0.85 * normal()
    const ability = 0.3 * support + 0.18 * motive + 0.9 * normal()
    const activity =
      0.22 * support + 0.38 * motive + 0.25 * ability + 0.12 * motive * support + 0.75 * normal()
    const base = 0.27 * ability + 0.13 * grade + 0.9 * normal()
    const mid = 0.68 * base + 0.2 * group + 0.2 * activity + 0.72 * normal()
    const end = 0.4 * base + 0.22 * mid + 0.4 * group + 0.23 * activity + 0.73 * normal()
    const a = score(end + 0.37 * normal()),
      b = score(end + 0.44 * normal())
    const m = items(motive),
      e = items(ability)
    rows.push(
      [
        i + 1,
        ['高一', '高二', '高三'][grade],
        group ? '训练组' : '对照组',
        score(base),
        score(mid),
        score(end),
        score(support),
        average(m),
        average(e),
        score(activity),
        Number(base > 0),
        Number(end > 0),
        a,
        b,
        Number(a >= 65),
        Number(b >= 65),
        ...m,
        ...e,
      ].join(','),
    )
  }
  return rows.join('\n') + '\n'
}
if (import.meta.main) {
  const csv = practiceCsv()
  process.stdout.write(process.argv.includes('--en') ? exampleText(csv) : csv)
}
