import { catalog, STATISTICS_SUB_PAGES_LABELS } from './catalog.ts'
export { STATISTICS_SUB_PAGES_LABELS, STATISTICS_SUB_PAGES_MAP } from './catalog.ts'

interface MethodInfo {
  group: string
  title: string
  enSummary: string
  enShape: string
  summary: string
  aliases: string
  shape: string
  guide: string
  enGuide: string
  sample: 'practice' | 'mixed' | 'profiles'
  parameters: object
}
const labels = STATISTICS_SUB_PAGES_LABELS
const waves = ['前测', '中测', '后测']
const pair = { variables: ['前测', '后测'] }
const groups = { value: '后测', group: '年级' }
const tTest = { alpha: 0.05, alternative: 'two.sided', expect: 0 }
const between = { ...tTest, dataVar: '后测', groupVar: '组别' }
const motivation = ['动机1', '动机2', '动机3', '动机4']
const efficacy = ['效能1', '效能2', '效能3', '效能4']
const path = { x: '支持', m: '动机', y: '投入' }
const bootstrap = { B: 1000, seed: 2026 }

export const statistics: Record<STATISTICS_SUB_PAGES_LABELS, MethodInfo> = {
  [labels.DESCRIPTION]: {
    enGuide:
      'Choose numeric columns or a value and a group column. Select the statistics to report.',
    ...catalog[labels.DESCRIPTION],
    shape: '每列一个数值变量，也可按组描述',
    enShape: 'One or more numeric columns, optionally grouped',
    guide:
      '逐列统计选「被试内变量」，可选多个数值列。分组统计选「被试间变量」，指定一个数值列和一个分组列。选好所需统计量。',
    sample: 'practice',
    parameters: {
      variables: ['动机', '效能', '投入'],
      statistic: ['count', 'mean', 'std', 'min', 'max'],
    },
  },
  [labels.FREQUENCY]: {
    enGuide:
      'Choose a category column. Supply counts for aggregated data. For goodness of fit, select equal proportions or enter expected weights.',
    ...catalog[labels.FREQUENCY],
    shape: '单个分类变量，原始数据或汇总频数',
    enShape: 'One categorical column, with optional counts',
    guide: '选择分类变量，逐行数据留空频数列。可只看频数或按等比例、自定义权重做卡方拟合优度检验。',
    sample: 'practice',
    parameters: { variable: '年级', kind: 'uniform' },
  },
  [labels.CROSS_TAB]: {
    enGuide:
      'Choose row and column categories. Add counts for aggregated data. A 2 × 2 table includes a two-sided Fisher exact test.',
    ...catalog[labels.CROSS_TAB],
    shape: '两列分类变量，可另选频数列',
    enShape: 'Two categorical columns, with optional counts',
    guide: '选行变量和列变量。汇总数据需另选频数列。2 × 2 表自动输出双侧 Fisher 精确检验。',
    sample: 'practice',
    parameters: { row: '组别', column: '再次达标' },
  },
  [labels.MCNEMAR]: {
    enGuide: 'Select two binary measurements of the same people, both coded the same way.',
    ...catalog[labels.MCNEMAR],
    shape: '每人一行，两列二分类结果',
    enShape: 'Two binary measurements per person',
    guide: '选择同一批对象的两列二分类观测，保持编码一致。',
    sample: 'practice',
    parameters: { variables: ['首次达标', '再次达标'] },
  },
  [labels.ONE_SAMPLE_T_TEST]: {
    enGuide:
      'Choose a numeric column with at least two observations. Enter the hypothesized mean, alternative and alpha.',
    ...catalog[labels.ONE_SAMPLE_T_TEST],
    shape: '一列数值和一个检验值',
    enShape: 'One numeric column and a test value',
    guide:
      '选择数值列，输入要比较的均值作为检验值，设置检验方向和显著性水平。至少需要两条有效记录。',
    sample: 'practice',
    parameters: { ...tTest, variable: '前测', expect: 65 },
  },
  [labels.TWO_SAMPLE_T_TEST]: {
    enGuide:
      'Choose a numeric outcome and two groups with at least two values each. Check the subtraction order, hypothesized difference, alternative and alpha.',
    ...catalog[labels.TWO_SAMPLE_T_TEST],
    shape: '两独立组，一列数值与一列组别',
    enShape: 'One numeric outcome and a two-level group',
    guide:
      '选择数值列和分组列。筛选后须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平。',
    sample: 'practice',
    parameters: between,
  },
  [labels.PEER_SAMPLE_T_TEST]: {
    enGuide:
      'Select A and B for the same people. Specify the hypothesized difference A − B, alternative and alpha. Use at least two complete pairs.',
    ...catalog[labels.PEER_SAMPLE_T_TEST],
    shape: '两次测量并列，每人一行',
    enShape: 'Two measurements per person',
    guide:
      '选择同一批被试的两列数值 A 和 B，检验差值 A − B。输入检验值，核对方向和显著性水平。至少需要两对完整记录。',
    sample: 'practice',
    parameters: { ...tTest, variable1: '后测', variable2: '前测' },
  },
  [labels.WELCH_T_TEST]: {
    enGuide:
      'Choose a numeric outcome and two groups with at least two values each. Check the order of subtraction, hypothesized difference, alternative and alpha. Welch allows unequal variances.',
    ...catalog[labels.WELCH_T_TEST],
    shape: '两独立组，一列数值与一列组别',
    enShape: 'One numeric outcome and a two-level group',
    guide:
      '选择数值列和分组列，须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平。Welch 检验不要求两组方差相等。',
    sample: 'practice',
    parameters: between,
  },
  [labels.ONE_WAY_ANOVA]: {
    enGuide:
      'Select a numeric outcome and a factor with two or more groups. Choose any post hoc tests. Unequal group sizes use Tukey–Kramer for Tukey comparisons.',
    ...catalog[labels.ONE_WAY_ANOVA],
    shape: '一个组间因素，一列数值结果',
    enShape: 'One between-subjects factor and a numeric outcome',
    guide:
      '选择数值型因变量和至少有两个有效组别的分组变量。事后检验可留空或多选。样本量不等时使用 Tukey–Kramer。',
    sample: 'practice',
    parameters: { ...groups, method: ['Tukey'] },
  },
  [labels.WELCH_ANOVA]: {
    enGuide:
      'Choose a numeric outcome and group column for Welch’s omnibus test and Games–Howell comparisons.',
    ...catalog[labels.WELCH_ANOVA],
    shape: '一个组间因素，一列数值结果',
    enShape: 'One between-subjects factor and a numeric outcome',
    guide: '选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。',
    sample: 'practice',
    parameters: groups,
  },
  [labels.PEER_ANOVA]: {
    enGuide:
      'Select at least two measurements in order. Use at least two complete rows. Choose optional post hoc tests.',
    ...catalog[labels.PEER_ANOVA],
    shape: '宽表，每人一行，测量按顺序分列',
    enShape: 'One row per person and one column per occasion, in order',
    guide: '按测量顺序选择至少两个配对数值列，可选事后检验。至少需要两行完整测量。',
    sample: 'practice',
    parameters: { value: waves },
  },
  [labels.TWO_WAY_ANOVA]: {
    enGuide:
      'Choose an outcome and two between-subjects factors. Include observations for each combination to estimate main, interaction and simple effects.',
    ...catalog[labels.TWO_WAY_ANOVA],
    shape: '两列组间因素，一列数值结果',
    enShape: 'Two factors and a numeric outcome',
    guide: '选择一个因变量和两个组间因素，确保各组合有观测。查看主效应、交互效应和简单效应。',
    sample: 'practice',
    parameters: { value: '后测', factorA: '年级', factorB: '组别' },
  },
  [labels.MIXED_ANOVA]: {
    enGuide:
      'Use one row per person. Select a group column and at least two measurements in time order.',
    ...catalog[labels.MIXED_ANOVA],
    shape: '宽表，一列组别与多次测量',
    enShape: 'A group column and one column per occasion',
    guide: '选择组别列，再按时间顺序选择至少两列重复测量，每名被试占一行。',
    sample: 'practice',
    parameters: { variables: waves, group: '组别' },
  },
  [labels.ANCOVA]: {
    enGuide:
      'Choose an outcome, group and numeric covariates. Check the group-by-covariate interaction before interpreting adjusted means.',
    ...catalog[labels.ANCOVA],
    shape: '分组、连续结果与数值协变量',
    enShape: 'A group, a continuous outcome and numeric covariates',
    guide: '选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。',
    sample: 'practice',
    parameters: { value: '后测', group: '组别', controls: ['前测'] },
  },
  [labels.MANOVA]: {
    enGuide: 'Choose multiple outcomes and a group. Add covariates for MANCOVA.',
    ...catalog[labels.MANOVA],
    shape: '一列分组与多个连续结果',
    enShape: 'A group and multiple continuous outcomes',
    guide: '多个因变量联合检验，加入协变量时拟合 MANCOVA。',
    sample: 'practice',
    parameters: { variables: ['后测', '投入'], group: '组别' },
  },
  [labels.MANN_WHITNEY]: {
    enGuide: 'Choose a numeric outcome, two groups and a test direction.',
    ...catalog[labels.MANN_WHITNEY],
    shape: '两独立组与一列有序数值',
    enShape: 'A two-level group and an ordinal or numeric outcome',
    guide: '选择一个数值列与一个有两组的分类变量，设定检验方向。',
    sample: 'practice',
    parameters: { value: '后测', group: '组别' },
  },
  [labels.WILCOXON]: {
    enGuide: 'Select two paired columns in subtraction order and specify the alternative.',
    ...catalog[labels.WILCOXON],
    shape: '同一对象的两列数值',
    enShape: 'Two numeric measurements per person',
    guide: '按第一项减第二项的顺序选择两列配对数据，设定检验方向。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.KRUSKAL_WALLIS]: {
    enGuide:
      'Choose a numeric outcome and a factor with at least three groups. Select a correction for pairwise tests.',
    ...catalog[labels.KRUSKAL_WALLIS],
    shape: '至少三组与一列有序数值',
    enShape: 'At least three groups and an ordinal or numeric outcome',
    guide: '选择一个数值列和至少三组的分类变量，设置两两比较校正。',
    sample: 'practice',
    parameters: groups,
  },
  [labels.FRIEDMAN]: {
    enGuide:
      'Select at least three measurements of the same people in order. Choose a correction for pairwise tests.',
    ...catalog[labels.FRIEDMAN],
    shape: '同一对象的三列或更多次测量',
    enShape: 'At least three measurements per person',
    guide: '按顺序选择同一批被试的至少三列测量，设置两两比较校正。',
    sample: 'practice',
    parameters: { variables: waves },
  },
  [labels.SHAPIRO]: {
    enGuide:
      'Select one or more numeric columns, or one with a group column. Use 3–5,000 valid values per test.',
    ...catalog[labels.SHAPIRO],
    shape: '按列或按组，每组 3 至 5000 个有效数值',
    enShape: '3–5,000 valid numbers per variable or group',
    guide: '按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。',
    sample: 'practice',
    parameters: { variables: ['前测', '后测'] },
  },
  [labels.KOLMOGOROV_SMIRNOV_TEST]: {
    enGuide:
      'Select numeric columns or one grouped column. Each test needs at least five observations with variation. The test uses the Lilliefors correction.',
    ...catalog[labels.KOLMOGOROV_SMIRNOV_TEST],
    shape: '按列或按组，至少五个有效数值',
    enShape: 'At least five valid numbers per variable or group',
    guide:
      '选择数值列，或按组检验一列。每列或每组至少需 5 个有效值且有变异。结果采用 Lilliefors 校正。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.KURTOSIS_SKEWNESS]: {
    enGuide:
      'Select numeric columns or one grouped column. Each test needs at least four observations with variation to estimate skewness, excess kurtosis, z and p.',
    ...catalog[labels.KURTOSIS_SKEWNESS],
    shape: '按列或按组，至少四个有效数值',
    enShape: 'At least four valid numbers per variable or group',
    guide:
      '选择数值列，或按组检验一列。每列或每组至少需 4 个有效值且有变异。结果包括超额峰度、偏度及对应的 z 值和 p 值。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.LEVENE_TEST]: {
    enGuide:
      'Choose at least two numeric columns or one outcome by group. Use at least two values per sample. Center on the mean or median.',
    ...catalog[labels.LEVENE_TEST],
    shape: '独立组的数值与组别，或多列独立样本',
    enShape: 'A numeric outcome and a group, or one column per independent sample',
    guide:
      '选择至少两个数值列，或选择一个数值列和一个分组列。每列或每组至少需要两个有效值。选择均值或中位数作为中心，比较方差。',
    sample: 'practice',
    parameters: { dataVar: '后测', groupVar: '组别', center: 'median' },
  },
  [labels.PEARSON_CORRELATION_TEST]: {
    enGuide:
      'Choose at least two numeric columns and set alpha. The matrix uses complete rows across columns. Tests need three rows and intervals need four.',
    ...catalog[labels.PEARSON_CORRELATION_TEST],
    shape: '同一批对象的多列数值',
    enShape: 'Two or more numeric columns for the same participants',
    guide:
      '选择至少两个数值列，设置显著性水平。相关矩阵使用所选列均有值的完整记录。检验至少需要三条完整记录，置信区间至少需要四条。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], alpha: 0.05, correction: 'holm' },
  },
  [labels.SPEARMAN]: {
    enGuide:
      'Select at least two columns with numeric ranks or ordered scores for a correlation matrix and two-sided tests.',
    ...catalog[labels.SPEARMAN],
    shape: '同一批对象的多列有序数值',
    enShape: 'Two or more ordinal or numeric columns',
    guide: '选择至少两列按等级顺序编码的数值，查看相关矩阵和双侧检验。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], correction: 'holm' },
  },
  [labels.PARTIAL_CORRELATION]: {
    enGuide: 'Choose at least two variables to correlate, then separate numeric control variables.',
    ...catalog[labels.PARTIAL_CORRELATION],
    shape: '多列数值与独立的控制变量',
    enShape: 'Numeric variables and separate control variables',
    guide: '选择至少两个相关变量及一组独立的数值控制变量。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], controls: ['前测'] },
  },
  [labels.CORRELATION_DIFFERENCE]: {
    enGuide: 'Select two numeric variables and a group column with two independent groups.',
    ...catalog[labels.CORRELATION_DIFFERENCE],
    shape: '两列数值与两组分类变量',
    enShape: 'Two numeric variables and a two-level group',
    guide: '选择两个数值变量和一个两组分类变量，比较独立组的相关系数。',
    sample: 'practice',
    parameters: { x: '动机', y: '投入', group: '组别' },
  },
  [labels.LOGISTIC]: {
    enGuide:
      'Choose a categorical outcome and predictors. Specify the event for binary outcomes. Ordered categories follow numeric order. Multinomial models use the first observed group as reference.',
    ...catalog[labels.LOGISTIC],
    shape: '分类因变量和预测变量',
    enShape: 'A categorical outcome and predictors',
    guide: '选择分类结果和预测变量。二元可指定事件。有序结果按数字升序，多项以首个有效组为参照。',
    sample: 'practice',
    parameters: { y: '再次达标', x: ['前测', '动机'], event: '1' },
  },
  [labels.ROC]: {
    enGuide:
      'Select a binary outcome and numeric score. Specify the event, direction of positive predictions and an optional threshold.',
    ...catalog[labels.ROC],
    shape: '二分类结果与连续分数',
    enShape: 'A binary outcome and continuous scores',
    guide: '选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。',
    sample: 'practice',
    parameters: { y: '再次达标', score: '中测', event: '1' },
  },
  [labels.ONE_LINEAR_REGRESSION]: {
    enGuide:
      'Select distinct numeric X and Y columns with variation in both. Use at least three complete rows.',
    ...catalog[labels.ONE_LINEAR_REGRESSION],
    shape: '两列数值，区分预测和结果',
    enShape: 'A numeric predictor and outcome',
    guide: '选择不同的数值列作为自变量 X 和因变量 Y。至少需要三条完整记录，且 X 和 Y 都要有变异。',
    sample: 'practice',
    parameters: { independent_var: '前测', dependent_var: '后测' },
  },
  [labels.MULTI_LINEAR_REGRESSION]: {
    enGuide:
      'Select predictors and an outcome. Enter all predictors together, add them in selection order or select a forward, backward or bidirectional search.',
    ...catalog[labels.MULTI_LINEAR_REGRESSION],
    shape: '多列数值预测一个连续结果',
    enShape: 'Multiple numeric predictors and one continuous outcome',
    guide:
      '选择自变量 X 和一个因变量 Y，选好回归方式。标准回归同时纳入所有自变量，序列回归按选择顺序逐个纳入，逐步回归可选向前、向后或双向。',
    sample: 'practice',
    parameters: { x: ['前测', '动机', '效能'], y: '后测', method: 'standard' },
  },
  [labels.BLOCK_REGRESSION]: {
    enGuide:
      'Choose an outcome. Add a block for each set of new predictors and reorder the blocks with the arrows.',
    ...catalog[labels.BLOCK_REGRESSION],
    shape: '按理论顺序分块，多列预测同一结果',
    enShape: 'Predictors grouped in order of entry and one outcome',
    guide: '选择因变量，依次添加区块并指定每步新加入的变量。使用箭头调整区块顺序。',
    sample: 'practice',
    parameters: { blocks: [['前测'], ['动机', '效能']], y: '后测' },
  },
  [labels.SIMPLE_MEDIATOR_TEST]: {
    enGuide:
      'Choose distinct columns for X, mediator M and outcome Y. Use at least four complete rows and 100–100,000 bootstrap draws (default 5,000).',
    ...catalog[labels.SIMPLE_MEDIATOR_TEST],
    shape: '三个不同数值变量 X、M、Y',
    enShape: 'Three distinct numeric columns for X, M and Y',
    guide:
      '用三个不同的数值列分别指定自变量 X、中介变量 M 和因变量 Y。设置 Bootstrap 抽样次数（100 至 100000，默认 5000）。至少需要四条完整记录。',
    sample: 'practice',
    parameters: { ...path, ...bootstrap },
  },
  [labels.MULTIPLE_MEDIATION]: {
    enGuide:
      'Choose X, Y and mediators. For a serial model, select mediators in path order. Add controls or a grouping variable as needed.',
    ...catalog[labels.MULTIPLE_MEDIATION],
    shape: '数值型 X、多个中介与 Y',
    enShape: 'Numeric X, mediators and Y',
    guide: '选择 X、Y 和一个或多个中介变量，链式按选择顺序拟合。可加控制变量和分组变量。',
    sample: 'practice',
    parameters: {
      x: '支持',
      mediators: ['动机', '效能'],
      model: 'parallel',
      y: '投入',
      ...bootstrap,
    },
  },
  [labels.MODERATION]: {
    enGuide:
      'Select X, Y and moderator W. Choose a reference for categorical W or specify original-scale probes for continuous W. Inspect the interaction and Johnson–Neyman intervals.',
    ...catalog[labels.MODERATION],
    shape: '数值型 X、Y，连续或二分类 W',
    enShape: 'Numeric X and Y with a continuous or binary moderator W',
    guide:
      '选择自变量、因变量和调节变量。分类调节可指定参照组，控制变量可选。交互项自动生成。连续 W 可以指定原始量尺探查点，并报告 Johnson–Neyman 区间。',
    sample: 'practice',
    parameters: { x: '动机', w: '支持', y: '投入', kind: 'continuous' },
  },
  [labels.MODERATED_MEDIATION]: {
    enGuide:
      'Choose X, M, Y and continuous or binary W. Select the moderated stage, probes, bootstrap draws and seed. Review the index of moderated mediation and its interval.',
    ...catalog[labels.MODERATED_MEDIATION],
    shape: '数值型 X、M、Y，连续或二分类 W',
    enShape: 'Numeric X, M and Y with a continuous or binary moderator W',
    guide:
      '选择 X、M、Y 和连续或二分类 W。选择第一或第二阶段，设置探查点、Bootstrap 次数和随机种子，检查调节中介指数与区间。',
    sample: 'practice',
    parameters: { ...path, w: '效能', stage: 'first', ...bootstrap },
  },
  [labels.MULTILEVEL_MODEL]: {
    enGuide:
      'Choose a cluster ID and continuous outcome for the null model. Add within- and between-cluster predictors, cluster factors, random slopes or cross-level interactions.',
    ...catalog[labels.MULTILEVEL_MODEL],
    shape: '每行一个一级观测，另列二级单位 ID',
    enShape: 'One level-1 observation per row and a level-2 ID',
    guide:
      '指定二层 ID 和连续因变量即可拟合零模型。可增加组内和组间数值预测、二层分类变量、随机斜率与跨层交互。',
    sample: 'mixed',
    parameters: { cluster: '被试', within: ['投入'], y: '表现' },
  },
  [labels.LINEAR_MIXED_MODEL]: {
    enGuide:
      'Use one row per observation. Select subject ID, numeric time and a continuous outcome. Options include a time-by-group interaction, random slopes and AR(1) errors.',
    ...catalog[labels.LINEAR_MIXED_MODEL],
    shape: '长表，每行一次测量，含 ID、时间和结果',
    enShape: 'One measurement per row with ID, time and outcome',
    guide:
      '长表中每行一次测量。指定被试 ID、数值时间与连续结果。可比较时间与组别交互、设置随机斜率和 AR(1) 残差。',
    sample: 'mixed',
    parameters: { subject: '被试', time: '时间', group: '组别', reference: '对照组', y: '表现' },
  },
  [labels.ICC]: {
    enGuide: 'Use one row per subject and select at least two numeric rating columns.',
    ...catalog[labels.ICC],
    shape: '每行一名对象，每位评分者一列数值',
    enShape: 'One row per subject and one numeric column per rater',
    guide: '选择两列或更多数值评分记录，每行一名对象。',
    sample: 'practice',
    parameters: { variables: ['评分甲', '评分乙'] },
  },
  [labels.KAPPA]: {
    enGuide: 'Select two categorical ratings. Weighted kappa needs ordered numeric codes.',
    ...catalog[labels.KAPPA],
    shape: '每行一名对象，两列分类评分',
    enShape: 'One row per subject and two rating columns',
    guide: '选择两个分类评分列，加权需有序数值编码。',
    sample: 'practice',
    parameters: { variables: ['分类甲', '分类乙'] },
  },
  [labels.ITEM_ANALYSIS]: {
    enGuide:
      'Choose items from one subscale. Set score bounds and mark items that still need reversing.',
    ...catalog[labels.ITEM_ANALYSIS],
    shape: '同一分量表每题一列，统一计分范围',
    enShape: 'One column per item on a common scale',
    guide: '一次选择一个分量表，指定计分上下限和未处理的反向题。',
    sample: 'practice',
    parameters: { variables: motivation, lower: 1, upper: 5 },
  },
  [labels.CORR_RELIABILITY]: {
    enGuide:
      'Select scores from two occasions or parallel forms. Each group needs at least two complete pairs.',
    ...catalog[labels.CORR_RELIABILITY],
    shape: '同一批对象的两列测验分数',
    enShape: 'Two scores per person',
    guide: '选择同一批被试的两次测验得分列或两份复本得分列。可按组分析，每组至少需要两对完整记录。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.HALF_RELIABILITY]: {
    enGuide:
      'Select equal numbers of distinct items for each half. Choose a group column for separate estimates.',
    ...catalog[labels.HALF_RELIABILITY],
    shape: '同一量表等长且不重叠的两组题目',
    enShape: 'Two disjoint sets of equal length from one scale',
    guide: '两半各选相同数量的题目，题目互不重复。可按组估计修正后的分半信度。',
    sample: 'practice',
    parameters: { variablesA: ['动机1', '动机3'], variablesB: ['动机2', '动机4'] },
  },
  [labels.HOMO_RELIABILITY]: {
    enGuide:
      'Select at least two items. Alpha runs by default. Enable omega and specify a factor count if needed. Use one factor for a unidimensional scale.',
    ...catalog[labels.HOMO_RELIABILITY],
    shape: '同一分量表，每题一列',
    enShape: 'One column per item on the same subscale',
    guide:
      '选择至少两道题的得分列，可按组分析。默认只计算 Alpha。如需 Omega，先在「Omega 系数」中选「计算」，按需指定因子数。单维量表可指定 1 个因子。',
    sample: 'practice',
    parameters: { variables: motivation },
  },
  [labels.EFA]: {
    enGuide:
      'Select item columns, item type, extraction and rotation. Leave the factor count blank for parallel analysis or compare candidate models.',
    ...catalog[labels.EFA],
    shape: '同一批对象的至少三列题项',
    enShape: 'At least three items measured on the same participants',
    guide:
      '选择同一量表的数值题目、题目类型、提取方法和旋转方法。因子数留空使用平行分析，可增加候选模型。',
    sample: 'practice',
    parameters: { variables: [...motivation, ...efficacy], factors: 2, seed: 2026 },
  },
  [labels.CFA]: {
    enGuide:
      'Name factors and assign indicators. Choose an estimator and missing-data method. Review CR, AVE and HTMT or test measurement invariance. Scalar invariance permits latent mean comparisons.',
    ...catalog[labels.CFA],
    shape: '按理论因子指定题项，每题一列',
    enShape: 'One column per item, assigned to factors',
    guide:
      '为每个因子命名并指定所属题目，选择估计方法和缺失处理。可查看 CR、AVE、HTMT，比较单因子或做多组测量等价性。强等价模型可比较潜均值。',
    sample: 'practice',
    parameters: {
      factors: [
        { name: 'F1', items: motivation },
        { name: 'F2', items: efficacy },
      ],
    },
  },
  [labels.STRUCTURAL_EQUATION_MODEL]: {
    enGuide:
      'Specify each outcome and its predictors. Add latent variables and indicators as needed. Options include residual correlations, indirect effects, group differences and ML bootstrapping.',
    ...catalog[labels.STRUCTURAL_EQUATION_MODEL],
    shape: '每行一个对象，按方程指定预测和结果',
    enShape: 'One row per person and predictors for each outcome',
    guide:
      '用因变量和预测变量列表指定各条回归方程。可先创建潜变量及其指标，或直接拟合观测变量模型。支持残差相关、间接效应、组间路径差异及 ML 重抽样。',
    sample: 'practice',
    parameters: {
      equations: [
        { outcome: '动机', predictors: ['支持'] },
        { outcome: '投入', predictors: ['动机', '支持'] },
      ],
    },
  },
  [labels.LATENT_PROFILE]: {
    enGuide:
      'Select at least two continuous indicators. Compare class counts using Gaussian mixtures. Inspect class sizes, posterior probabilities, replicated likelihoods and profiles.',
    ...catalog[labels.LATENT_PROFILE],
    shape: '每人一行，至少两列连续指标',
    enShape: 'One row per person and at least two continuous indicators',
    guide:
      '选择至少两项连续指标，比较不同类别数的高斯混合模型。查看类别规模、后验概率、似然重复命中次数和剖面图。',
    sample: 'profiles',
    parameters: { variables: ['动机', '效能'] },
  },
}
