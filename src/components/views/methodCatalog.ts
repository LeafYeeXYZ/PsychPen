import {
  PLOTS_SUB_PAGES_LABELS as plots,
  STATISTICS_SUB_PAGES_LABELS as stats,
} from '../../hooks/useNav'

export type CatalogMethod = plots | stats

/** 第一项解释使用场景，第二项为可搜索的别名。 */
export const methodDetails: Record<CatalogMethod, [string, string]> = {
  [plots.BASIC_LINE_PLOT]: ['观察随顺序变化的趋势', 'line 趋势'],
  [plots.STACK_LINE_PLOT]: ['比较多条序列的累计变化', 'stacked line'],
  [plots.PARALLEL_LINE_PLOT]: ['在平行坐标轴上比较多列数值', 'parallel'],
  [plots.BASIC_BAR_PLOT]: ['比较各类别的数值', 'bar 直方图'],
  [plots.THREE_D_BAR_PLOT]: ['用柱高显示两个维度上的数值', '3d bar'],
  [plots.GROUPED_BAR_PLOT]: ['按组并排比较多个系列', 'grouped bar'],
  [plots.BASIC_SCATTER_PLOT]: ['查看两列数值的关系', 'scatter 回归'],
  [plots.THREE_D_SCATTER_PLOT]: ['查看三列数值的空间关系', '3d scatter'],
  [plots.BASIC_BOX_PLOT]: ['查看分布、中位数与离群值', 'boxplot 箱形图'],
  [plots.QQ_PLOT]: ['将样本分位数与理论分位数比较', 'qq 正态性'],
  [plots.BASIC_PIE_PLOT]: ['展示各类别占比', 'pie'],
  [plots.WORD_CLOUD_PLOT]: ['按出现频率展示关键词', 'word cloud'],
  [stats.WELCH_ANOVA]: [
    '独立组方差不齐，Games–Howell 比较',
    'welch anova 不等方差 多组 games howell',
  ],
  [stats.ANCOVA]: ['控制前测等协变量后比较均值', 'covariance 调整均值 干预'],
  [stats.MANOVA]: ['比较多个因变量，可加协变量', 'mancova 多元协方差分析 多变量'],
  [stats.SHAPIRO]: ['按列或按组检验正态性', 'sw shapiro wilk'],
  [stats.PARTIAL_CORRELATION]: ['控制相同协变量后的 Pearson 相关', 'partial correlation 控制变量'],
  [stats.CORRELATION_DIFFERENCE]: ['比较两独立组的 Pearson 相关', 'Fisher z 两组相关比较'],
  [stats.MCNEMAR]: ['两次二分类测量的变化', '配对卡方 麦克尼马'],
  [stats.KAPPA]: ['两位评分者的分类一致性', 'κ 评分者 加权 kappa'],
  [stats.ICC]: ['连续评分的绝对一致性与相对一致性', '评分者信度 组内相关 intraclass'],
  [stats.ITEM_ANALYSIS]: ['题总相关、删除后 α 与区分度', 'CITC 难度 反向计分 题目分析'],
  [stats.LOGISTIC]: ['二元、有序或多项分类结果', '逻辑回归 logit 二分类 多分类 比例优势'],
  [stats.ROC]: ['AUC、敏感度、特异度与阈值', '诊断曲线 灵敏度 Youden'],
  [stats.MULTILEVEL_MODEL]: [
    '学生、班级等二层嵌套数据',
    'hierarchical linear model multilevel HLM 零模型 随机截距 随机斜率 组均值中心化 跨层交互',
  ],
  [stats.LINEAR_MIXED_MODEL]: [
    '比较长表中不同组的变化轨迹',
    'longitudinal linear mixed model 追踪 日记 重复测量 随机斜率 线性混合模型 时间 序列相关 AR(1)',
  ],
  [stats.LATENT_PROFILE]: [
    '从多个连续指标识别不同剖面',
    'latent profile analysis 高斯混合 分类 分群 剖面图 后验概率 熵 LPA',
  ],
  [stats.MODERATED_MEDIATION]: [
    '条件间接效应与调节中介指数',
    '调节中介 第一阶段 第二阶段 moderated mediation PROCESS 模型7 模型14',
  ],
  [stats.STRUCTURAL_EQUATION_MODEL]: [
    '观测或潜变量路径与多组比较',
    '结构方程 路径分析 潜变量中介 多组 lavaan path analysis structural equation modeling',
  ],
  [stats.DESCRIPTION]: ['均值、标准差、分位数等', 'descriptive'],
  [stats.FREQUENCY]: ['类别占比与预期分布', 'frequency 卡方 chi square 拟合优度'],
  [stats.CROSS_TAB]: ['列联表、Fisher 精确检验与效应量', '卡方 chi square cramer phi 费舍尔'],
  [stats.ONE_SAMPLE_T_TEST]: ['将样本均值与指定值比较', 'one sample t test'],
  [stats.TWO_SAMPLE_T_TEST]: ['比较两个独立组的均值', 'independent t test'],
  [stats.PEER_SAMPLE_T_TEST]: ['比较同一批被试的两次测量', 'paired t test 前后测'],
  [stats.WELCH_T_TEST]: ['比较方差不等的两个独立组', '独立样本 t 检验'],
  [stats.ONE_WAY_ANOVA]: ['一个组间因素，比较多组均值', 'one way anova Tukey Kramer'],
  [stats.PEER_ANOVA]: [
    '同一批被试的多次测量',
    '重复测量 repeated anova 被试内 Mauchly 球形性 GG HF',
  ],
  [stats.TWO_WAY_ANOVA]: ['两个组间因素与交互作用', 'two way anova 双因素 析因 简单效应'],
  [stats.MIXED_ANOVA]: ['组别 × 时间，比较各组变化', 'mixed anova 干预 重复测量 前后测'],
  [stats.MANN_WHITNEY]: ['两个独立样本的秩和检验', '两独立 非参数 wilcoxon'],
  [stats.WILCOXON]: ['两个配对样本的差值', '两相关 非参数 符号秩'],
  [stats.KRUSKAL_WALLIS]: ['三个及以上独立样本', '多独立 非参数 kw'],
  [stats.FRIEDMAN]: ['三次及以上配对测量', '多相关 非参数 重复测量'],
  [stats.KOLMOGOROV_SMIRNOV_TEST]: ['使用 Lilliefors 校正', '正态性 Kolmogorov Smirnov'],
  [stats.KURTOSIS_SKEWNESS]: ['检验分布的峰度与偏度', '正态性 skewness kurtosis'],
  [stats.LEVENE_TEST]: ['按均值或中位数比较方差', '方差齐性'],
  [stats.PEARSON_CORRELATION_TEST]: ['数值变量间的线性关联', '皮尔逊 零阶 积差'],
  [stats.SPEARMAN]: ['按秩计算单调关联', '斯皮尔曼 秩相关 非参数'],
  [stats.ONE_LINEAR_REGRESSION]: ['用一个自变量预测结果', 'linear regression'],
  [stats.MULTI_LINEAR_REGRESSION]: [
    '同时、逐个或逐步纳入自变量',
    'ols regression 逐步回归 序列回归 HC3 影响点 Cook',
  ],
  [stats.BLOCK_REGRESSION]: [
    '按块纳入自变量，比较 ΔR²',
    '层次回归 分层回归 hierarchical regression',
  ],
  [stats.SIMPLE_MEDIATOR_TEST]: ['一个中介变量，Bootstrap 区间', 'simple mediation 中介分析'],
  [stats.MULTIPLE_MEDIATION]: [
    '并行、链式、协变量与组间差异',
    '平行中介 串联中介 serial parallel mediation bootstrap 控制变量',
  ],
  [stats.MODERATION]: [
    '交互图、简单斜率和显著区间',
    '调节效应 moderation JN Johnson-Neyman 探查点',
  ],
  [stats.CORR_RELIABILITY]: ['比较两次测验或两份复本', '重测信度 复本信度 reliability'],
  [stats.HALF_RELIABILITY]: ['比较两半题目的得分', 'split half reliability'],
  [stats.HOMO_RELIABILITY]: ['内部一致性，α 与 ω 系数', 'cronbach alpha omega reliability'],
  [stats.EFA]: ['KMO、平行分析、旋转与载荷', '探索性因子分析 Bartlett 碎石图 共同度 效度'],
  [stats.CFA]: [
    '测量等价性、组合信度与潜均值',
    '验证性因子分析 lavaan 测量不变性 效度 HTMT CR AVE',
  ],
}
function normalize(value: string) {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s'’–\-()]/g, '')
}

export function groupFor<T extends string>(groups: Record<string, T[]>, item: T) {
  return Object.keys(groups).find((key) => groups[key].includes(item)) ?? ''
}

export function searchMethods<T extends CatalogMethod>(groups: Record<string, T[]>, query: string) {
  const terms = query.trim().split(/\s+/).map(normalize)
  const results = Object.entries(groups).flatMap(([name, items]) =>
    items.filter((item) => {
      // 保留不同别名的边界，避免 serial parallel 连写后误命中 LPA。
      const [summary, aliases] = methodDetails[item]
      const text = [item, name, summary, ...aliases.split(/\s+/)].map(normalize)
      return terms.every((term) => text.some((word) => word.includes(term)))
    }),
  )
  const priority = (item: T) => terms.filter((term) => normalize(item).includes(term)).length
  return results.toSorted((a, b) => priority(b) - priority(a))
}
