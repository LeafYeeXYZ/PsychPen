import type { STATISTICS_SUB_PAGES_LABELS } from '../src/lib/catalog.ts'

type Method = keyof typeof STATISTICS_SUB_PAGES_LABELS

// Each exercise uses the columns and settings in the corresponding built-in example.
export const exercises: Record<Method, [string, string]> = {
  DESCRIPTION: [
    '查看动机、效能、投入的人数、均值、标准差和极值。',
    'Compare the counts, means, SDs and ranges of Motivation, Efficacy and Engagement.',
  ],
  FREQUENCY: [
    '检验三个年级的人数是否符合等比例分布。',
    'Test whether the three Grade categories are equally frequent.',
  ],
  CROSS_TAB: [
    '将组别放在行、再次达标放在列，比较两组的达标率。',
    'Put Group in rows and PassedAgain in columns to compare pass rates.',
  ],
  MCNEMAR: [
    '依次选首次达标、再次达标，比较两次达标率。',
    'Select PassedFirst and PassedAgain to compare pass rates for the same students.',
  ],
  ONE_SAMPLE_T_TEST: [
    '以前测为检验变量，检验值填 65，做双侧检验。',
    'Test the Pretest mean against 65 using a two-sided test.',
  ],
  TWO_SAMPLE_T_TEST: [
    '按组别比较后测均值，假设两组方差相等。',
    'Compare mean Posttest by Group assuming equal variances.',
  ],
  PEER_SAMPLE_T_TEST: [
    '依次选后测、前测，检验平均变化量是否为 0。',
    'Select Posttest followed by Pretest to test the mean change against zero.',
  ],
  WELCH_T_TEST: [
    '按组别比较后测均值，允许两组方差不同。',
    'Compare mean Posttest by Group allowing unequal variances.',
  ],
  ONE_WAY_ANOVA: [
    '按年级比较后测，选 Tukey 做两两比较。',
    'Compare Posttest across Grade and select Tukey for pairwise comparisons.',
  ],
  WELCH_ANOVA: [
    '允许各年级方差不同，比较后测均值。',
    'Compare mean Posttest across Grade allowing unequal variances.',
  ],
  PEER_ANOVA: [
    '依次选择前测、中测、后测，比较三个时点的均值。',
    'Compare the means of Pretest, Midtest and Posttest in that order.',
  ],
  TWO_WAY_ANOVA: [
    '以后测为因变量，年级、组别为两个因素。',
    'Use Posttest as the outcome and Grade and Group as factors.',
  ],
  MIXED_ANOVA: [
    '按组别比较前测、中测、后测的变化，查看时间与组别的交互效应。',
    'Compare Pretest, Midtest and Posttest by Group and inspect the time-by-group interaction.',
  ],
  ANCOVA: [
    '控制前测后，比较两组的后测调整均值。',
    'Compare adjusted Posttest means by Group with Pretest as the covariate.',
  ],
  MANOVA: ['按组别同时比较后测和投入。', 'Compare Posttest and Engagement jointly across Group.'],
  MANN_WHITNEY: ['按组别比较后测的秩。', 'Compare Posttest ranks by Group.'],
  WILCOXON: [
    '将前测与后测配对，查看差值的符号秩。',
    'Pair Pretest and Posttest and examine the signed ranks of the differences.',
  ],
  KRUSKAL_WALLIS: [
    '比较三个年级的后测秩次。',
    'Compare Posttest ranks across the three Grade categories.',
  ],
  FRIEDMAN: [
    '比较同一批学生在前测、中测和后测的秩次。',
    'Compare the within-student ranks of Pretest, Midtest and Posttest.',
  ],
  SHAPIRO: [
    '分别检查前测和后测是否偏离正态分布。',
    'Check Pretest and Posttest separately for departures from normality.',
  ],
  KOLMOGOROV_SMIRNOV_TEST: [
    '分别检验前测和后测的分布，查看 Lilliefors 校正结果。',
    'Inspect the Lilliefors results for Pretest and Posttest.',
  ],
  KURTOSIS_SKEWNESS: [
    '比较前测、后测的偏度和峰度。',
    'Compare skewness and kurtosis for Pretest and Posttest.',
  ],
  LEVENE_TEST: [
    '以各组中位数为中心，检验两组后测的方差是否相等。',
    'Test equal Posttest variances across Group using group medians.',
  ],
  PEARSON_CORRELATION_TEST: [
    '计算动机、效能和投入的线性相关，用 Holm 法校正。',
    'Correlate Motivation, Efficacy and Engagement and apply the Holm correction.',
  ],
  SPEARMAN: [
    '计算动机、效能和投入的秩相关，用 Holm 法校正。',
    'Compute rank correlations for Motivation, Efficacy and Engagement with Holm correction.',
  ],
  PARTIAL_CORRELATION: [
    '控制前测后，查看动机、效能和投入的偏相关。',
    'Control for Pretest and inspect partial correlations of Motivation, Efficacy and Engagement.',
  ],
  CORRELATION_DIFFERENCE: [
    '按组别比较动机与投入的相关系数。',
    'Compare the Motivation–Engagement correlation across Group.',
  ],
  LOGISTIC: [
    '用前测和动机预测再次达标，事件取 1。',
    'Predict PassedAgain from Pretest and Motivation with 1 as the event.',
  ],
  ROC: [
    '用中测区分再次达标与未达标，事件取 1。',
    'Use Midtest to distinguish PassedAgain cases, with 1 as the event.',
  ],
  ONE_LINEAR_REGRESSION: ['用前测预测后测。', 'Predict Posttest from Pretest.'],
  MULTI_LINEAR_REGRESSION: [
    '同时纳入前测、动机和效能，预测后测。',
    'Enter Pretest, Motivation and Efficacy together to predict Posttest.',
  ],
  BLOCK_REGRESSION: [
    '预测后测时先纳入前测，再加入动机和效能，查看 R² 增量。',
    'Predict Posttest from Pretest, then add Motivation and Efficacy and inspect the change in R².',
  ],
  SIMPLE_MEDIATOR_TEST: [
    '检验支持经动机到投入的间接效应。重抽样 1,000 次，种子设为 2026。',
    'Test the indirect effect of Support on Engagement through Motivation with 1,000 resamples and seed 2026.',
  ],
  MULTIPLE_MEDIATION: [
    '以动机和效能为平行中介，分析支持与投入的关系。重抽样 1,000 次，种子为 2026。',
    'Use Motivation and Efficacy as parallel mediators between Support and Engagement, with 1,000 resamples and seed 2026.',
  ],
  MODERATION: [
    '用动机预测投入，考察不同支持水平下的斜率。',
    'Predict Engagement from Motivation and compare slopes at different levels of Support.',
  ],
  MODERATED_MEDIATION: [
    '在支持经动机到投入的模型中，用效能调节第一段路径。重抽样 1,000 次，种子为 2026。',
    'Let Efficacy moderate the Support–Motivation path in the mediation model for Engagement. Use 1,000 resamples and seed 2026.',
  ],
  MULTILEVEL_MODEL: [
    '按被试分组，用组内的投入预测表现。',
    'Group observations by Subject and predict Performance from within-person Engagement.',
  ],
  LINEAR_MIXED_MODEL: [
    '按被试和时间建模，以对照组为参照，比较两组表现的变化。',
    'Model Performance by Subject, Time and Group with Control as the reference group.',
  ],
  ICC: ['比较评分甲与评分乙的评分一致性。', 'Compare the ratings of RaterA and RaterB.'],
  KAPPA: ['比较分类甲与分类乙的一致性。', 'Assess agreement between ClassA and ClassB.'],
  ITEM_ANALYSIS: [
    '选择动机 1 至 4 题，设置每题最低 1 分、最高 5 分。',
    'Use Motivation1 through Motivation4 with scores ranging from 1 to 5.',
  ],
  CORR_RELIABILITY: [
    '依次选择前测和后测，查看两次得分的相关。',
    'Select Pretest and Posttest to estimate the correlation between occasions.',
  ],
  HALF_RELIABILITY: [
    '动机 1、3 题为一半，2、4 题为另一半。',
    'Put Motivation1 and Motivation3 in one half and Motivation2 and Motivation4 in the other.',
  ],
  HOMO_RELIABILITY: [
    '检查动机 1 至 4 题的内部一致性。',
    'Check internal consistency for Motivation1 through Motivation4.',
  ],
  EFA: [
    '选择动机和效能各 4 题，提取两个因素，种子设为 2026。',
    'Extract two factors from the four Motivation and four Efficacy items with seed 2026.',
  ],
  CFA: [
    '将动机 1 至 4 题划入 F1，效能 1 至 4 题划入 F2。',
    'Assign Motivation1–Motivation4 to F1 and Efficacy1–Efficacy4 to F2.',
  ],
  STRUCTURAL_EQUATION_MODEL: [
    '用支持预测动机，再用动机和支持共同预测投入。',
    'Predict Motivation from Support, then Engagement from Motivation and Support.',
  ],
  LATENT_PROFILE: [
    '用动机和效能区分个体剖面。',
    'Use Motivation and Efficacy as profile indicators.',
  ],
}
