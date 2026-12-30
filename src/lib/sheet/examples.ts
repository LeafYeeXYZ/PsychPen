function example(
  rows: number,
  columns: number,
  label: string,
  enLabel: string,
  hint: string,
  enHint: string,
) {
  return { rows, columns, label, enLabel, hint, enHint }
}

const simulated = {
  demo: example(
    300,
    18,
    '综合示例',
    'Reading and learning',
    '三组学生的阅读与学习表现，含九道量表题',
    'Reading and learning in three groups, with nine scale items',
  ),
  mixed: example(
    169,
    6,
    '多层与追踪',
    'Multilevel and longitudinal data',
    '36 名被试在多个时点的投入与表现',
    'Engagement and performance over time for 36 participants',
  ),
  profiles: example(
    180,
    4,
    '潜在剖面',
    'Latent profiles',
    '学习动机、自我效能与活动类型',
    'Motivation, self-efficacy and activity type',
  ),
  questionnaire: example(
    12,
    8,
    '量表计分与追踪',
    'Scoring and follow-up',
    '6 名被试的作答，含缺失、越界和重复时点',
    'Six participants with missing, out-of-range and duplicate responses',
  ),
}

const datasets = {
  bfi: example(
    2800,
    28,
    '大五人格量表',
    'Big Five personality',
    '五个人格维度的 25 道题及人口学信息',
    '25 personality items and demographic information',
  ),
  BIG5: example(
    19719,
    57,
    '大五人格在线测验',
    'Online Big Five test',
    '50 道 IPIP 题，0 表示漏答',
    '50 IPIP items, with 0 for skipped responses',
  ),
  HS1939: example(
    301,
    15,
    '认知能力测验',
    'Cognitive abilities',
    '两所学校学生的视觉、言语和速度测验成绩',
    'Visual, verbal and speed tests at two schools',
  ),
  'sat.act': example(
    700,
    6,
    '大学入学考试',
    'College admission tests',
    '自报的 SAT 语文、数学和 ACT 成绩',
    'Self-reported SAT verbal, SAT math and ACT scores',
  ),
  MathAchieve: example(
    7185,
    6,
    '数学成绩',
    'Math achievement',
    '160 所学校学生的数学成绩与社会经济地位',
    'Math scores and socioeconomic status across 160 schools',
  ),
  Vocab: example(
    30351,
    4,
    '教育与词汇',
    'Education and vocabulary',
    '美国综合社会调查中的受教育年限与词汇成绩',
    'Years of education and vocabulary scores in the US General Social Survey',
  ),
  VocabGrowth: example(
    64,
    4,
    '词汇发展',
    'Vocabulary growth',
    '八至十一年级的四次词汇测验成绩',
    'Vocabulary scores from grades 8 to 11',
  ),
  WordMemory: example(
    40,
    4,
    '词语记忆',
    'Word memory',
    '不同词频和抽象程度下的回忆率',
    'Recall by word frequency and concreteness',
  ),
  Friendly: example(
    30,
    2,
    '词语呈现与回忆',
    'Word presentation and recall',
    '三种呈现条件下正确回忆的词数',
    'Words recalled correctly under three presentation conditions',
  ),
  NeuroCog: example(
    242,
    10,
    '神经认知表现',
    'Neurocognitive performance',
    '三组被试在七个认知领域的表现',
    'Seven cognitive domains across three groups',
  ),
  sleepstudy: example(
    180,
    3,
    '睡眠与反应时',
    'Sleep and reaction time',
    '18 名被试连续 10 天的反应时',
    'Daily reaction times for 18 participants over 10 days',
  ),
  sleep_disorder_df: example(
    82,
    3,
    '入睡潜伏期',
    'Sleep latency',
    '人工、自动和半自动三种评分结果',
    'Manual, automated and semi-automated ratings',
  ),
  ADHD_df: example(
    355,
    19,
    '注意缺陷与多动',
    'ADHD symptoms',
    '儿童在 18 道二分类题上的作答与分组',
    'Group membership and responses to 18 binary items',
  ),
  AddHealth: example(
    4344,
    3,
    '青少年情绪',
    'Adolescent mood',
    '七至十二年级学生的抑郁与焦虑指标',
    'Depression and anxiety measures in grades 7 to 12',
  ),
  'small.msq': example(
    200,
    14,
    '情绪状态问卷',
    'Mood state questionnaire',
    '紧张、放松、疲倦等情绪状态的自评',
    'Self-ratings of nervousness, relaxation, fatigue and other states',
  ),
  StressAnxiety: example(
    166,
    2,
    '压力与焦虑',
    'Stress and anxiety',
    '经转换的压力与焦虑得分',
    'Transformed stress and anxiety scores',
  ),
  anorexia: example(
    72,
    3,
    '神经性厌食症',
    'Anorexia treatment',
    '三个组在治疗前后的体重',
    'Weight before and after treatment in three groups',
  ),
  schizophrenia2: example(
    220,
    4,
    '思维障碍追踪',
    'Thought disorder follow-up',
    '44 名被试在不同月份的思维障碍记录',
    'Repeated assessments of thought disorder in 44 participants',
  ),
  VerbAgg: example(
    7584,
    9,
    '言语攻击',
    'Verbal aggression',
    '特质愤怒得分与不同情境下的作答',
    'Trait anger and responses to different situations',
  ),
  Garcia: example(
    129,
    6,
    '抗议与社会评价',
    'Protest and social judgments',
    '性别歧视知觉、抗议行为、恰当性与好感度',
    'Perceived sexism, protest, appropriateness and liking',
  ),
  MockJury: example(
    114,
    17,
    '模拟陪审团',
    'Mock jury',
    '被告外貌、案件类型与建议刑期',
    'Defendant appearance, crime type and recommended sentence',
  ),
  SexualFun: example(
    16,
    3,
    '夫妻满意度评价',
    'Couples’ ratings',
    '91 对夫妻对性生活乐趣的四级评价频数表',
    'Four-level frequency table of sexual enjoyment for 91 couples',
  ),
}

export const examples = { ...simulated, ...datasets }
export type Example = keyof typeof examples
function names(group: Partial<typeof examples>) {
  return Object.keys(group).filter((name): name is Example => Object.hasOwn(examples, name))
}
export const simulatedExamples = names(simulated)
export const publicExamples = names(datasets)
export const exampleNames = [...simulatedExamples, ...publicExamples]
export function isPublicExample(key: Example) {
  return Object.hasOwn(datasets, key)
}
