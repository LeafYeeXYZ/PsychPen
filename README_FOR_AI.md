# PsychPen 使用说明

[手册与文献](https://github.com/LeafYeeXYZ/PsychPen/tree/main/docs/zh-CN) · [Citation](https://github.com/LeafYeeXYZ/PsychPen#citation) · [示例](https://github.com/LeafYeeXYZ/PsychPen/blob/main/docs/zh-CN/statistics.md)

统计、绘图左上角可搜用途或缩写。手动、助手和复算共用本地计算。星号 *, **, *** 分别表示 p < .05, .01, .001。

## 数据与设置

首页选取或拖放 xls、xlsx、csv、txt、numbers、dta、sav、parquet 或 JSON 对象数组。取首表、首行列名。无数据可确认打开内置示例。导出 xlsx、csv、numbers、json。仅清本站数据。存储不可用须刷新前导出。

AI 默认关闭，顶部或对话设置可配置。本机 Ollama 地址 http://localhost:11434/v1，模型 qwen4:latest，免密钥。远程需 HTTPS 和密钥。预设 DeepSeek deepseek-flash、百炼 qwen4-max、OpenAI gpt-6.3-astra。官方 GPT-6 用 Responses，其余用 Chat Completions。所选服务接收对话、授权变量摘要、筛选条件和工具结果。换接口、模型或密钥清空对话。

## 变量

用户预览确认 SAV 标签与缺失码、量表计分和宽长转换。量表用筛选前未插值数据，先排缺失再反向。追踪先查 ID、时点重复键。

全表依次定义缺失、插值、生成子变量和统计量，再筛选。插值不分 ID，子变量保留生成时的值。分析、水平数、绘图、导出按筛选后数据。引用缺失值则排除该行或新值缺失。多值互异无众数，并列取最小。13 位毫秒时间戳按文本保留，除以 1000 转秒。

「插入变量」可搜列名，筛选或生成前预览五行。表达式用 `:::列名:::`、数字、引号字符串、算术、比较、逻辑、三元、常用 Math 与数值列 min、max、mean、mode、q1、q2、q3、std。禁赋值、全局对象与脚本。新值限数值、文本、缺失。如 `6 - :::题目2:::`、`:::分数::: >= mean(:::分数:::) ? '高' : '低'`。

## 统计与绘图

「分析记录」可搜索、编排和复算。「编排报告」可复制表格，含独立绘图的报告可导出 Word 或 Markdown。发送预览可限分享并停用工具。工具回执不含配图。修改设置或数据后需重新绘图。按需选直方图、相关热图、配对连线图、雨云图（小提琴图 rain）等。两分类一数值用分组热图，多个连续变量用散点图矩阵。

- 功效无需数据，等组填每组人数，loss 用百分数，效应量需依据。Logistic、ROC 核对目标事件。项目反向仅本报告有效。
- 数值组升序，文本中文排序。t 默认双尾 two.sided，配对 A − B，独立样本和 Welch 按页面组序。单尾 less 左、greater 右，方向不明先问。
- Pearson、Spearman、重复测量方差分析用完整行。比较超过 10000 对需减少变量或组。不等组可用 Tukey–Kramer，异方差用 Welch、Games–Howell。三次以上含三次检查球形性校正。混合设计每人一行，含组别和有序测量列。
- 原始分类不填频数，汇总填非负整数，2×2 自动双侧 Fisher。独立组用 Mann–Whitney U 或 Kruskal–Wallis，配对用 Wilcoxon 或 Friedman。正态 KS 用 Lilliefors 校正，至少 5 行，未拒绝仅表示证据不足。箱线图按 1.5 倍四分位距标离群值。
- 分块回归共用完整样本。调节先看交互，再看简单斜率和观测范围内的 Johnson–Neyman 区间。W 调节 X → M 或 M → Y 用模型 7 或 14，报告调节中介指数 Bootstrap 区间。协变量、分组、并行或有序链式用多重中介。直接与间接反向或总效应近零应分别报告效应和区间。
- HLM 二层量在 ID 内恒定，默认分解组内偏差和组均值。长表 LMM 一行一次，检查参照组、交互和随机结构。AR(1) 须整数时点且人内唯一。固定效应比较用同样本和 ML。
- LPA 每人一行连续指标，类内协方差为零。看类别规模、熵、重复命中与理论。后验概率仅本页手动下载，按筛选后行号匹配。
- EFA 可建议或比较因子数。CFA 每题单归属，强等价后比潜均值。SEM 支持无环方程、残差相关和潜变量中介，多组潜路径比较假设载荷等价。有序题 WLSMV 整行删缺失，含二分类题联合检验阈值、载荷、截距。ML 或 MLR 可选 FIML。检查收敛和异常解。
