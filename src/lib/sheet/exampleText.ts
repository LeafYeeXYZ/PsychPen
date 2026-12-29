// Translate built-in examples only. Uploaded and saved data must retain their names and values.
const names = new Map(
  Object.entries({
    中测: 'Midtest',
    再次达标: 'PassedAgain',
    写作练习: 'Writing practice',
    分类乙: 'ClassB',
    分类甲: 'ClassA',
    前测: 'Pretest',
    动机: 'Motivation',
    同伴阅读: 'Peer reading',
    后测: 'Posttest',
    基础: 'Baseline',
    学习与练习: 'Study and practice',
    学习投入: 'StudyEngagement',
    对照: 'Control',
    对照组: 'Control',
    小组学习: 'Group study',
    小组讨论: 'Small group discussion',
    干预: 'Intervention',
    年级: 'Grade',
    投入: 'Engagement',
    支持: 'Support',
    效能: 'Efficacy',
    教师导读: 'Guided reading',
    时点: 'Wave',
    时间: 'Time',
    活动: 'Activity',
    组别: 'Group',
    编号: 'ID',
    自主支持: 'AutonomySupport',
    自主阅读: 'Independent reading',
    表现: 'Performance',
    被试: 'Subject',
    训练组: 'Training',
    记录: 'Record',
    评分乙: 'RaterB',
    评分甲: 'RaterA',
    课堂讨论: 'Class discussion',
    达标: 'Passed',
    追踪: 'FollowUp',
    阅读与写作: 'Reading and writing',
    阅读与讨论: 'Reading and discussion',
    阅读兴趣: 'ReadingInterest',
    首次达标: 'PassedFirst',
    高一: 'Grade 10',
    高三: 'Grade 12',
    高二: 'Grade 11',
    兴趣: 'Interest',
  }),
)
export function exampleText(value: string) {
  return value.replace(/\p{Script=Han}+/gu, (word) => names.get(word) ?? word)
}

export function englishExample(rows: Record<string, unknown>[]) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        exampleText(key),
        typeof value === 'string' ? exampleText(value) : value,
      ]),
    ),
  )
}
