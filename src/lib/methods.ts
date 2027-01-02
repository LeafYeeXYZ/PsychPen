import { catalog, STATISTICS_SUB_PAGES_LABELS } from './catalog.ts'
export { STATISTICS_SUB_PAGES_LABELS }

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
}
const labels = STATISTICS_SUB_PAGES_LABELS
export const statistics: Record<STATISTICS_SUB_PAGES_LABELS, MethodInfo> = {
  [labels.DESCRIPTION]: {
    enGuide:
      'Choose numeric columns or a value and a group column. Select the statistics to report.',
    ...catalog[labels.DESCRIPTION],
    shape: '每列一个数值变量，也可按组描述',
    enShape: 'One or more numeric columns, optionally grouped',
    guide:
      '逐列统计选「被试内变量」，可选多个数值列。分组统计选「被试间变量」，指定一个数值列和一个分组列。选好所需统计量。',
  },
  [labels.FREQUENCY]: {
    enGuide:
      'Choose a category column. Supply counts for aggregated data. For goodness of fit, select equal proportions or enter expected weights.',
    ...catalog[labels.FREQUENCY],
    shape: '单个分类变量，原始数据或汇总频数',
    enShape: 'One categorical column, with optional counts',
    guide: '选择分类变量，逐行数据留空频数列。可只看频数或按等比例、自定义权重做卡方拟合优度检验。',
  },
  [labels.BINOMIAL]: {
    ...catalog[labels.BINOMIAL],
    shape: '一个二分类变量，可另选频数列',
    enShape: 'One binary variable with optional counts',
    guide: '选择二分类变量，指定目标事件和假设比例。汇总数据另选频数列。',
    enGuide:
      'Choose a binary column, the target event and the null proportion. Add a count column for aggregated data.',
  },
  [labels.TWO_PROPORTIONS]: {
    ...catalog[labels.TWO_PROPORTIONS],
    shape: '二分类结果和两个独立组，可指定频数',
    enShape: 'A binary outcome and two groups, with optional counts',
    guide: '选二分类结果、目标事件和分组列。比例差按第一组减第二组计算。',
    enGuide:
      'Select the outcome, target event and group. The difference is the first rate minus the second.',
  },
  [labels.SIGNAL_DETECTION]: {
    ...catalog[labels.SIGNAL_DETECTION],
    shape: '刺激和反应各一列，可另选频数列',
    enShape: 'Binary stimulus and response columns with optional counts',
    guide: '指定有信号和回答“有”的原始值。可按被试、条件分组。比例校正只影响 d′、c 和 β。',
    enGuide:
      'Specify the raw values for signal present and a yes response. Optionally group by participant or condition. Rate correction affects only d′, c and β.',
  },
  [labels.CROSS_TAB]: {
    enGuide:
      'Choose row and column categories. Add counts for aggregated data. A 2 × 2 table includes a two-sided Fisher exact test.',
    ...catalog[labels.CROSS_TAB],
    shape: '两列分类变量，可另选频数列',
    enShape: 'Two categorical columns, with optional counts',
    guide: '选行变量和列变量。汇总数据需另选频数列。2 × 2 表自动输出双侧 Fisher 精确检验。',
  },
  [labels.COCHRAN_Q]: {
    ...catalog[labels.COCHRAN_Q],
    shape: '每人一行，每个条件一个二分类列',
    enShape: 'One row per person and one binary column per condition',
    guide: '选用相同编码的条件列，并指定目标事件。',
    enGuide: 'Choose consistently coded conditions and specify the event.',
  },
  [labels.MCNEMAR]: {
    enGuide: 'Select two binary measurements of the same people, both coded the same way.',
    ...catalog[labels.MCNEMAR],
    shape: '每人一行，两列二分类结果',
    enShape: 'Two binary measurements per person',
    guide: '选择同一批对象的两列二分类观测，保持编码一致。',
  },
  [labels.ONE_SAMPLE_Z]: {
    ...catalog[labels.ONE_SAMPLE_Z],
    shape: '一个数值列',
    enShape: 'One numeric column',
    guide: '输入已知的总体标准差和假设均值。',
    enGuide: 'Enter the known population SD and the null mean.',
  },
  [labels.INDEPENDENT_Z]: {
    ...catalog[labels.INDEPENDENT_Z],
    shape: '数值列和两组分组列',
    enShape: 'One numeric column and a two-level group',
    guide: '按显示的组序填写总体标准差，均值差为第一组减第二组。',
    enGuide: 'Match the known SDs to the displayed groups. The difference is first minus second.',
  },
  [labels.VARIANCE_TEST]: {
    ...catalog[labels.VARIANCE_TEST],
    shape: '一个数值列',
    enShape: 'One numeric column',
    guide: '输入假设方差。若已知的是标准差，请先平方。',
    enGuide: 'Enter the null variance. Square the SD if necessary.',
  },
  [labels.VARIANCE_RATIO]: {
    ...catalog[labels.VARIANCE_RATIO],
    shape: '数值列和两组分组列',
    enShape: 'One numeric column and a two-level group',
    guide: '第一组方差作分子。检验方差相等时填 1。',
    enGuide: 'The first group supplies the numerator. Use 1 for equal variances.',
  },
  [labels.ONE_SAMPLE_T_TEST]: {
    enGuide:
      'Choose a numeric column with at least two observations. Enter the hypothesized mean, alternative and alpha.',
    ...catalog[labels.ONE_SAMPLE_T_TEST],
    shape: '一列数值和一个检验值',
    enShape: 'One numeric column and a test value',
    guide:
      '选择数值列，输入要比较的均值作为检验值，设置检验方向和显著性水平。至少需要两条有效记录。',
  },
  [labels.TWO_SAMPLE_T_TEST]: {
    enGuide:
      'Choose two groups with at least two values each. Check the subtraction order and null difference. Use permutation when group labels are exchangeable under the null.',
    ...catalog[labels.TWO_SAMPLE_T_TEST],
    shape: '两独立组，一列数值与一列组别',
    enShape: 'One numeric outcome and a two-level group',
    guide:
      '选择数值列和分组列，每组至少两条有效记录。核对均值相减顺序和检验值。原假设下组别可交换时可选置换检验。',
  },
  [labels.PEER_SAMPLE_T_TEST]: {
    enGuide:
      'Select A and B for the same people, with at least two complete pairs. Check the null difference A − B. Permutation keeps each pair together.',
    ...catalog[labels.PEER_SAMPLE_T_TEST],
    shape: '两次测量并列，每人一行',
    enShape: 'Two measurements per person',
    guide:
      '选择同一批被试的两列数值 A 和 B，至少需要两对完整记录。核对差值 A − B 的检验值。置换检验保留配对关系。',
  },
  [labels.WELCH_T_TEST]: {
    enGuide:
      'Choose a numeric outcome and two groups with at least two values each. Check the order of subtraction, hypothesized difference, alternative and alpha. Welch allows unequal variances.',
    ...catalog[labels.WELCH_T_TEST],
    shape: '两独立组，一列数值与一列组别',
    enShape: 'One numeric outcome and a two-level group',
    guide:
      '选择数值列和分组列，须有两个有效组别，每组至少两条有效记录。按页面提示核对均值相减顺序，设置检验值、方向和显著性水平。Welch 检验不要求两组方差相等。',
  },
  [labels.ONE_WAY_ANOVA]: {
    enGuide:
      'Choose an outcome and at least two groups. Enter contrast coefficients or trend scores by group, or select a Dunnett control. Tukey comparisons use Tukey–Kramer for unequal group sizes.',
    ...catalog[labels.ONE_WAY_ANOVA],
    shape: '一个组间因素，一列数值结果',
    enShape: 'One between-subjects factor and a numeric outcome',
    guide:
      '选择因变量和至少有两组的分组变量。可逐组填写对比系数或趋势分数，也可指定 Dunnett 对照组。各组样本量不等时，Tukey 检验采用 Tukey–Kramer。',
  },
  [labels.WELCH_ANOVA]: {
    enGuide:
      'Choose a numeric outcome and group column for Welch’s omnibus test and Games–Howell comparisons.',
    ...catalog[labels.WELCH_ANOVA],
    shape: '一个组间因素，一列数值结果',
    enShape: 'One between-subjects factor and a numeric outcome',
    guide: '选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。',
  },
  [labels.PEER_ANOVA]: {
    enGuide:
      'Select at least two measurements in order. Use at least two complete rows. Choose optional post hoc tests.',
    ...catalog[labels.PEER_ANOVA],
    shape: '宽表，每人一行，测量按顺序分列',
    enShape: 'One row per person and one column per occasion, in order',
    guide: '按测量顺序选择至少两个配对数值列，可选事后检验。至少需要两行完整测量。',
  },
  [labels.TWO_WAY_ANOVA]: {
    enGuide:
      'Choose an outcome and two between-subjects factors. Include observations for each combination to estimate main, interaction and simple effects.',
    ...catalog[labels.TWO_WAY_ANOVA],
    shape: '两列组间因素，一列数值结果',
    enShape: 'Two factors and a numeric outcome',
    guide: '选择一个因变量和两个组间因素，确保各组合有观测。查看主效应、交互效应和简单效应。',
  },
  [labels.FACTORIAL_ANOVA]: {
    ...catalog[labels.FACTORIAL_ANOVA],
    shape: '每人一行，一个因变量和至少两个组间因素',
    enShape: 'One outcome and at least two factors per participant',
    guide: '选择因变量和组间因素。每个组合都需有观测值。可选择目标因素和固定因素检验简单效应。',
    enGuide:
      'Select an outcome and between-subjects factors with observations in every cell. Choose a term and conditioning factors for simple effects.',
  },
  [labels.FACTORIAL_REPEATED_ANOVA]: {
    ...catalog[labels.FACTORIAL_REPEATED_ANOVA],
    shape: '每人一行，每个组内条件组合一列',
    enShape: 'One row per person and one column per within-subjects combination',
    guide: '定义组内因素和水平，按组合分配测量列。混合设计还需选择组间因素。',
    enGuide:
      'Define the within-subjects factors and levels. Match one measurement to each combination. Add grouping variables for a mixed design.',
  },
  [labels.MIXED_ANOVA]: {
    enGuide:
      'Use one row per person. Select a group column and at least two measurements in time order.',
    ...catalog[labels.MIXED_ANOVA],
    shape: '宽表，一列组别与多次测量',
    enShape: 'A group column and one column per occasion',
    guide: '选择组别列，再按时间顺序选择至少两列重复测量，每名被试占一行。',
  },
  [labels.ANCOVA]: {
    enGuide:
      'Choose an outcome, group and numeric covariates. Check the group-by-covariate interaction before interpreting adjusted means.',
    ...catalog[labels.ANCOVA],
    shape: '分组、连续结果与数值协变量',
    enShape: 'A group, a continuous outcome and numeric covariates',
    guide: '选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。',
  },
  [labels.MANOVA]: {
    enGuide: 'Choose multiple outcomes and a group. Add covariates for MANCOVA.',
    ...catalog[labels.MANOVA],
    shape: '一列分组与多个连续结果',
    enShape: 'A group and multiple continuous outcomes',
    guide: '多个因变量联合检验，加入协变量时拟合 MANCOVA。',
  },
  [labels.MEDIAN_TEST]: {
    ...catalog[labels.MEDIAN_TEST],
    shape: '数值列和至少两组的分组列',
    enShape: 'One numeric column and at least two groups',
    guide: '选择等于中位数的观测归入哪侧，或将其剔除。',
    enGuide: 'Assign ties to either side or omit them.',
  },
  [labels.TWO_SAMPLE_KS]: {
    ...catalog[labels.TWO_SAMPLE_KS],
    shape: '数值列和两组分组列',
    enShape: 'One numeric column and a two-level group',
    guide: '单侧方向按两组累积分布函数的大小确定。',
    enGuide: 'For a one-sided test, compare the cumulative distribution functions.',
  },
  [labels.MANN_WHITNEY]: {
    enGuide: 'Choose a numeric outcome, two groups and a test direction.',
    ...catalog[labels.MANN_WHITNEY],
    shape: '两独立组与一列有序数值',
    enShape: 'A two-level group and an ordinal or numeric outcome',
    guide: '选择一个数值列与一个有两组的分类变量，设定检验方向。',
  },
  [labels.SIGN_TEST]: {
    ...catalog[labels.SIGN_TEST],
    shape: '一列数值与检验值，或两列配对数值',
    enShape: 'One numeric column and a test value, or two paired columns',
    guide: '选一列与指定值比较，或按顺序选两列比较第一列与第二列。相等的记录不参与检验。',
    enGuide:
      'Compare one column with a test value or the first column with the second. Ties are excluded.',
  },
  [labels.WILCOXON]: {
    enGuide: 'Select two paired columns in subtraction order and specify the alternative.',
    ...catalog[labels.WILCOXON],
    shape: '同一对象的两列数值',
    enShape: 'Two numeric measurements per person',
    guide: '按第一项减第二项的顺序选择两列配对数据，设定检验方向。',
  },
  [labels.KRUSKAL_WALLIS]: {
    enGuide:
      'Choose a numeric outcome and a factor with at least three groups. Select a correction for pairwise tests.',
    ...catalog[labels.KRUSKAL_WALLIS],
    shape: '至少三组与一列有序数值',
    enShape: 'At least three groups and an ordinal or numeric outcome',
    guide: '选择一个数值列和至少三组的分类变量，设置两两比较校正。',
  },
  [labels.FRIEDMAN]: {
    enGuide:
      'Select at least three measurements of the same people in order. Choose a correction for pairwise tests.',
    ...catalog[labels.FRIEDMAN],
    shape: '同一对象的三列或更多次测量',
    enShape: 'At least three measurements per person',
    guide: '按顺序选择同一批被试的至少三列测量，设置两两比较校正。',
  },
  [labels.SCREENING]: {
    ...catalog[labels.SCREENING],
    shape: '按问卷顺序排列的数值题目，每人一行',
    enShape: 'Numeric items in questionnaire order, one row per respondent',
    guide: '按施测顺序选择原始题目，可另设时长和注意力检测题。标记仅供核查，保留所有记录。',
    enGuide:
      'Select the original items in order. Optionally specify duration and attention checks. Flags leave all records intact.',
  },
  [labels.MISSING_DATA]: {
    ...catalog[labels.MISSING_DATA],
    shape: '每人一行，Little 检验需数值变量',
    enShape: 'One row per respondent, numeric variables for Little’s test',
    guide: '选择要核查的变量。查看原始缺失分布时请先取消插值。',
    enGuide:
      'Select variables to check. Clear imputation first to inspect the original missing values.',
  },
  [labels.OUTLIERS]: {
    ...catalog[labels.OUTLIERS],
    shape: '一列或多列数值变量',
    enShape: 'One or more numeric columns',
    guide: '选择数值变量和判定标准。马氏距离按所选变量均有观测的记录计算。',
    enGuide:
      'Choose numeric variables and screening criteria. Mahalanobis distances use complete rows across the selected variables.',
  },
  [labels.CORRELATION_TABLE]: {
    ...catalog[labels.CORRELATION_TABLE],
    shape: '两列或更多数值变量，可另选信度题目',
    enShape: 'Two or more numeric columns, optionally with scale items',
    guide: '按表格顺序选择变量，指定相关系数、缺失处理和对角线内容。计算信度时请使用同向题目。',
    enGuide:
      'Select variables in table order, then choose a correlation method, missing data rule and diagonal. Use consistently keyed items for reliability.',
  },
  [labels.DEMOGRAPHICS]: {
    ...catalog[labels.DEMOGRAPHICS],
    shape: '一个或多个分组变量和数值因变量',
    enShape: 'One or more grouping variables and numeric outcomes',
    guide: '选择分组变量和因变量。每个组合单独检验，可对多组结果做两两比较。',
    enGuide:
      'Select grouping variables and outcomes. Each combination is tested separately. Pairwise comparisons are available for more than two groups.',
  },
  [labels.SHAPIRO]: {
    enGuide:
      'Select one or more numeric columns, or one with a group column. Use 3–5,000 valid values per test.',
    ...catalog[labels.SHAPIRO],
    shape: '按列或按组，每组 3 至 5000 个有效数值',
    enShape: '3–5,000 valid numbers per variable or group',
    guide: '按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。',
  },
  [labels.KOLMOGOROV_SMIRNOV_TEST]: {
    enGuide:
      'Select numeric columns or one grouped column. Each test needs at least five observations with variation. The test uses the Lilliefors correction.',
    ...catalog[labels.KOLMOGOROV_SMIRNOV_TEST],
    shape: '按列或按组，至少五个有效数值',
    enShape: 'At least five valid numbers per variable or group',
    guide:
      '选择数值列，或按组检验一列。每列或每组至少需 5 个有效值且有变异。结果采用 Lilliefors 校正。',
  },
  [labels.KURTOSIS_SKEWNESS]: {
    enGuide:
      'Select numeric columns or one grouped column. Each test needs at least four observations with variation to estimate skewness, excess kurtosis, z and p.',
    ...catalog[labels.KURTOSIS_SKEWNESS],
    shape: '按列或按组，至少四个有效数值',
    enShape: 'At least four valid numbers per variable or group',
    guide:
      '选择数值列，或按组检验一列。每列或每组至少需 4 个有效值且有变异。结果包括超额峰度、偏度及对应的 z 值和 p 值。',
  },
  [labels.LEVENE_TEST]: {
    enGuide:
      'Choose at least two numeric columns or one outcome by group. Use at least two values per sample. Center on the mean or median.',
    ...catalog[labels.LEVENE_TEST],
    shape: '独立组的数值与组别，或多列独立样本',
    enShape: 'A numeric outcome and a group, or one column per independent sample',
    guide:
      '选择至少两个数值列，或选择一个数值列和一个分组列。每列或每组至少需要两个有效值。选择均值或中位数作为中心，比较方差。',
  },
  [labels.PEARSON_CORRELATION_TEST]: {
    enGuide:
      'Select two or more numeric columns and listwise or pairwise deletion. Each test needs three valid pairs. The standard test gives intervals from four pairs. Permutation tests independence.',
    ...catalog[labels.PEARSON_CORRELATION_TEST],
    shape: '同一批对象的多列数值',
    enShape: 'Two or more numeric columns for the same participants',
    guide:
      '选择至少两个数值列，按整行或成对删除缺失值。每对检验至少需要三条有效记录。常规检验的置信区间至少需要四条。置换检验以两变量独立为原假设。',
  },
  [labels.POINT_BISERIAL]: {
    ...catalog[labels.POINT_BISERIAL],
    shape: '一个连续变量和一个二分类变量',
    enShape: 'One continuous and one binary variable',
    guide: '核对 0/1 编码。正相关表示 1 组均值更高。',
    enGuide: 'Check the coding. A positive r means a higher mean in group 1.',
  },
  [labels.PHI]: {
    ...catalog[labels.PHI],
    shape: '两个二分类变量，每行一对观测',
    enShape: 'Two binary columns, one pair per row',
    guide: '先核对两个变量的编码，反转其中一个会改变符号。',
    enGuide: 'Check both codes. Reversing one changes the sign of φ.',
  },
  [labels.SPEARMAN]: {
    enGuide:
      'Select two or more columns of ordered scores. Pairwise deletion reranks the data separately for each pair.',
    ...catalog[labels.SPEARMAN],
    shape: '同一批对象的多列有序数值',
    enShape: 'Two or more ordinal or numeric columns',
    guide: '选择至少两列按等级顺序编码的数值。成对删除时，每对变量单独编秩。',
  },
  [labels.KENDALL]: {
    ...catalog[labels.KENDALL],
    shape: '至少两列有序数值',
    enShape: 'Two or more ordered numeric columns',
    guide: '选择至少两列按等级顺序编码的数值。可按整行或按变量对排除缺失记录。',
    enGuide: 'Select two or more columns of ordered scores. Choose listwise or pairwise deletion.',
  },
  [labels.PARTIAL_CORRELATION]: {
    enGuide:
      'Select two or more variables and separate numeric controls. Each pair needs complete control values.',
    ...catalog[labels.PARTIAL_CORRELATION],
    shape: '多列数值与独立的控制变量',
    enShape: 'Numeric variables and separate control variables',
    guide: '选择至少两个相关变量及一组数值控制变量。成对删除时，各对仍要求全部控制变量有值。',
  },
  [labels.CORRELATION_DIFFERENCE]: {
    enGuide:
      'For independent groups, select X, Y and a grouping column. Within one sample, compare r(X, Y) with r(X, Z) or r(Z, W).',
    ...catalog[labels.CORRELATION_DIFFERENCE],
    shape: '两组的两列数值，或同一样本的三到四列数值',
    enShape: 'Two numeric variables by group, or three or four in one sample',
    guide: '独立组选择 X、Y 和分组变量。同一样本比较 r(X, Y) 与 r(X, Z) 或 r(Z, W)。',
  },
  [labels.LOGISTIC]: {
    enGuide:
      'Choose a categorical outcome and predictors. Specify the event for binary outcomes. Ordered categories follow numeric order. Multinomial models use the first observed group as reference.',
    ...catalog[labels.LOGISTIC],
    shape: '分类因变量和预测变量',
    enShape: 'A categorical outcome and predictors',
    guide: '选择分类结果和预测变量。二元可指定事件。有序结果按数字升序，多项以首个有效组为参照。',
  },
  [labels.ROC]: {
    enGuide:
      'Select a binary outcome and numeric score. Specify the event, direction of positive predictions and an optional threshold.',
    ...catalog[labels.ROC],
    shape: '二分类结果与连续分数',
    enShape: 'A binary outcome and continuous scores',
    guide: '选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。',
  },
  [labels.ONE_LINEAR_REGRESSION]: {
    enGuide:
      'Select distinct numeric X and Y columns with variation in both. Use at least three complete rows.',
    ...catalog[labels.ONE_LINEAR_REGRESSION],
    shape: '两列数值，区分预测和结果',
    enShape: 'A numeric predictor and outcome',
    guide: '选择不同的数值列作为自变量 X 和因变量 Y。至少需要三条完整记录，且 X 和 Y 都要有变异。',
  },
  [labels.MULTI_LINEAR_REGRESSION]: {
    enGuide:
      'Select predictors and an outcome. Enter all predictors together, add them in selection order or select a forward, backward or bidirectional search.',
    ...catalog[labels.MULTI_LINEAR_REGRESSION],
    shape: '多列数值预测一个连续结果',
    enShape: 'Multiple numeric predictors and one continuous outcome',
    guide:
      '选择自变量 X 和一个因变量 Y，选好回归方式。标准回归同时纳入所有自变量，序列回归按选择顺序逐个纳入，逐步回归可选向前、向后或双向。',
  },
  [labels.BLOCK_REGRESSION]: {
    enGuide:
      'Choose an outcome. Add a block for each set of new predictors and reorder the blocks with the arrows.',
    ...catalog[labels.BLOCK_REGRESSION],
    shape: '按理论顺序分块，多列预测同一结果',
    enShape: 'Predictors grouped in order of entry and one outcome',
    guide: '选择因变量，依次添加区块并指定每步新加入的变量。使用箭头调整区块顺序。',
  },
  [labels.SIMPLE_MEDIATOR_TEST]: {
    enGuide:
      'Choose distinct columns for X, mediator M and outcome Y. Use at least four complete rows and 100–100,000 bootstrap draws (default 5,000).',
    ...catalog[labels.SIMPLE_MEDIATOR_TEST],
    shape: '三个不同数值变量 X、M、Y',
    enShape: 'Three distinct numeric columns for X, M and Y',
    guide:
      '用三个不同的数值列分别指定自变量 X、中介变量 M 和因变量 Y。设置 Bootstrap 抽样次数（100 至 100000，默认 5000）。至少需要四条完整记录。',
  },
  [labels.MULTIPLE_MEDIATION]: {
    enGuide:
      'Choose X, Y and mediators. For a serial model, select mediators in path order. Add controls or a grouping variable as needed.',
    ...catalog[labels.MULTIPLE_MEDIATION],
    shape: '数值型 X、多个中介与 Y',
    enShape: 'Numeric X, mediators and Y',
    guide: '选择 X、Y 和一个或多个中介变量，链式按选择顺序拟合。可加控制变量和分组变量。',
  },
  [labels.MODERATION]: {
    enGuide:
      'Select X, Y and moderator W. Choose a reference for categorical W or specify original-scale probes for continuous W. Inspect the interaction and Johnson–Neyman intervals.',
    ...catalog[labels.MODERATION],
    shape: '数值型 X、Y，连续或二分类 W',
    enShape: 'Numeric X and Y with a continuous or binary moderator W',
    guide:
      '选择自变量、因变量和调节变量。分类调节可指定参照组，控制变量可选。交互项自动生成。连续 W 可以指定原始量尺探查点，并报告 Johnson–Neyman 区间。',
  },
  [labels.MODERATED_MEDIATION]: {
    enGuide:
      'Choose X, M, Y and continuous or binary W. Select the moderated stage, probes, bootstrap draws and seed. Review the index of moderated mediation and its interval.',
    ...catalog[labels.MODERATED_MEDIATION],
    shape: '数值型 X、M、Y，连续或二分类 W',
    enShape: 'Numeric X, M and Y with a continuous or binary moderator W',
    guide:
      '选择 X、M、Y 和连续或二分类 W。选择第一或第二阶段，设置探查点、Bootstrap 次数和随机种子，检查调节中介指数与区间。',
  },
  [labels.PCA]: {
    ...catalog[labels.PCA],
    shape: '至少两个数值变量',
    enShape: 'Two or more numeric variables',
    guide: '量纲不同时用相关矩阵。结合累计方差贡献率和碎石图选择成分数，用双标图查看个案与变量。',
    enGuide:
      'Use the correlation matrix for different units. Check cumulative variance and the scree plot to choose components. Inspect cases and variables in the biplot.',
  },
  [labels.CLUSTERING]: {
    ...catalog[labels.CLUSTERING],
    shape: '每行一个个案，至少两个数值变量',
    enShape: 'One case per row and at least two numeric variables',
    guide:
      '选择聚类指标和类别数。用肘部图和轮廓系数比较 K-means 方案，或在层次聚类树状图中调整类别数。',
    enGuide:
      'Select variables and a cluster count. Compare K-means solutions with the elbow plot and silhouettes, or change the cluster count on the dendrogram.',
  },
  [labels.DISCRIMINANT]: {
    ...catalog[labels.DISCRIMINANT],
    shape: '已知组别和数值预测变量',
    enShape: 'Known groups and numeric predictors',
    guide:
      '选择分组列和预测变量。线性判别共用协方差矩阵，二次判别分组估计。用交叉验证结果评估预测表现。',
    enGuide:
      'Choose the group and predictors. LDA pools covariance across groups. QDA estimates it separately. Assess prediction with cross-validation.',
  },
  [labels.CCA]: {
    ...catalog[labels.CCA],
    shape: '同一个案的两组数值变量，列名不重复',
    enShape: 'Two nonoverlapping sets of numeric variables on the same cases',
    guide: '分别选择两组变量。查看各对典型相关及显著性，用结构系数和冗余指数解释两组变量的联系。',
    enGuide:
      'Choose each set of variables. Check the canonical correlations and significance tests, then interpret structure coefficients and redundancy.',
  },
  [labels.MULTILEVEL_MODEL]: {
    enGuide:
      'Choose a cluster ID and continuous outcome for the null model. Add within- and between-cluster predictors, cluster factors, random slopes or cross-level interactions.',
    ...catalog[labels.MULTILEVEL_MODEL],
    shape: '每行一个一级观测，另列二级单位 ID',
    enShape: 'One level-1 observation per row and a level-2 ID',
    guide:
      '指定二层 ID 和连续因变量即可拟合零模型。可增加组内和组间数值预测、二层分类变量、随机斜率与跨层交互。',
  },
  [labels.LINEAR_MIXED_MODEL]: {
    enGuide:
      'Use one row per observation. Select subject ID, numeric time and a continuous outcome. Options include a time-by-group interaction, random slopes and AR(1) errors.',
    ...catalog[labels.LINEAR_MIXED_MODEL],
    shape: '长表，每行一次测量，含 ID、时间和结果',
    enShape: 'One measurement per row with ID, time and outcome',
    guide:
      '长表中每行一次测量。指定被试 ID、数值时间与连续结果。可比较时间与组别交互、设置随机斜率和 AR(1) 残差。',
  },
  [labels.KENDALL_W]: {
    ...catalog[labels.KENDALL_W],
    shape: '每行一个对象，每列一名评分者',
    enShape: 'One row per target and one column per rater',
    guide: '选择至少两名评分者的列，保持各列评分方向一致。',
    enGuide: 'Select at least two rater columns scored in the same direction.',
  },
  [labels.ICC]: {
    enGuide: 'Use one row per subject and select at least two numeric rating columns.',
    ...catalog[labels.ICC],
    shape: '每行一名对象，每位评分者一列数值',
    enShape: 'One row per subject and one numeric column per rater',
    guide: '选择两列或更多数值评分记录，每行一名对象。',
  },
  [labels.KAPPA]: {
    enGuide: 'Select two categorical ratings. Weighted kappa needs ordered numeric codes.',
    ...catalog[labels.KAPPA],
    shape: '每行一名对象，两列分类评分',
    enShape: 'One row per subject and two rating columns',
    guide: '选择两个分类评分列，加权需有序数值编码。',
  },
  [labels.ITEM_ANALYSIS]: {
    enGuide:
      'Choose items from one subscale. Set score bounds and mark items that still need reversing.',
    ...catalog[labels.ITEM_ANALYSIS],
    shape: '同一分量表每题一列，统一计分范围',
    enShape: 'One column per item on a common scale',
    guide: '一次选择一个分量表，指定计分上下限和未处理的反向题。',
  },
  [labels.CORR_RELIABILITY]: {
    enGuide:
      'Select scores from two occasions or parallel forms. Each group needs at least two complete pairs.',
    ...catalog[labels.CORR_RELIABILITY],
    shape: '同一批对象的两列测验分数',
    enShape: 'Two scores per person',
    guide: '选择同一批被试的两次测验得分列或两份复本得分列。可按组分析，每组至少需要两对完整记录。',
  },
  [labels.HALF_RELIABILITY]: {
    enGuide:
      'Select equal numbers of distinct items for each half. Choose a group column for separate estimates.',
    ...catalog[labels.HALF_RELIABILITY],
    shape: '同一量表等长且不重叠的两组题目',
    enShape: 'Two disjoint sets of equal length from one scale',
    guide: '两半各选相同数量的题目，题目互不重复。可按组估计修正后的分半信度。',
  },
  [labels.HOMO_RELIABILITY]: {
    enGuide:
      'Select at least two items. Alpha runs by default. Enable omega and specify a factor count if needed. Use one factor for a unidimensional scale.',
    ...catalog[labels.HOMO_RELIABILITY],
    shape: '同一分量表，每题一列',
    enShape: 'One column per item on the same subscale',
    guide:
      '选择至少两道题的得分列，可按组分析。默认只计算 Alpha。如需 Omega，先在「Omega 系数」中选「计算」，按需指定因子数。单维量表可指定 1 个因子。',
  },
  [labels.EFA]: {
    enGuide:
      'Select items, their measurement levels, extraction and rotation. Leave the count blank for parallel analysis. Compare MAP, EKC and VSS, check loading stability or request factor scores.',
    ...catalog[labels.EFA],
    shape: '同一批对象的至少三列题项',
    enShape: 'At least three items measured on the same participants',
    guide:
      '选择题目、题目类型、提取方法和旋转方法。因子数留空时使用平行分析。可结合 MAP、EKC 和 VSS 判断因子数，检查载荷稳定性或估计因子得分。',
  },
  [labels.CFA]: {
    enGuide:
      'Assign items to factors and review CR, AVE and HTMT. To test invariance, select a grouping column and reference group. Release constraints by group and item. Under full or partial scalar invariance, compare latent means in raw units and reference-group SDs.',
    ...catalog[labels.CFA],
    shape: '按理论因子指定题项，每题一列',
    enShape: 'One column per item, assigned to factors',
    guide:
      '为每个因子指定题目，查看 CR、AVE 和 HTMT。检验测量等价性时，可选择分组列和参照组，按组别和题目释放约束。强等价或部分强等价时，比较潜均值差及以参照组潜标准差表示的效应量。',
  },
  [labels.STRUCTURAL_EQUATION_MODEL]: {
    enGuide:
      'Enter predictors for each outcome. Add factors, residual correlations or path equality constraints and compare specific indirect effects. Use WLSMV for ordinal indicators or outcomes and ML for bootstrap intervals.',
    ...catalog[labels.STRUCTURAL_EQUATION_MODEL],
    shape: '每行一个对象，按方程指定预测和结果',
    enShape: 'One row per person and predictors for each outcome',
    guide:
      '为每个因变量选择预测变量。可添加潜变量、残差相关和路径相等约束，比较特定间接效应。有序指标或因变量用 WLSMV，重抽样区间用 ML。',
  },
  [labels.ADVANCED_SEM]: {
    ...catalog[labels.ADVANCED_SEM],
    shape: '每人一行，纵向数据按波次分列。部分单组 ML 模型可用协方差矩阵与样本量',
    enShape:
      'One row per person, with separate columns for each wave. Some single-group ML models accept a covariance matrix and sample size',
    guide:
      '按因子分配题目，检查信效度，拟合二阶、双因子、方法因子、MTMM 或 ESEM 模型。用原始记录检验纵向或二阶等价性、MIMIC 直接效应与潜变量交互。可在 JSON 中指定非线性约束或比较自定义模型。',
    enGuide:
      'Assign items to check reliability and validity or fit second-order, bifactor, method factor, MTMM or ESEM models. Use individual observations to test longitudinal or second-order invariance, MIMIC direct effects and latent interactions. Use JSON for nonlinear constraints and custom model comparisons.',
  },
  [labels.LATENT_PROFILE]: {
    enGuide:
      'Select at least two continuous indicators. Compare class counts using Gaussian mixtures. Inspect class sizes, posterior probabilities, replicated likelihoods and profiles.',
    ...catalog[labels.LATENT_PROFILE],
    shape: '每人一行，至少两列连续指标',
    enShape: 'One row per person and at least two continuous indicators',
    guide:
      '选择至少两项连续指标，比较不同类别数的高斯混合模型。查看类别规模、后验概率、似然重复命中次数和剖面图。',
  },
}
