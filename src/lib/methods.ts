/** 键同时用于分析记录与步骤文件，跨版本保留。顺序决定方法菜单和手册分组。 */
export const STATISTICS_SUB_PAGES_LABELS = {
  DESCRIPTION: '描述统计',
  FREQUENCY: '频数与 χ² 拟合优度检验',
  CROSS_TAB: '交叉表与 χ² 独立性检验',
  MCNEMAR: 'McNemar 配对检验',
  ONE_SAMPLE_T_TEST: '单样本T检验',
  TWO_SAMPLE_T_TEST: '独立样本T检验',
  PEER_SAMPLE_T_TEST: '配对样本T检验',
  WELCH_T_TEST: "不等方差T检验 (Welch's T Test)",
  ONE_WAY_ANOVA: '单因素方差分析',
  WELCH_ANOVA: 'Welch 单因素方差分析',
  PEER_ANOVA: '重复测量方差分析',
  TWO_WAY_ANOVA: '两因素方差分析',
  MIXED_ANOVA: '混合设计方差分析',
  ANCOVA: '协方差分析 (ANCOVA)',
  MANOVA: '多元方差分析 (MANOVA)',
  MANN_WHITNEY: 'Mann–Whitney U 检验',
  WILCOXON: 'Wilcoxon 符号秩检验',
  KRUSKAL_WALLIS: 'Kruskal–Wallis H 检验',
  FRIEDMAN: 'Friedman 检验',
  SHAPIRO: 'Shapiro–Wilk 正态性检验',
  KOLMOGOROV_SMIRNOV_TEST: '单样本 KS 检验 (正态分布检验)',
  KURTOSIS_SKEWNESS: '峰度和偏度检验 (正态分布检验)',
  LEVENE_TEST: 'Levene 检验 (方差齐性检验)',
  PEARSON_CORRELATION_TEST: 'Pearson 相关检验',
  SPEARMAN: 'Spearman 等级相关',
  PARTIAL_CORRELATION: '偏相关矩阵',
  CORRELATION_DIFFERENCE: '相关系数差异检验',
  LOGISTIC: 'Logistic 回归',
  ROC: 'ROC 曲线分析',
  ONE_LINEAR_REGRESSION: '一元线性回归',
  MULTI_LINEAR_REGRESSION: '多元线性回归',
  BLOCK_REGRESSION: '分块回归',
  SIMPLE_MEDIATOR_TEST: '简单中介效应检验',
  MULTIPLE_MEDIATION: '多重中介分析',
  MODERATION: '调节效应分析',
  MODERATED_MEDIATION: '有调节的中介分析',
  MULTILEVEL_MODEL: '多层线性模型 (HLM)',
  LINEAR_MIXED_MODEL: '线性混合效应模型 (LMM)',
  ICC: '组内相关系数 (ICC)',
  KAPPA: 'Cohen’s Kappa',
  ITEM_ANALYSIS: '量表项目分析',
  CORR_RELIABILITY: '重测或复本信度',
  HALF_RELIABILITY: '分半信度',
  HOMO_RELIABILITY: '同质性信度',
  EFA: '探索性因素分析 (EFA)',
  CFA: '验证性因素分析 (CFA)',
  STRUCTURAL_EQUATION_MODEL: '路径与结构方程模型 (SEM)',
  LATENT_PROFILE: '潜在剖面分析 (LPA)',
} as const
export type STATISTICS_SUB_PAGES_LABELS =
  (typeof STATISTICS_SUB_PAGES_LABELS)[keyof typeof STATISTICS_SUB_PAGES_LABELS]

interface MethodInfo {
  group: string
  summary: string
  aliases: string
  shape: string
  guide: string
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
    group: '描述与频数',
    summary: '均值、标准差、分位数等',
    aliases: 'descriptive',
    shape: '每列一个数值变量，也可按组描述',
    guide:
      '逐列统计选「被试内变量」，可选多个数值列。分组统计选「被试间变量」，指定一个数值列和一个分组列。选好所需统计量，点击「计算」。',
    sample: 'practice',
    parameters: {
      variables: ['动机', '效能', '投入'],
      statistic: ['count', 'mean', 'std', 'min', 'max'],
    },
  },
  [labels.FREQUENCY]: {
    group: '描述与频数',
    summary: '类别占比与预期分布',
    aliases: 'frequency 卡方 chi square 拟合优度',
    shape: '单个分类变量，原始数据或汇总频数',
    guide: '选择分类变量，逐行数据留空频数列。可只看频数或按等比例、自定义权重做卡方拟合优度检验。',
    sample: 'practice',
    parameters: { variable: '年级', kind: 'uniform' },
  },
  [labels.CROSS_TAB]: {
    group: '描述与频数',
    summary: '列联表、Fisher 精确检验与效应量',
    aliases: '卡方 chi square cramer phi 费舍尔',
    shape: '两列分类变量，可另选频数列',
    guide: '选行变量和列变量。汇总数据需另选频数列。2 × 2 表自动输出双侧 Fisher 精确检验。',
    sample: 'practice',
    parameters: { row: '组别', column: '再次达标' },
  },
  [labels.MCNEMAR]: {
    group: '描述与频数',
    summary: '两次二分类测量的变化',
    aliases: '配对卡方 麦克尼马',
    shape: '每人一行，两列二分类结果',
    guide: '两列为同一批对象的二分类观测，编码需一致。',
    sample: 'practice',
    parameters: { variables: ['首次达标', '再次达标'] },
  },
  [labels.ONE_SAMPLE_T_TEST]: {
    group: 't 检验',
    summary: '将样本均值与指定值比较',
    aliases: 'one sample t test',
    shape: '一列数值和一个检验值',
    guide:
      '选择数值列，输入要比较的均值作为检验值，设置检验方向和显著性水平后点击「计算」。至少需要两条有效记录。',
    sample: 'practice',
    parameters: { ...tTest, variable: '前测', expect: 65 },
  },
  [labels.TWO_SAMPLE_T_TEST]: {
    group: 't 检验',
    summary: '比较两个独立组的均值',
    aliases: 'independent t test',
    shape: '两独立组，一列数值与一列组别',
    guide:
      '选择数值列和分组列。筛选后须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平后点击「计算」。',
    sample: 'practice',
    parameters: between,
  },
  [labels.PEER_SAMPLE_T_TEST]: {
    group: 't 检验',
    summary: '比较同一批被试的两次测量',
    aliases: 'paired t test 前后测',
    shape: '两次测量并列，每人一行',
    guide:
      '选择同一批被试的两列数值 A 和 B，检验差值 A − B。输入检验值，核对方向和显著性水平后点击「计算」。至少需要两对完整记录。',
    sample: 'practice',
    parameters: { ...tTest, variable1: '后测', variable2: '前测' },
  },
  [labels.WELCH_T_TEST]: {
    group: 't 检验',
    summary: '比较方差不等的两个独立组',
    aliases: '独立样本 t 检验',
    shape: '两独立组，一列数值与一列组别',
    guide:
      '选择数值列和分组列，须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平后点击「计算」。Welch 检验不要求两组方差相等。',
    sample: 'practice',
    parameters: between,
  },
  [labels.ONE_WAY_ANOVA]: {
    group: '方差分析',
    summary: '一个组间因素，比较多组均值',
    aliases: 'one way anova Tukey Kramer',
    shape: '一个组间因素，一列数值结果',
    guide:
      '选择数值型因变量和至少有两个有效组别的分组变量，点击「计算」。事后检验可留空或多选。样本量不等时使用 Tukey–Kramer。',
    sample: 'practice',
    parameters: { ...groups, method: ['Tukey'] },
  },
  [labels.WELCH_ANOVA]: {
    group: '方差分析',
    summary: '独立组方差不齐，Games–Howell 比较',
    aliases: 'welch anova 不等方差 多组 games howell',
    shape: '一个组间因素，一列数值结果',
    guide: '选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。',
    sample: 'practice',
    parameters: groups,
  },
  [labels.PEER_ANOVA]: {
    group: '方差分析',
    summary: '同一批被试的多次测量',
    aliases: '重复测量 repeated anova 被试内 Mauchly 球形性 GG HF',
    shape: '宽表，每人一行，测量按顺序分列',
    guide:
      '按测量顺序选择至少两个配对数值列，可选事后检验，点击「计算」。至少需要两名被试在所有测量上都有有效值。',
    sample: 'practice',
    parameters: { value: waves },
  },
  [labels.TWO_WAY_ANOVA]: {
    group: '方差分析',
    summary: '两个组间因素与交互作用',
    aliases: 'two way anova 双因素 析因 简单效应',
    shape: '两列组间因素，一列数值结果',
    guide: '选择一个因变量和两个组间因素，确保各组合有观测。查看主效应、交互效应和简单效应。',
    sample: 'practice',
    parameters: { value: '后测', factorA: '年级', factorB: '组别' },
  },
  [labels.MIXED_ANOVA]: {
    group: '方差分析',
    summary: '组别 × 时间，比较各组变化',
    aliases: 'mixed anova 干预 重复测量 前后测',
    shape: '宽表，一列组别与多次测量',
    guide: '选择组别列，再按时间顺序选择至少两列重复测量，每名被试占一行。',
    sample: 'practice',
    parameters: { variables: waves, group: '组别' },
  },
  [labels.ANCOVA]: {
    group: '协方差与多元',
    summary: '控制前测等协变量后比较均值',
    aliases: 'covariance 调整均值 干预',
    shape: '分组、连续结果与数值协变量',
    guide: '选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。',
    sample: 'practice',
    parameters: { value: '后测', group: '组别', controls: ['前测'] },
  },
  [labels.MANOVA]: {
    group: '协方差与多元',
    summary: '比较多个因变量，可加协变量',
    aliases: 'mancova 多元协方差分析 多变量',
    shape: '一列分组与多个连续结果',
    guide: '多个因变量联合检验，加入协变量时拟合 MANCOVA。',
    sample: 'practice',
    parameters: { variables: ['后测', '投入'], group: '组别' },
  },
  [labels.MANN_WHITNEY]: {
    group: '秩检验',
    summary: '两个独立样本的秩和检验',
    aliases: '两独立 非参数 wilcoxon',
    shape: '两独立组与一列有序数值',
    guide: '选择一个数值列与一个有两组的分类变量，设定检验方向。',
    sample: 'practice',
    parameters: { value: '后测', group: '组别' },
  },
  [labels.WILCOXON]: {
    group: '秩检验',
    summary: '两个配对样本的差值',
    aliases: '两相关 非参数 符号秩',
    shape: '同一对象的两列数值',
    guide: '按第一项减第二项的顺序选择两列配对数据，设定检验方向。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.KRUSKAL_WALLIS]: {
    group: '秩检验',
    summary: '三个及以上独立样本',
    aliases: '多独立 非参数 kw',
    shape: '至少三组与一列有序数值',
    guide: '选择一个数值列和至少三组的分类变量，设置两两比较校正。',
    sample: 'practice',
    parameters: groups,
  },
  [labels.FRIEDMAN]: {
    group: '秩检验',
    summary: '三次及以上配对测量',
    aliases: '多相关 非参数 重复测量',
    shape: '同一对象的三列或更多次测量',
    guide: '按顺序选择同一批被试的至少三列测量，设置两两比较校正。',
    sample: 'practice',
    parameters: { variables: waves },
  },
  [labels.SHAPIRO]: {
    group: '前提检验',
    summary: '按列或按组检验正态性',
    aliases: 'sw shapiro wilk',
    shape: '按列或按组，每组 3 至 5000 个有效数值',
    guide: '按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。',
    sample: 'practice',
    parameters: { variables: ['前测', '后测'] },
  },
  [labels.KOLMOGOROV_SMIRNOV_TEST]: {
    group: '前提检验',
    summary: '使用 Lilliefors 校正',
    aliases: '正态性 Kolmogorov Smirnov',
    shape: '按列或按组，至少五个有效数值',
    guide:
      '选择一个或多个数值列，或按分组变量检验一个数值列，点击「计算」。每列或每组至少需要五个有效值且不能全相同。结果采用 Lilliefors 校正。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.KURTOSIS_SKEWNESS]: {
    group: '前提检验',
    summary: '检验分布的峰度与偏度',
    aliases: '正态性 skewness kurtosis',
    shape: '按列或按组，至少四个有效数值',
    guide:
      '选择一个或多个数值列，或指定数据列和分组列。每列或每组至少需要四个有效值且不能全相同。点击「计算」查看超额峰度、偏度及各自的 z 值和 p 值。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.LEVENE_TEST]: {
    group: '前提检验',
    summary: '按均值或中位数比较方差',
    aliases: '方差齐性',
    shape: '独立组的数值与组别，或多列独立样本',
    guide:
      '选择至少两个数值列，或选择一个数值列和一个分组列。每列或每组至少需要两个有效值。选择均值或中位数作为中心，点击「计算」比较方差。',
    sample: 'practice',
    parameters: { dataVar: '后测', groupVar: '组别', center: 'median' },
  },
  [labels.PEARSON_CORRELATION_TEST]: {
    group: '相关分析',
    summary: '数值变量间的线性关联',
    aliases: '皮尔逊 零阶 积差',
    shape: '同一批对象的多列数值',
    guide:
      '选择至少两个数值列，设置显著性水平后点击「计算」。相关矩阵使用所选列均有值的完整记录。检验至少需要三条完整记录，置信区间至少需要四条。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], alpha: 0.05, correction: 'holm' },
  },
  [labels.SPEARMAN]: {
    group: '相关分析',
    summary: '按秩计算单调关联',
    aliases: '斯皮尔曼 秩相关 非参数',
    shape: '同一批对象的多列有序数值',
    guide: '选择至少两列按等级顺序编码的数值，查看相关矩阵和双侧检验。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], correction: 'holm' },
  },
  [labels.PARTIAL_CORRELATION]: {
    group: '相关分析',
    summary: '控制相同协变量后的 Pearson 相关',
    aliases: 'partial correlation 控制变量',
    shape: '多列数值与独立的控制变量',
    guide: '选择至少两个相关变量及一组独立的数值控制变量。',
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], controls: ['前测'] },
  },
  [labels.CORRELATION_DIFFERENCE]: {
    group: '相关分析',
    summary: '比较两独立组的 Pearson 相关',
    aliases: 'Fisher z 两组相关比较',
    shape: '两列数值与两组分类变量',
    guide: '选择两个数值变量和一个两组分类变量，比较独立组的相关系数。',
    sample: 'practice',
    parameters: { x: '动机', y: '投入', group: '组别' },
  },
  [labels.LOGISTIC]: {
    group: '回归与预测',
    summary: '二元、有序或多项分类结果',
    aliases: '逻辑回归 logit 二分类 多分类 比例优势',
    shape: '分类因变量和预测变量',
    guide: '选择分类结果和预测变量。二元可指定事件。有序结果按数字升序，多项以首个有效组为参照。',
    sample: 'practice',
    parameters: { y: '再次达标', x: ['前测', '动机'], event: '1' },
  },
  [labels.ROC]: {
    group: '回归与预测',
    summary: 'AUC、敏感度、特异度与阈值',
    aliases: '诊断曲线 灵敏度 Youden',
    shape: '二分类结果与连续分数',
    guide: '选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。',
    sample: 'practice',
    parameters: { y: '再次达标', score: '中测', event: '1' },
  },
  [labels.ONE_LINEAR_REGRESSION]: {
    group: '回归与预测',
    summary: '用一个自变量预测结果',
    aliases: 'linear regression',
    shape: '两列数值，区分预测和结果',
    guide:
      '选择不同的数值列作为自变量 X 和因变量 Y，点击「计算」。至少需要三条完整记录，且 X 和 Y 都要有变异。',
    sample: 'practice',
    parameters: { independent_var: '前测', dependent_var: '后测' },
  },
  [labels.MULTI_LINEAR_REGRESSION]: {
    group: '回归与预测',
    summary: '同时、逐个或逐步纳入自变量',
    aliases: 'ols regression 逐步回归 序列回归 HC3 影响点 Cook',
    shape: '多列数值预测一个连续结果',
    guide:
      '选择自变量 X 和一个因变量 Y，选好回归方式后点击「计算」。标准回归同时纳入所有自变量，序列回归按选择顺序逐个纳入，逐步回归可选向前、向后或双向。',
    sample: 'practice',
    parameters: { x: ['前测', '动机', '效能'], y: '后测', method: 'standard' },
  },
  [labels.BLOCK_REGRESSION]: {
    group: '回归与预测',
    summary: '按块纳入自变量，比较 ΔR²',
    aliases: '层次回归 分层回归 hierarchical regression',
    shape: '按理论顺序分块，多列预测同一结果',
    guide: '选择因变量，依次添加区块并指定每步新加入的变量。使用箭头调整区块顺序。',
    sample: 'practice',
    parameters: { blocks: [['前测'], ['动机', '效能']], y: '后测' },
  },
  [labels.SIMPLE_MEDIATOR_TEST]: {
    group: '中介与调节',
    summary: '一个中介变量，Bootstrap 区间',
    aliases: 'simple mediation 中介分析',
    shape: '三个不同数值变量 X、M、Y',
    guide:
      '用三个不同的数值列分别指定自变量 X、中介变量 M 和因变量 Y。设置 Bootstrap 抽样次数（100 至 100000，默认 5000），点击「计算」。至少需要四条完整记录。',
    sample: 'practice',
    parameters: { ...path, ...bootstrap },
  },
  [labels.MULTIPLE_MEDIATION]: {
    group: '中介与调节',
    summary: '并行、链式、协变量与组间差异',
    aliases: '平行中介 串联中介 serial parallel mediation bootstrap 控制变量',
    shape: '数值型 X、多个中介与 Y',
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
    group: '中介与调节',
    summary: '交互图、简单斜率和显著区间',
    aliases: '调节效应 moderation JN Johnson-Neyman 探查点',
    shape: '数值型 X、Y，连续或二分类 W',
    guide:
      '选择自变量、因变量和调节变量。分类调节可指定参照组，控制变量可选。交互项自动生成。连续 W 可以指定原始量尺探查点，并报告 Johnson–Neyman 区间。',
    sample: 'practice',
    parameters: { x: '动机', w: '支持', y: '投入', kind: 'continuous' },
  },
  [labels.MODERATED_MEDIATION]: {
    group: '中介与调节',
    summary: '条件间接效应与调节中介指数',
    aliases: '调节中介 第一阶段 第二阶段 moderated mediation PROCESS 模型7 模型14',
    shape: '数值型 X、M、Y，连续或二分类 W',
    guide:
      '选择 X、M、Y 和连续或二分类 W。选择第一或第二阶段，设置探查点、Bootstrap 次数和随机种子，检查调节中介指数与区间。',
    sample: 'practice',
    parameters: { ...path, w: '效能', stage: 'first', ...bootstrap },
  },
  [labels.MULTILEVEL_MODEL]: {
    group: '多层与追踪',
    summary: '学生、班级等二层嵌套数据',
    aliases:
      'hierarchical linear model multilevel HLM 零模型 随机截距 随机斜率 组均值中心化 跨层交互',
    shape: '每行一个一级观测，另列二级单位 ID',
    guide:
      '指定二层 ID 和连续因变量即可拟合零模型。可增加组内和组间数值预测、二层分类变量、随机斜率与跨层交互。',
    sample: 'mixed',
    parameters: { cluster: '被试', within: ['投入'], y: '表现' },
  },
  [labels.LINEAR_MIXED_MODEL]: {
    group: '多层与追踪',
    summary: '比较长表中不同组的变化轨迹',
    aliases:
      'longitudinal linear mixed model 追踪 日记 重复测量 随机斜率 线性混合模型 时间 序列相关 AR(1)',
    shape: '长表，每行一次测量，含 ID、时间和结果',
    guide:
      '长表中每行一次测量。指定被试 ID、数值时间与连续结果。可比较时间与组别交互、设置随机斜率和 AR(1) 残差。',
    sample: 'mixed',
    parameters: { subject: '被试', time: '时间', group: '组别', reference: '对照组', y: '表现' },
  },
  [labels.ICC]: {
    group: '评分一致性',
    summary: '连续评分的绝对一致性与相对一致性',
    aliases: '评分者信度 组内相关 intraclass',
    shape: '每行一名对象，每位评分者一列数值',
    guide: '选择两列或更多数值评分记录，每行一名对象。',
    sample: 'practice',
    parameters: { variables: ['评分甲', '评分乙'] },
  },
  [labels.KAPPA]: {
    group: '评分一致性',
    summary: '两位评分者的分类一致性',
    aliases: 'κ 评分者 加权 kappa',
    shape: '每行一名对象，两列分类评分',
    guide: '选择两个分类评分列，加权需有序数值编码。',
    sample: 'practice',
    parameters: { variables: ['分类甲', '分类乙'] },
  },
  [labels.ITEM_ANALYSIS]: {
    group: '信度分析',
    summary: '题总相关、删除后 α 与区分度',
    aliases: 'CITC 难度 反向计分 题目分析',
    shape: '同一分量表每题一列，统一计分范围',
    guide: '一次选择一个分量表，指定计分上下限和未处理的反向题。',
    sample: 'practice',
    parameters: { variables: motivation, lower: 1, upper: 5 },
  },
  [labels.CORR_RELIABILITY]: {
    group: '信度分析',
    summary: '比较两次测验或两份复本',
    aliases: '重测信度 复本信度 reliability',
    shape: '同一批对象的两列测验分数',
    guide:
      '选择同一批被试的两次测验得分列或两份复本得分列，点击「计算」。可按组分析，每组至少需要两对完整记录。',
    sample: 'practice',
    parameters: pair,
  },
  [labels.HALF_RELIABILITY]: {
    group: '信度分析',
    summary: '比较两半题目的得分',
    aliases: 'split half reliability',
    shape: '同一量表等长且不重叠的两组题目',
    guide:
      '分别选择前后两半的题目列，两半题数须相等且题目不能重复。可选分组变量，点击「计算」查看修正后的分半信度。',
    sample: 'practice',
    parameters: { variablesA: ['动机1', '动机3'], variablesB: ['动机2', '动机4'] },
  },
  [labels.HOMO_RELIABILITY]: {
    group: '信度分析',
    summary: '内部一致性，α 与 ω 系数',
    aliases: 'cronbach alpha omega reliability',
    shape: '同一分量表，每题一列',
    guide:
      '选择至少两道题的得分列，可按组分析。默认只计算 Alpha。如需 Omega，先在「Omega 系数」中选「计算」，按需指定因子数，再点击表单下方的「计算」。单维量表可指定 1 个因子。',
    sample: 'practice',
    parameters: { variables: motivation },
  },
  [labels.EFA]: {
    group: '因素与结构',
    summary: 'KMO、平行分析、旋转与载荷',
    aliases: '探索性因子分析 Bartlett 碎石图 共同度 效度',
    shape: '同一批对象的至少三列题项',
    guide:
      '选择同一量表的数值题目、题目类型、提取方法和旋转方法。因子数留空使用平行分析，可增加候选模型。',
    sample: 'practice',
    parameters: { variables: [...motivation, ...efficacy], factors: 2, seed: 2026 },
  },
  [labels.CFA]: {
    group: '因素与结构',
    summary: '测量等价性、组合信度与潜均值',
    aliases: '验证性因子分析 lavaan 测量不变性 效度 HTMT CR AVE',
    shape: '按理论因子指定题项，每题一列',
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
    group: '因素与结构',
    summary: '观测或潜变量路径与多组比较',
    aliases: '结构方程 路径分析 潜变量中介 多组 lavaan path analysis structural equation modeling',
    shape: '每行一个对象，按方程指定预测和结果',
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
    group: '因素与结构',
    summary: '从多个连续指标识别不同剖面',
    aliases: 'latent profile analysis 高斯混合 分类 分群 剖面图 后验概率 熵 LPA',
    shape: '每人一行，至少两列连续指标',
    guide:
      '选择至少两项连续指标，比较不同类别数的高斯混合模型。查看类别规模、后验概率、似然重复命中次数和剖面图。',
    sample: 'profiles',
    parameters: { variables: ['动机', '效能'] },
  },
}
export const STATISTICS_SUB_PAGES_MAP: Record<string, STATISTICS_SUB_PAGES_LABELS[]> = {}
for (const label of Object.values(labels)) {
  const { group } = statistics[label]
  const list = (STATISTICS_SUB_PAGES_MAP[group] ??= [])
  list.push(label)
}
