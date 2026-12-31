# 性能

在 Apple M3 上预热后，PsychPen 在 22 个公开数据集的 **96 组测试中均快于 R 和 webR**。

[前 94 组耗时](../../../psychpen/benchmarks/results/package-benchmarks.csv) · [BIG5 耗时](../../../psychpen/benchmarks/results/big5-benchmarks.csv) · [数据与模型](#数据与模型) · [复核方法](#复核方法) · [计算精度](accuracy.md)

## 计算速度

以 R 预热后的单次耗时中位数衡量计算负载。将 96 组测试按耗时从长到短分为高、中、低三档，每档 32 组。R 和 webR 共用这一分组。每组的加速倍数为 R 或 webR 的耗时中位数除以 PsychPen 的耗时中位数。各档和总体分别取所含测试的加速倍数中位数。

| 计算负载 | 测试组数 | 相对 R 的中位加速 | 相对 webR 的中位加速 |
| -------- | -------: | ----------------: | -------------------: |
| 高       |       32 |             42.9× |                 160× |
| 中       |       32 |             19.3× |                 108× |
| 低       |       32 |             15.4× |                 111× |
| 总体     |       96 |             20.3× |                 124× |

下图比较 8 种统计分析预热后的单次耗时中位数。每组都以 PsychPen 为 1 倍，与 R 和 webR 对照。每组单独设定刻度，柱子越短，计算越快。

[![八组统计分析的单次耗时与相对 PsychPen 的耗时倍数](../../../../readme/performance.svg)](../../../../readme/performance.svg)

## 全部结果

N 为有效样本量。加速倍数为 R 或 webR 的耗时除以 PsychPen 的耗时。

| 方法 · 数据集                          |      N | 相对 R | 相对 webR |
| -------------------------------------- | -----: | -----: | --------: |
| 描述统计 · Vocab                       | 30,351 |  42.5× |      112× |
| 扩展描述统计 · NeuroCog                |    242 |  14.9× |      105× |
| 箱线图 · VerbAgg                       |    316 |  19.1× |      125× |
| 正态 Q–Q 图 · VerbAgg                  |    316 |  13.6× |     77.4× |
| 一维 K-means · Vocab                   | 30,351 |   6.8× |     38.3× |
| 拟合优度 · NeuroCog                    |    242 |  24.6× |      124× |
| 独立性检验 · NeuroCog                  |    242 |  58.3× |      315× |
| Fisher 精确检验 · VerbAgg              |    316 |   294× |     1940× |
| 精确二项检验 · NeuroCog                |    242 |  10.8× |     56.1× |
| 两独立样本比例检验 · VerbAgg           |    316 |   213× |     1210× |
| McNemar 检验 · schizophrenia2          |     38 |   343× |     1750× |
| 单样本 t 检验 · sat.act                |    687 |  14.4× |      112× |
| 独立样本 t 检验 · NeuroCog             |    242 |  19.8× |      136× |
| 配对 t 检验 · VocabGrowth              |     64 |  22.1× |      139× |
| Welch t 检验 · NeuroCog                |    242 |  21.8× |      155× |
| 单样本 Z 检验 · NeuroCog               |    242 |  7.97× |     35.8× |
| 独立样本 Z 检验 · NeuroCog             |    242 |  9.85× |     54.4× |
| 单总体方差检验 · NeuroCog              |    242 |  5.52× |     37.2× |
| 方差比 F 检验 · NeuroCog               |    242 |    11× |     67.2× |
| Mood 中位数检验 · NeuroCog             |    242 |  16.8× |     96.3× |
| Cochran Q 检验 · ADHD_df               |    355 |  1980× |    12300× |
| 双样本 K–S 检验 · NeuroCog             |    242 |  20.9× |      124× |
| Mann–Whitney U · NeuroCog              |    242 |  61.6× |      223× |
| 符号检验 · WordMemory                  |     10 |  16.4× |     96.9× |
| Wilcoxon 符号秩 · WordMemory           |     10 |  30.8× |      183× |
| Kruskal–Wallis · NeuroCog              |    242 |  39.3× |      147× |
| Friedman 检验 · VocabGrowth            |     64 |  1000× |     5880× |
| 配对 t 检验样本量 · VocabGrowth        |     64 |    19× |      104× |
| Shapiro–Wilk · sat.act                 |    687 |  4.89× |     21.4× |
| Lilliefors · sat.act                   |    687 |  5.69× |     28.7× |
| 偏度与峰度 · sat.act                   |    687 |  6.12× |       48× |
| Levene 检验 · NeuroCog                 |    242 |  16.4× |     91.8× |
| 单因素方差分析 · NeuroCog              |    242 |  25.9× |      173× |
| Welch 方差分析 · NeuroCog              |    242 |  66.1× |      435× |
| 重复测量方差分析 · VocabGrowth         |     64 |   227× |      666× |
| 双因素方差分析 · NeuroCog              |    242 |  41.1× |      248× |
| 双因素方差分析 · MockJury              |    114 |  55.3× |      328× |
| 多因素方差分析 · HS1939                |    300 |  11.7× |      124× |
| 多因素重复测量方差分析 · WordMemory    |     10 |  64.6× |      326× |
| 混合设计方差分析 · anorexia            |     72 |  96.3× |      577× |
| 协方差分析 · anorexia                  |     72 |  39.2× |      247× |
| 多元方差分析 · NeuroCog                |    242 |  19.7× |      101× |
| 多元方差分析 · AddHealth               |  4,344 |  4.46× |     13.5× |
| Tukey 事后比较 · Friendly              |     30 |   367× |     1150× |
| Games–Howell 事后比较 · Friendly       |     30 |   529× |     1030× |
| Holm 与 BH 校正 · Friendly             |     30 |  47.6× |      325× |
| 点二列相关 · NeuroCog                  |    242 |  10.9× |     70.4× |
| φ 系数 · VerbAgg                       |    316 |  54.2× |      384× |
| Kendall 和谐系数 W · sleep_disorder_df |     82 |  24.1× |      112× |
| Pearson 相关 · sat.act                 |    687 |  19.4× |      154× |
| Pearson 相关 · Vocab                   | 30,351 |  4.38× |     72.3× |
| Kendall 等级相关 · NeuroCog            |    242 |  10.3× |     67.8× |
| Spearman 相关 · sat.act                |    687 |  5.99× |     32.2× |
| Spearman 相关 · Vocab                  | 30,351 |  14.8× |     34.2× |
| 偏相关 · sat.act                       |    687 |  7.38× |     37.7× |
| 独立相关系数比较 · sat.act             |    687 |  11.9× |      109× |
| 一元回归 · Vocab                       | 30,351 |  22.7× |     70.7× |
| 多元线性回归 · sat.act                 |    687 |  8.08× |       38× |
| 二次趋势 · StressAnxiety               |    166 |  30.3× |      154× |
| 向前选择 · sat.act                     |    687 |  12.1× |     59.5× |
| 分层回归 · sat.act                     |    687 |    18× |     93.1× |
| 二元 Logistic · NeuroCog               |    242 |  11.8× |     49.2× |
| 有序 Logistic · bfi                    |  2,694 |  13.6× |     44.5× |
| 多项 Logistic · NeuroCog               |    242 |  3.73× |      8.7× |
| ROC 曲线 · NeuroCog                    |    242 |  22.2× |      166× |
| 随机截距模型 · MathAchieve             |  7,185 |  38.4× |     70.7× |
| 随机斜率模型 · sleepstudy              |    180 |  82.2× |      278× |
| 简单中介 · NeuroCog                    |    242 |  37.4× |      193× |
| 平行中介 · NeuroCog                    |    242 |  19.2× |     75.2× |
| 调节分析 · NeuroCog                    |    242 |  4.97× |     26.4× |
| 调节中介 · Garcia                      |    129 |  13.8× |     53.1× |
| 组内相关系数 · VocabGrowth             |     64 |   136× |      370× |
| 组内相关系数 · sleep_disorder_df       |     82 |   156× |      375× |
| Cohen’s κ · schizophrenia2             |     38 |    59× |      299× |
| 加权 κ · SexualFun                     |     91 |  37.3× |      179× |
| 项目分析 · bfi                         |  2,694 |  3.15× |     95.5× |
| 反向计分与项目分析 · small.msq         |    197 |  7.12× |       65× |
| 重测相关 · VocabGrowth                 |     64 |  20.8× |      184× |
| 分半信度 · bfi                         |  2,694 |  2.55× |     82.3× |
| Cronbach’s α · bfi                     |  2,694 |  1.52× |     68.2× |
| 二分类题 Cronbach’s α · ADHD_df        |    355 |  3.22× |      141× |
| McDonald’s ω · bfi                     |  2,694 |  2.48× |     39.2× |
| 探索性因子分析 · bfi                   |  2,694 |  3.39× |     23.8× |
| 验证性因子分析（ML） · HS1939          |    301 |  42.6× |      162× |
| 验证性因子分析（MLR） · HS1939         |    301 |  40.8× |      147× |
| 缺失数据 CFA（FIML） · bfi             |  2,800 |  77.5× |      304× |
| 有序题 CFA（WLSMV） · bfi              |  2,694 |  43.3× |      139× |
| 路径分析 · NeuroCog                    |    242 |   249× |     1050× |
| 潜变量中介 A→B→C · HS1939              |    301 |    38× |      157× |
| 潜变量中介 A→C→B · HS1939              |    301 |  46.6× |      192× |
| 认知测验串联中介 · NeuroCog            |    242 |   210× |      928× |
| 词汇测验串联中介 · VocabGrowth         |     64 |   335× |     1300× |
| 多组路径分析 · NeuroCog                |    242 |   309× |     1240× |
| 潜在剖面分析 · NeuroCog                |    242 |  7.33× |     37.3× |
| 有序题 CFA（WLSMV） · BIG5             | 19,718 |  16.2× |     30.3× |
| 潜在剖面分析 · BIG5                    | 19,718 |   4.2× |     9.85× |

## 数据与模型

各引擎按相同的行序读取同一份双精度数据。除全信息最大似然法（FIML）外，按所选变量保留完整记录。配对测量按被试编号对齐。

### 人格与能力

- [BIG5 · Open-Source Psychometrics Project, Big Five Personality Test (2014)](https://openpsychometrics.org/_rawdata/) 保留 50 题均有效的 19,718 份答卷。WLSMV 用前 30 题拟合 E、N、A 三个相关因子，每个因子 10 题。潜在剖面分析按量表反向计分，将五个分量表总分标准化，拟合一类和两类等方差模型。各引擎拟合两类模型时均用 20 个起点。PsychPen 的种子为 1234。R 和 webR 用 lavaan 拟合 WLSMV，用 BFGS 拟合潜在剖面，两类初始均值对称设置，幅度从 0.2 到 1 等距取值。
- [psych · bfi](https://vincentarelbundock.github.io/Rdatasets/doc/psych/bfi.html) 取 SAPA 项目中的 IPIP 神经质题 N1–N5。2,800 人中 106 人漏答部分题目。FIML 使用全部记录，其余分析使用 2,694 条完整记录。分半信度比较 N1 + N3 与 N2 + N4。有序 Logistic 回归用 N1、N2 预测 N5。
- [psych · sat.act](https://vincentarelbundock.github.io/Rdatasets/doc/psych/sat.act.html) 保留 700 人中 ACT、SAT 语文和数学、年龄与性别均完整的 687 人。以 20 为 ACT 检验值。偏相关控制年龄和 ACT。回归用两项 SAT 成绩和年龄预测 ACT，分层回归先纳入年龄，向前选择另考虑性别，进入标准为 p < .05。
- [carData · Vocab](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Vocab.html) 使用美国综合社会调查的教育年限和词汇成绩。词汇成绩另分为三组，与 Ckmeans.1d.dp 核对各组人数和中心。
- [heplots · VocabGrowth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/VocabGrowth.html) 使用 64 名学生八至十一年级的词汇成绩。配对检验、重测相关和样本量估计取前两次测量。双侧检验取 α = .05，目标检验力为 .80。
- [lavaan · HolzingerSwineford1939](https://lavaan.ugent.be/tutorial/cfa.html) 在表中简写为 HS1939。301 名学生的 9 项测验按 x1–x3、x4–x6、x7–x9 分为视觉、言语和速度三个相关因素。另取性别、学校、年级和 x1 均完整的 300 名学生，以 x1 为因变量拟合三因素模型。

### 实验与追踪

- [carData · Friendly](https://vincentarelbundock.github.io/Rdatasets/doc/carData/Friendly.html) 比较三种呈现条件下正确回忆的词数。事后比较用 Tukey HSD 和 Games–Howell，另对三次 Welch 检验做 Holm 和 BH 校正。
- [heplots · MockJury](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/MockJury.html) 用双因素方差分析比较不同外貌条件和案件类型下的建议刑期。
- [Stat2Data · WordMemory](https://vincentarelbundock.github.io/Rdatasets/doc/Stat2Data/WordMemory.html) 取 10 名被试对常见和罕见抽象词的回忆率，剔除一对零差值后做符号检验和精确 Wilcoxon 符号秩检验。重复测量方差分析按被试配对全部四个条件，检验抽象性、词频及其交互作用。
- [lme4 · VerbAgg](https://vincentarelbundock.github.io/Rdatasets/doc/lme4/VerbAgg.html) 每人只取 S1WantCurse 一题。按性别和二分类作答计算有向 φ 并做 Fisher 精确检验，并比较女性与男性回答 Y 的比例，特质愤怒得分用于箱线图和正态 Q–Q 图。
- [psych · Garcia](https://vincentarelbundock.github.io/Rdatasets/doc/psych/Garcia.html) 用是否抗议（prot2）预测反应恰当性评分（respappr），再预测好感度（liking）。性别歧视知觉（sexism）调节第一段路径。
- [betareg · StressAnxiety](https://vincentarelbundock.github.io/Rdatasets/doc/betareg/StressAnxiety.html) 在数据集提供的变换尺度上，用压力及其平方预测焦虑。
- [lme4 · sleepstudy](https://lme4.github.io/lme4/reference/sleepstudy.html) 使用 18 名被试各 10 天的反应时，共 180 条记录。天数为固定效应，允许随机截距和随机斜率相关。
- [nlme · MathAchieve](https://vincentarelbundock.github.io/Rdatasets/doc/nlme/MathAchieve.html) 用 160 所学校中 7,185 名学生的社会经济地位预测数学成绩，学校有随机截距。两个混合模型都用 REML 拟合零模型和目标模型。

### 认知与临床研究

- [heplots · AddHealth](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/AddHealth.html) 比较七至十二年级学生情绪低落和难以放松的频率，多元检验取 Pillai 迹。
- [heplots · NeuroCog](https://vincentarelbundock.github.io/Rdatasets/doc/heplots/NeuroCog.html) 按诊断组比较加工速度。单样本 Z 检验的假设均值为 20，总体标准差为 10，两组 Z 检验的总体标准差为 10 和 12。假设方差为 100，假设方差比为 1。Mood 检验按三组的合并中位数划分，相等值归入下方。双样本 KS 检验比较对照组和合并患者组。扩展描述统计包含加工速度的第 90 百分位数和 40 分的百分等级，Kendall τ-b 检验加工速度与注意的关联。点二列相关使用加工速度和男性指示变量。精确二项检验比较男性比例与假设值 0.6。两组检验和 ROC 曲线将两个患者组合并，对照组编码为 1。Logistic 回归以速度和年龄为预测变量。中介及路径分析依次使用速度、注意和记忆，言语成绩作为第二个中介或调节变量。潜在剖面分析使用这四个标准化指标，拟合两类等方差、类内协方差为零的模型，各用 5 个起点。
- [MASS · anorexia](https://vincentarelbundock.github.io/Rdatasets/doc/MASS/anorexia.html) 比较三个治疗组的前后测体重。协方差分析以基线体重为协变量。
- [HSAUR · schizophrenia2](https://vincentarelbundock.github.io/Rdatasets/doc/HSAUR/schizophrenia2.html) 取 44 人中基线和第 10 个月均记录思维障碍状态的 38 人，核对 McNemar 检验和 Cohen’s κ。

### 计分与信度

- [psych · small.msq](https://vincentarelbundock.github.io/Rdatasets/doc/psych/small.msq.html) 取 6 道情绪题，将 calm、relaxed 和 at.ease 反向计分。区分度比较总分最高和最低的各 27%，切点并列者平分权重。
- [NeuroDataSets · ADHD_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/ADHD_df.html) 用 355 名儿童的 18 道二分类题计算 Cronbach’s α。Cochran Q 取前三题，用 R 等价的 Friedman 检验核对。
- [NeuroDataSets · sleep_disorder_df](https://vincentarelbundock.github.io/Rdatasets/doc/NeuroDataSets/sleep_disorder_df.html) 用人工、自动和半自动三种方式测得的入睡潜伏期，核对 6 种组内相关系数（ICC）。Kendall W 比较三种方式对同一批被试的排序。
- [vcd · SexualFun](https://vincentarelbundock.github.io/Rdatasets/doc/vcd/SexualFun.html) 用 94 对夫妻的四级作答频数表计算线性和二次加权 κ。N 为配对数。

## 复核方法

### 计时

Apple M3，macOS 27.3.1，arm64。webR 0.6.1 在 Node.js 26.15.1 中运行。PsychPen 在 BIG5 上使用 Chrome 159，其余测试使用同一版本的 Node.js。R 4.6.2 使用 lavaan 0.7-4，webR 的 R 4.6.0 使用 lavaan 0.7-3。两端均用 nlme 3.1-171、nortest 1.0-4、MASS 7.3-66、nnet 7.3-21 和 Ckmeans.1d.dp 4.3.6。

前 94 组中，每个引擎单独记录首次调用，再逐步增加调用次数，直到一轮预热至少用时 25 毫秒。随后按相同次数测 7 轮，每轮用总耗时除以调用次数。[BIG5 两组](../../../psychpen/benchmarks/results/big5-benchmarks.csv)各预热 1 次，再测 7 轮，每轮调用 1 次。

首次调用可能复用先前加载的函数。webR 的时钟精度约为 1 毫秒，短时计算请参考多轮结果。

计时包括拟合和提取结果，排除启动、加载包、读文件、预先分组和制表、向 webR 传输数据及生成报告。函数附带的诊断和返回内容有别。R 和 webR 共用[前 94 组](../../../psychpen/benchmarks/run.R)和 [BIG5](../../../psychpen/benchmarks/big5.R) 的模型代码。webR 只参与计时。

### 统计设置

检验默认双侧，区间为 95%。配对 t 检验的功效计入两侧拒绝域。双因素和多因素组间方差分析采用和为零的对比与 III 型检验。平行中介和调节中介按行有放回抽样 100 次，种子为 2026，用于核对重抽样序列与区间端点。简单中介和路径分析不重抽样。

ICC 按方差分析计算，McDonald’s ω 用单因子最小残差法估计。混合模型与 R 的 nlme 对照。[独立复核](../../../psychpen/benchmarks/reliability.mjs)使用 psych 和 lme4，另查 ICC 的置信区间。

主表的探索性因素分析固定一个因素，使用最大似然法，不旋转。平行分析比较 10 组正态参照样本的第 95 百分位，种子为 2026。CFA 采用相同的题目、因素结构和估计方法，其他选项保留各自的默认设置。MLR 和 WLSMV 比较校正后的 χ²、CFI、TLI 和 RMSEA。χ² 的 p 值用 R 的 `pchisq` 直接取右尾。RMSEA 的 90% 区间直接与 lavaan 默认输出对照。MLR（含 FIML）用原始 χ² 和校正自由度反演，WLSMV 用平移缩放后的 χ² 反演，样本量减去组数。

### 数据与代码

20 份 CSV 来自[固定版本的 Rdatasets](https://github.com/vincentarelbundock/Rdatasets/tree/1dcc2bf5f955cc1224a3e1307256e1fe96b68dae/csv)，HS1939 来自 lavaan。[数据清单](../../../psychpen/benchmarks/data.mjs)核验 SHA-256 和行数。[BIG5](https://openpsychometrics.org/_rawdata/BIG5.zip) 来自 Open-Source Psychometrics Project，复核时另行校验压缩包的 SHA-256。

[变量筛选](../../../psychpen/benchmarks/data.R) · [逐项计算](../../../psychpen/benchmarks/cases.mjs) · [复核标准](../../../psychpen/benchmarks/methods.mjs)

安装上述 R 包和 jsonlite 后，在仓库根目录运行以下命令，用 PsychPen 和 R 复算并核对前 94 组的数值。基准脚本默认从 `packages/psychpen/benchmarks/datasets/` 读取数据，结果保存在 `packages/psychpen/benchmarks/results/`。可通过 `PSYCHPEN_DATA` 另行指定 Rdatasets 原始 CSV 和 BIG5 压缩包所在目录。

```sh
pnpm install --frozen-lockfile
pnpm run build:lib
node packages/psychpen/benchmarks/run.mjs --check
```

### 更新计时

只改动 PsychPen 时，在同一台机器上运行 `pnpm run build:lib`，再重测受影响的用例。默认保留 R、webR 的逐轮耗时和所有精度文件。下面的命令只更新两组方差分析的 PsychPen 耗时。

```sh
node packages/psychpen/benchmarks/run.mjs --only Factorial FactorialRM
```

用 `WLSMVBig5` 或 `LPABig5` 选择单个 [BIG5 模型](#人格与能力)，用 `BIG5` 同时选择两组。[BIG5 计时](../../../psychpen/benchmarks/big5.mjs)需要 Chrome 和 Playwright。省略 `--only` 时运行全部 96 组。只想比较新旧版本时，用 `pnpm run ci:bench` 加用例编号，保留公开计时。

默认模式不启动 R 和 webR，也不检测它们的版本。新增用例，或数据、模型参数、R、webR、依赖版本、硬件或计时方式变化时，用 `--full` 重测三个引擎。可在 `--full` 后追加 `--only` 和用例编号。以下命令在临时目录安装 webR，重测全部 96 组。

```sh
(
  set -e
  tools=$(mktemp -d)
  trap 'rm -rf "$tools"' EXIT
  npm install --prefix "$tools" webr@0.6.1
  export VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
  NODE_PATH="$tools/node_modules" node packages/psychpen/benchmarks/run.mjs --full
)
```

计时后运行 `node packages/psychpen/benchmarks/report.mjs --docs`，按[复核步骤](accuracy.md#数据与代码)格式化文档并核对双语汇总。数值结果变化时，先用 `--full` 更新默认结果并重建相应的独立参考值。另行[复核 BIG5](accuracy.md#复核-big5)。
