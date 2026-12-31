import { readFileSync } from 'node:fs'

// IDs match both engines. Rows are grouped by the question each analysis answers.
export const groups = [
  [
    '描述与分类',
    'Descriptives & counts',
    [
      ['Describe', '描述统计', 'Descriptive statistics'],
      ['Extended', '扩展描述统计', 'Extended descriptives'],
      ['Box', '箱线图', 'Box plot'],
      ['QQ', '正态 Q–Q 图', 'Normal Q–Q plot'],
      ['KMeans', '一维 K-means', '1D K-means'],
      ['Frequency', '拟合优度', 'Goodness of fit'],
      ['Independence', '独立性检验', 'Independence'],
      ['Fisher', 'Fisher 精确检验', 'Fisher’s exact test'],
      ['Binomial', '精确二项检验', 'Exact binomial test'],
      ['Proportions', '两独立样本比例检验', 'Two proportions'],
      ['McNemar', 'McNemar 检验', 'McNemar’s test'],
    ],
  ],
  [
    '均值与秩检验',
    'Means & ranks',
    [
      ['OneSample', '单样本 t 检验', 'One-sample t'],
      ['Student', '独立样本 t 检验', 'Student’s t'],
      ['Paired', '配对 t 检验', 'Paired t'],
      ['Welch', 'Welch t 检验', 'Welch’s t'],
      ['ZOne', '单样本 Z 检验', 'One-sample Z'],
      ['ZTwo', '独立样本 Z 检验', 'Independent-samples Z'],
      ['Variance', '单总体方差检验', 'One variance'],
      ['VarianceRatio', '方差比 F 检验', 'Variance ratio F'],
      ['Mood', 'Mood 中位数检验', 'Mood’s median test'],
      ['Cochran', 'Cochran Q 检验', 'Cochran’s Q'],
      ['KS2', '双样本 K–S 检验', 'Two-sample K–S'],
      ['MannWhitney', 'Mann–Whitney U', 'Mann–Whitney U'],
      ['Sign', '符号检验', 'Sign test'],
      ['Wilcoxon', 'Wilcoxon 符号秩', 'Wilcoxon signed rank'],
      ['Kruskal', 'Kruskal–Wallis', 'Kruskal–Wallis'],
      ['Friedman', 'Friedman 检验', 'Friedman test'],
      ['Power', '配对 t 检验样本量', 'Paired t sample size'],
    ],
  ],
  [
    '分布与方差分析',
    'Distributions & ANOVA',
    [
      ['Shapiro', 'Shapiro–Wilk', 'Shapiro–Wilk'],
      ['Lilliefors', 'Lilliefors', 'Lilliefors'],
      ['Moments', '偏度与峰度', 'Skewness & kurtosis'],
      ['Levene', 'Levene 检验', 'Levene’s test'],
      ['ANOVA', '单因素方差分析', 'One-way ANOVA'],
      ['WelchANOVA', 'Welch 方差分析', 'Welch ANOVA'],
      ['Repeated', '重复测量方差分析', 'Repeated measures'],
      ['TwoWay', '双因素方差分析', 'Two-way ANOVA'],
      ['Jury', '双因素方差分析', 'Two-way ANOVA'],
      ['Factorial', '多因素方差分析', 'Factorial ANOVA'],
      ['FactorialRM', '多因素重复测量方差分析', 'Factorial repeated-measures ANOVA'],
      ['MixedANOVA', '混合设计方差分析', 'Mixed ANOVA'],
      ['ANCOVA', '协方差分析', 'ANCOVA'],
      ['MANOVA', '多元方差分析', 'MANOVA'],
      ['Grades', '多元方差分析', 'MANOVA'],
      ['Tukey', 'Tukey 事后比较', 'Tukey HSD'],
      ['GamesHowell', 'Games–Howell 事后比较', 'Games–Howell'],
      ['Adjustment', 'Holm 与 BH 校正', 'Holm & BH'],
    ],
  ],
  [
    '相关与线性回归',
    'Correlations & OLS',
    [
      ['PointBiserial', '点二列相关', 'Point-biserial correlation'],
      ['Phi', 'φ 系数', 'Phi coefficient'],
      ['KendallW', 'Kendall 和谐系数 W', 'Kendall’s W'],
      ['Pearson', 'Pearson 相关', 'Pearson'],
      ['PearsonLarge', 'Pearson 相关', 'Pearson'],
      ['Kendall', 'Kendall 等级相关', 'Kendall’s τ-b'],
      ['Spearman', 'Spearman 相关', 'Spearman'],
      ['SpearmanLarge', 'Spearman 相关', 'Spearman'],
      ['Partial', '偏相关', 'Partial correlation'],
      ['CompareR', '独立相关系数比较', 'Independent correlations'],
      ['SimpleOLS', '一元回归', 'Simple regression'],
      ['OLS', '多元线性回归', 'Multiple regression'],
      ['Quadratic', '二次趋势', 'Quadratic trend'],
      ['Stepwise', '向前选择', 'Forward selection'],
      ['Blocks', '分层回归', 'Blockwise regression'],
    ],
  ],
  [
    '分类与混合模型',
    'Logistic & mixed models',
    [
      ['Logistic', '二元 Logistic', 'Binary logistic'],
      ['Ordinal', '有序 Logistic', 'Ordinal logistic'],
      ['Multinomial', '多项 Logistic', 'Multinomial logistic'],
      ['ROC', 'ROC 曲线', 'ROC curve'],
      ['HLM', '随机截距模型', 'Random intercept'],
      ['LMM', '随机斜率模型', 'Random slope'],
    ],
  ],
  [
    '中介与调节',
    'Mediation & moderation',
    [
      ['Mediation', '简单中介', 'Simple mediation'],
      ['Parallel', '平行中介', 'Parallel mediation'],
      ['Moderation', '调节分析', 'Moderation'],
      ['Conditional', '调节中介', 'Moderated mediation'],
    ],
  ],
  [
    '信度与项目分析',
    'Reliability & items',
    [
      ['ICC', '组内相关系数', 'ICC'],
      ['Scoring', '组内相关系数', 'ICC'],
      ['Kappa', 'Cohen’s κ', 'Cohen’s κ'],
      ['Weighted', '加权 κ', 'Weighted κ'],
      ['Items', '项目分析', 'Item analysis'],
      ['Reverse', '反向计分与项目分析', 'Reverse scoring & item analysis'],
      ['Retest', '重测相关', 'Test–retest'],
      ['Split', '分半信度', 'Split-half'],
      ['Alpha', 'Cronbach’s α', 'Cronbach’s α'],
      ['Dichotomous', '二分类题 Cronbach’s α', 'Binary items, Cronbach’s α'],
      ['Omega', 'McDonald’s ω', 'McDonald’s ω'],
    ],
  ],
  [
    '因子与潜变量模型',
    'Factors & latent models',
    [
      ['EFA', '探索性因子分析', 'EFA'],
      ['CFAml', '验证性因子分析（ML）', 'CFA (ML)'],
      ['CFA', '验证性因子分析（MLR）', 'CFA (MLR)'],
      ['FIML', '缺失数据 CFA（FIML）', 'CFA (FIML)'],
      ['WLSMV', '有序题 CFA（WLSMV）', 'CFA (WLSMV)'],
      ['SEM', '路径分析', 'Path analysis'],
      ['SEMABC', '潜变量中介 A→B→C', 'Latent mediation A→B→C'],
      ['SEMACB', '潜变量中介 A→C→B', 'Latent mediation A→C→B'],
      ['SEMSerial', '认知测验串联中介', 'Serial mediation (cognition)'],
      ['SEMGrowth', '词汇测验串联中介', 'Serial mediation (vocabulary)'],
      ['SEMGroups', '多组路径分析', 'Multigroup paths'],
      ['LPA', '潜在剖面分析', 'Latent profiles'],
    ],
  ],
]

export const labels = new Map(
  groups.flatMap(([, , group]) => group.map(([id, zh, en]) => [id, [zh, en]])),
)

// Absolute limits for reproducing the recorded outputs of each implementation.
export function tolerance(method, key) {
  if (method === 'Logistic') return 1e-12
  if (['CFA', 'CFAml', 'FIML', 'WLSMV'].includes(method)) return key === 'chiSquare' ? 5e-5 : 2e-6
  if (['Ordinal', 'Multinomial'].includes(method) && !['AIC', 'BIC'].includes(key)) return 2e-6
  if (['HLM', 'LMM'].includes(method)) return /Var|covariance/.test(key) ? 0.0001 : 1e-6
  if (['SEMABC', 'SEMACB'].includes(method)) return key.endsWith('.z') ? 5e-6 : 2e-6
  if (method === 'LPA') return 1e-5
  if (method === 'EFA' && key.startsWith('loading')) return 1e-6
  return 1e-9
}

const probability = /\.p$|^(?:exact|p\d*|(?:holm|BH)\d+)$|P$/

function validPair(field, actual, reference) {
  if (!Number.isFinite(actual) || !Number.isFinite(reference)) return false
  // An absolute threshold alone can hide an underflow in a very small tail.
  if (!probability.test(field)) return true
  return (
    actual >= 0 &&
    actual <= 1 &&
    reference >= 0 &&
    reference <= 1 &&
    (actual === 0) === (reference === 0)
  )
}

export function agrees(method, field, actual, reference) {
  const delta = Math.abs(actual - reference)
  return (
    validPair(field, actual, reference) &&
    delta <= tolerance(method, field) &&
    (!probability.test(field) || delta <= 1e-4 * Math.max(actual, reference))
  )
}

// The default qtukey approximation can miss the endpoint by more than 1e-7.
// Check the intervals against the independent solution. --check also verifies
// each engine against its own published output, including R's unmodified values.
const intervals = new Map(
  readFileSync(new URL('./results/package-precision.csv', import.meta.url), 'utf8')
    .split('\n')
    .filter((line) => /^(Tukey,halfWidth|GamesHowell,(lo|hi))/.test(line))
    .map((line) => {
      const [method, field, , , value] = line.split(',')
      return [method + '.' + field, Number(value)]
    }),
)

// Check likelihoods per observation. For mixed models, compare each variance
// in its own units and the covariance in units of the two random-effect SDs.
// These checks never change the raw differences in the report.
export function checkFit(method, field, a, b, n, reference) {
  if (!validPair(field, a, b)) return false
  if (
    (method === 'Tukey' && field.startsWith('halfWidth')) ||
    (method === 'GamesHowell' && /^(lo|hi)/.test(field))
  ) {
    const r = intervals.get(method + '.' + field)
    return Math.abs(a - r) <= 1e-12 * Math.max(1, Math.abs(r))
  }
  // R 4.6.2 uses 2 * (1 - F) for a positive rank sum z. Check the subtraction
  // to machine precision here and the direct tail ratio in reliability.mjs.
  if (method === 'MannWhitney' && field === 'p') return Math.abs(a - b) <= Number.EPSILON
  if (['HLM', 'LMM', 'Ordinal', 'Multinomial'].includes(method)) {
    if (['AIC', 'BIC', 'logLik'].includes(field)) return Math.abs(a - b) / n <= 1e-9
    if (field === 'covariance') {
      const scale = Math.sqrt(reference('interceptVar')) * Math.sqrt(reference('slopeVar'))
      return Math.abs(a - b) <= tolerance(method, field) * scale
    }
    if (field.endsWith('Var'))
      return a >= 0 && b >= 0 && Math.abs(a - b) <= tolerance(method, field) * b
    if (field.toLowerCase().endsWith('se') && !(a > 0 && b > 0)) return false
    return Math.abs(a - b) <= 1e-5 * (1 + Math.abs(b))
  }
  // glm stops on deviance and uses the preceding weights for its standard errors.
  // Each engine must still reproduce its own baseline to the tighter tolerance above.
  if (method === 'Logistic') {
    if (field.endsWith('SE')) return a > 0 && b > 0 && Math.abs(a - b) <= 5e-5 * b
    if (['LR', 'AIC', 'BIC'].includes(field)) return Math.abs(a - b) / n <= 1e-12
    return Math.abs(a - b) <= 1e-8 * Math.max(1, Math.abs(b))
  }
  if (method === 'Omega') return Math.abs(a - b) <= 1e-6
  return agrees(method, field, a, b)
}
