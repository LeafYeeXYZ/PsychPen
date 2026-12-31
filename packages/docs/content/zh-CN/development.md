# PsychPen 开发文档

## 项目结构

| 路径                                      | 用途                                             |
| ----------------------------------------- | ------------------------------------------------ |
| `src/components`、`src/styles`            | React 工作区、数据表格、图表和报告               |
| `src/hooks`                               | 页面导航、浏览器存储、主题和 AI 配置             |
| `packages/psychpen/src/core`              | 统计分布、检验、回归、因素分析、混合与结构模型   |
| `src/lib/study`、`src/lib/records`        | 变量说明、计分与追踪核查、处理步骤、历史与复算   |
| `src/lib/plots`                           | 绘图选项、有效样本、分类汇总、散点拟合           |
| `src/lib/sheet`                           | 九种格式的导入与四种格式的导出                   |
| `src/lib/calculates`                      | 数据清洗、表达式、统计报告、换算和计算 Worker    |
| `src/agent`、`src/tools`                  | 流式对话、工具校验执行、逐项确认与自定义导出沙箱 |
| `worker/index.ts`、`cloudflare.config.ts` | Cloudflare Worker 入口与静态资源配置             |
| `scripts`、`public/_headers`              | 构建插件、体积统计及响应头                       |
| `tests`                                   | 前端、Worker 和集成测试                          |
| `packages/psychpen/tests`                 | 统计库单元测试和独立参考脚本                     |
| `packages/psychpen/benchmarks`            | 统计基准、固定版本的公开数据集和参考结果         |

统计和文件处理的实现已分别从 [PsychLib 1.24.3](https://github.com/LeafYeeXYZ/PsychLib/tree/4f2cc44327f6c6dbfb7eea3608bb0266838112db) 和 [PsychSheet 1.0.8](https://github.com/LeafYeeXYZ/PsychSheet/tree/1b003c5aeebd321ed638985b8027f74f8ce4fc2b) 迁入本仓库，沿用 [GPL-3.0](../../../../LICENSE)。开发、测试与部署均无需安装这两个归档项目。DTA 读取使用随 PsychSheet 分发的 [SheetJS DTA](https://docs.sheetjs.com/docs/constellation/dta/) 0.0.2，保留有符号数值修正。SAV 读取基于 [savvy](https://github.com/mhermher/savvy) 的浏览器适配版。[SheetJS 许可](../../../../public/licenses/sheetjs.txt) 和 [savvy 许可](../../../../public/licenses/savvy.txt) 随站点发布。Vite 在构建时生成 `/licenses/dependencies.md`。

Tukey 和 Games–Howell 在 `packages/psychpen/src/core/distribution/range.ts` 中共用学生化极差分布，参考 jstat-esm 2.0.2，保留 [jStat 许可](../../../../public/licenses/jstat.txt)。t 分布分位数由同一套尾部概率反查。修改分布函数后请核对[R 结果](verification.md)和[统计性能对照](benchmarks.md)。

`pnpm-workspace.yaml` 的补丁处理 Numbers 负数写入。升级上游库时请核对补丁和导出结果。`public/fonts` 包含 Maple Mono、寒蝉圆黑体及其 OFL 许可。首页用 PsychPen Round 常用字子集，工作区按需加载 `src/styles/chill.css` 声明的中文分片。

## 开发说明

请使用 Node.js 24.22.0 或更高版本和项目指定的 pnpm 12.29.0。项目采用 Vite+，由 `vite.config.ts` 统一配置 React Compiler、Tailwind CSS、格式化、类型感知 lint 和暂存区检查。以下命令均在项目根目录运行。

```sh
pnpm install --frozen-lockfile
pnpm exec vp config --hooks --no-agent
pnpm run check
pnpm run dev
```

`pnpm run check` 依次运行 `cf workers types`、`vp fmt` 和 `vp lint`，会写入格式化结果和本地生成的类型。已安装 Vite+ CLI 时也可使用 `vp run check` 和 `vp dev`。提交前会通过 `.vite-hooks/pre-commit` 运行 `vp staged`。

| 任务                                                        | 命令                                      |
| ----------------------------------------------------------- | ----------------------------------------- |
| 检查格式，不改写文件                                        | `pnpm exec vp fmt --check`                |
| 执行含类型检查的 lint                                       | `pnpm run lint`                           |
| 运行自动化测试                                              | `pnpm test`                               |
| 离线检查类型、格式、测试、构建及体积                        | `pnpm run ci`                             |
| 构建后对比网页、Worker 和 npm 包体积                        | `pnpm run ci:size`                        |
| 在 Chromium 和 WebKit 各检查十轮                            | `pnpm run ci:browser`                     |
| 核对 R 输出，在临时目录重建独立参考值                       | `pnpm run ci:accuracy`                    |
| 与上一发布版交替比较耗时                                    | `pnpm run ci:bench`                       |
| 检查发布信息，运行完整 CI、浏览器、精度和性能检查并模拟部署 | `pnpm run ci:release`                     |
| 构建并本地预览                                              | `pnpm run build`，随后 `pnpm run preview` |
| 汇总前端源代码到 `scripts/code.md`                          | `node scripts/genCodeMd.ts`               |

安装依赖后，日常 CI 用当前代码离线复算公开数据的统计结果，与保存的独立参考值逐项核对。首次运行浏览器测试前执行 `pnpm exec playwright install chromium webkit`。GitHub Actions 在拉取请求及推送到 main 时运行相同的 CI 和浏览器检查。

`ci:size` 对照 `scripts/size-baseline.json` 报告变化。确认体积变化合理后，可在网页和统计库构建完成后运行 `node scripts/size.ts --update` 和 `node scripts/package-size.mjs --update` 更新基线。`ci:release` 不发布软件。创建标签后可运行 `node scripts/check-release.mjs --tag` 核对当前提交。

### 工作区与发布

- 提交标题和正文统一用英文，遵循 Conventional Commits，例如 `feat(stats): add a public correlation API`。
- [CHANGELOG.md](../../../../CHANGELOG.md) 用英文逐版撰写，最新版本在前。版本号链接到 GitHub 版本对比页，后接发布日期（`YYYY-MM-DD`）。GitHub Release 复用对应版本的内容。
- 有不兼容变更时，先在 **Breaking changes** 中说明迁移步骤。其余影响用户的变化按需归入 **Added**、**Changed**、**Fixed** 或 **Removed**。复算结果可能变化时，说明适用条件和影响。省略提交清单、内部重构和重复的导航链接。
- 统计计算和[公开 API](https://psychpen.leaf.place/docs/zh-CN/api/)放在 `packages/psychpen` 中。网页通过 `psychpen-source` 条件直接使用同一份 TypeScript 源码，界面状态、浏览器 Worker、报告和导出留在应用层。
- `pnpm run test:package` 构建 ES 模块和类型声明，在临时目录离线安装压缩包，检查无 DOM 和 Node 类型时的编译结果、公开入口和运行时依赖。`node scripts/package-size.mjs` 测量按需导入的体积。
- 同步更新根目录和统计包的版本、包内 README 的许可文件版本链接、英文引用及双语文档。为发布提交创建与两处版本一致的附注标签 `vX.Y.Z`。发布前运行 `pnpm run ci`，在 `packages/psychpen` 下执行 `npm pack`，检查后发布这份压缩包。最后在工作区外验证 `npm install psychpen`。

### Wasm 并行计算

- 每个 Worker 使用独立的 Wasm 实例和线性内存。网页无需开启跨源隔离。
- 根据计算量、可用核心数和内存自动选择线程数，每项分析最多使用 8 个计算线程。协调线程生成 Bootstrap 索引或推进 EFA 随机数序列时也计入总数。等待 WLSMV 分块计算或潜在剖面拟合时，只计实际计算的 Worker。
- 网页由分析任务的 Worker 调度子线程。统计包保留同步 API，运行环境支持时使用内置的 `worker_threads`，在浏览器中直接调用同步 API 时使用单线程。并行执行失败时回退到单线程。
- 保持随机数序列不变，按原抽样、起点或分块顺序汇总结果。在同一运行环境中固定种子，核对多线程和单线程的结果完全一致。

统计包内置已编译的 Wasm SIMD 模块。修改 `packages/psychpen/wasm` 下的 C 源码或头文件后，将 Zig 0.14.1 加入 PATH，运行 `node packages/psychpen/wasm/build.mjs`，一并提交包内重新生成的 `src/core/kernels.ts`。保留 TypeScript 回退实现，并核对启用和禁用 WebAssembly 时的结果。

### 中英文界面

菜单和复算文件使用固定标识。界面用 `useText()` 或 `menuName`，计算和导出用 `tx`。列名、原始值、表达式和历史报告保持原文。通过占位符插入用户输入，按语言调整语序。新建计算 Worker 时使用 `psychpen-` 加当前语言，浏览器测试覆盖两种语言的报告及导出。

新增方法时同步维护中英文名称、摘要、数据要求和操作说明。发布时同步更新两个 README 的英文引用和 [CITATION.cff](../../../../CITATION.cff) 中的版本、日期及链接。

### 写作规范

- 中英文文档、界面和报告都要简洁明确。删去重复内容、空话和“仅供参考”等套话。
- 在统计库入口逐项列出公开导出，仅供内部使用的辅助函数留在库内。
- 用 JSDoc 说明每个公开 API、成员和重载签名。每项说明先写英文，空一行再写含义一致的简体中文。
- 逐一说明参数和类型参数，包括回调函数和返回函数的参数。按需说明默认值、约束、单位、边界情况、返回值和异常，避免复述签名。
- 其他注释一律用英文，仅在代码本身难以表达约束、设计理由或风险时保留。
- 只写读者在此处需要的信息。删去开发过程和仅为展示工作量而保留的细节。
- README 开头只介绍核心功能。操作步骤和界面细节放在使用手册里。
- 对比结果先写总体结论和少量代表性数字。个例和测试条件放在明细中。例外占多少篇幅，取决于它对结论的影响。
- README 的基准测试只使用公开数据集。构造数据仅用于边界测试，在[补充验证](accuracy.md#补充验证)中单独说明。
- 软件名统一写作 PsychPen、R 和 webR。用 R 核对结果，webR 只参与计时。选定模型和估计方法后保留各自的默认设置。图中写明比较的是哪些统计量。
- 统计报告、工具输出和导出文件先写结果及其含义，省略实现细节。
- 只说明影响结果解读的异常或限制，写清具体影响。

### 统计实现与验证

见[发布前检查](verification.md)、[性能](benchmarks.md)和[计算精度](accuracy.md)，包含浏览器十轮资源检查、R 参考值重建、计算基准、包体和生产环境验证。

[统计方法一览](statistics.md)列出各入口和使用场景。`src/lib/methods.ts` 统一统计入口的稳定编号、目录顺序、搜索别名、操作说明、数据形态。新增方法时保持旧编号和旧步骤可用，注册专用懒加载表单和助手工具。统计表单和助手共用 `src/lib/calculates` 下的报告函数。在计算层生成表格原值与 Markdown，图表仅传递渲染参数。编排、电子表格和 Word 导出见 `src/lib/publication`，导出后终止 Worker 并释放临时图表。

65 个统计入口和检验力工具均在浏览器中计算。多因素方差分析、多因素重复测量方差分析、简单中介、多重中介、有调节的中介、潜在剖面、总 Omega、EFA、HLM、LMM、CFA、SEM 与自定义模型按次创建计算 Worker。`src/lib/calculates/task.ts` 的 `runWorker` 在完成、失败、中止或页面离开时移除监听并终止实例。常规小型计算直接运行。潜在剖面的后验概率 CSV 只在当前统计结果中持有。

CFA、SEM 通过 `latentColumns` 选取数值列和分组，移交数组缓冲区，保留组内行序。自定义模型将用到的数据列或样本矩和模型设定交给同一类 Worker。`packages/psychpen/src/core/latent` 共同处理定标、约束、无环路径、缺失模式与推断。估计前检查矩阵大小，缺失模式繁多或有序题权重矩阵过大时会给出提示。连续模型用解析导数，FIML 按缺失模式共享充分统计量。有序模型使用阈值、多分相关和有序与连续变量间的相关。重抽样以组内整行为单位，完整观测且没有残差相关的递归路径模型可按方程求解，其余模型逐次重拟合。

前端和统计库测试共用 `packages/psychpen/benchmarks/datasets` 中的公开数据。在 `packages/psychpen` 内运行 `pnpm test`，无需前端代码。前端通过统计库的公开入口调用算法。跨模块测试放在 `tests/*.integration.test.ts`。

在仓库根目录用 `pnpm run test:lib`、`pnpm run test:web`、`pnpm run test:integration` 和 `pnpm run test:docs` 分别运行统计库、前端、集成和文档测试。`pnpm test` 运行全部测试，最多并行执行三个文件。日常 CI 无需安装 R 或下载统计扩展包。用 `pnpm run ci` 连同类型、格式和构建一起检查。另可使用本机 R、lavaan、semTools、jsonlite 执行 `node packages/psychpen/tests/latentReference.ts`，重建并核对 CFA 与 SEM 的[参照结果](verification.md#验证性因素分析与结构方程)。R 脚本只用于测试。

### 新增统计方法

- 导出函数与类型，验证安装后的 npm 包，测试常规和异常输入。
- 接入表单、默认设置、参数检查、报告及助手工具。用同一示例检查中英文记录保存、复算和导出。
- 新增或修改公开 API 时，同步更新双语指南和[文档注释](#写作规范)，并[构建和检查文档](#文档)。
- 在 `tests/fixtures/methods.ts` 添加示例参数。在 `tests/fixtures/methodCoverage.ts` 将固定编号关联到公开函数和基准用例。没有适用的公开基准时，在此注明原因。
- 核对独立参考值和 R 结果，按适用范围更新公开基准及汇总。

### 更新基准

README 只统计公开数据。构造用例在[补充验证](accuracy.md#补充验证)中单独说明。版本间对比不更新公开计时。

- 日常开发只运行相关测试。优化性能时用 `pnpm run ci:bench Factorial` 等命令，与上一发布版交替比较 7 轮耗时。脚本通过 Git 和 tar 加载旧版，可用 `BENCH_BASE` 指定其他可信的本地版本。增幅超过中位绝对偏差时，按下文的耗时标准复核。BIG5 仅在指定 `WLSMVBig5`、`LPABig5` 或 `BIG5` 时运行。
- [更新公开计时](benchmarks.md#更新计时)时，默认只重测 PsychPen。公共代码修改后，覆盖所有受影响的用例。新增用例或对照条件变化时，对受影响的用例用 `--full` 重测三个引擎。大版本发布前重测全部用例。
- 数值结果变化时，重建独立参考值。安装[基准依赖](accuracy.md#复核方法)，包括 mpmath 和 R 包 carData、car、afex、emmeans、psych、GPArotation。用 `pnpm run ci:accuracy` 核对 BIG5 以外的参考文件、多因素方差分析边界用例及[量表开发模型](accuracy.md#量表开发复核)。BIG5 按[单独的复核步骤](accuracy.md#复核-big5)检查。同步双语表格、图表和 README 汇总后运行 `pnpm run test:docs`。

### 数值精度与性能

对条件良好的常规数据，每项统计量只设一个误差上限。用 x 表示计算结果，r 表示独立参考值。舍入前逐项检查 `|x − r| / max(1, |r|)`。[公开基准](accuracy.md#数值精度与-r-对照)用相同的参考值和上限分别核验 PsychPen 和 R 默认结果。两者之间的绝对差单独报告。

| 统计量或方法                             | 误差上限 |
| ---------------------------------------- | -------: |
| 计数、样本量、整数自由度、确定的离散选择 |        0 |
| 所有连续统计量                           |    10⁻¹² |

#### 如何验收

- 使用相同的输入、样本和估计量。优先用公式或有限枚举求得直接计算值，其余用独立的高精度数值解。两类参考值都用 100 位十进制精度计算，再用 150 位复算。非零结果的相对差不得超过 10⁻³⁰，零值须完全一致。迭代法还要检查收敛性、可行性和解的性质，接近零时检查绝对残差。缺少可靠参考值时标明未验证。
- 对数似然、AIC 和 BIC 先除以样本量。极小概率另查相对误差或对数尾概率，区分超出浮点表示范围和提前下溢。比较前对齐因子方向、类别标签和定标。重抽样固定抽样索引。病态问题、边界解、近似公式和模拟误差单独报告。
- 超限时记录具体统计量，检查定义、条件数和实现。达标后优先保持速度和稳定性。

#### 如何权衡耗时

在同一台机器上预热，交替测量新旧实现。短调用批量计时，区分完整调用和局部计算。按数据集报告绝对耗时、配对耗时增幅的中位数及波动。增幅超出计时噪声时，按下表判断。

| 耗时增幅            | 采用条件                                   |
| ------------------- | ------------------------------------------ |
| 不超过 2%           | 有明确收益                                 |
| 超过 2%，不超过 5%  | 精度或稳定性明显改善                       |
| 超过 5%，不超过 10% | 仅考虑当前精度尚未达标的方法               |
| 超过 10%            | 优先换用其他算法，或只对需要的结果追加计算 |

### 绘图

分箱、密度、区间和趋势拟合属于统计包。网页在 `src/lib/plots` 校验选列，生成图形和表格，预览和导出共用坐标与文字。图表下方的数据表和导出文件使用相同的数值。历史报告通过 `src/lib/publication/chart.ts` 使用同一绘图逻辑。

运行 `node packages/psychpen/tests/plotReference.ts` 与本机 R 对照。在两个浏览器引擎中运行 `/tests/browser.html`，核对中文、英文、旧图保护、嵌入字体、PNG 尺寸、报告导出和切页后的资源释放。

## 文档

在 `packages/docs/guides.mjs` 登记章节。「快速开始」独立列出，其余章节按「统计库」和「网页应用」分组。「性能」和「计算精度」分别成篇。

README 中的用户文档链接指向[中文版](https://psychpen.leaf.place/docs/zh-CN/)和[英文版](https://psychpen.leaf.place/docs/)。在 `packages/docs/content/` 及其 `zh-CN/` 子目录分别编辑英文和简体中文 Markdown。正文只保留与上下文相关的链接，章节导航、页内目录、语言切换和返回首页由网站统一提供。

TypeDoc 完全根据 `packages/psychpen` 的公开导出和双语 JSDoc 生成 [API 参考](https://psychpen.leaf.place/docs/zh-CN/api/)。首页只列模块入口和简短摘要。用法、注意事项和示例写入对应的文档注释，不另行维护 Markdown 版 API 手册、函数清单或参数表。

修改后运行 `pnpm run docs:build`，检查双语注释、生成页面和站内链接。调整导航或布局时，在桌面端和移动端查看中英文页面。

开发指南和发布检查只在仓库维护。`pnpm run build` 包含文档构建，生成的 `public/docs/` 不提交。开发时首次打开 `/docs/` 会补齐缺失的文档。

## 部署到 Cloudflare Workers

`cloudflare.config.ts` 将 Worker 命名为 `psychpen`。应用通过 Cloudflare Vite 插件生成 `.cloudflare/output/v1`，使用 [Workers Static Assets 的静态文件优先路由](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)。工作区在页面内切换，不需要路径回退。缺失的脚本和其他未知路径由 Worker 返回带 `Cache-Control: no-store` 的 404。静态文件的[响应头](https://developers.cloudflare.com/workers/static-assets/headers/)由 `public/_headers` 和构建插件生成。

运行 `pnpm run deploy:check` 可在本地构建并演练部署，不上传文件。首次发布前，用 `pnpm exec cf auth login` 登录并核对目标账户，再运行 `pnpm run deploy` 构建并发布。

生产站 [psychpen.leaf.place](https://psychpen.leaf.place) 使用 [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) 连接 `LeafYeeXYZ/PsychPen`。推送到 `main` 会自动触发构建，其他分支不发布到生产站。`pnpm run ci` 先生成 Workers 类型，检查格式、lint 和类型，再执行测试并构建。任一步失败都会阻止本次发布。

| Workers Builds 设置 | 值                                                     |
| ------------------- | ------------------------------------------------------ |
| 生产分支            | `main`                                                 |
| 根目录              | `/`                                                    |
| 构建命令            | `pnpm install --frozen-lockfile && pnpm run ci`        |
| 部署命令            | `pnpm exec cf deploy --prebuilt --mode production`     |
| 构建变量            | `SKIP_DEPENDENCY_INSTALL=true`，`NODE_VERSION=24.22.1` |
| pnpm 版本           | 由 `package.json` 的 `packageManager` 锁定             |

自定义域名在 Cloudflare 的「域和路由」中绑定到 `psychpen`，`workers.dev` 和预览 URL 已关闭。正常运行无需 D1、KV、R2 或服务端模型密钥。

首次连接仓库或轮换凭据时，在 Worker 的「设置 → 构建 → API 令牌」中选择有效的[用户 API 令牌](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)。Workers Builds 目前不支持账户所有的令牌。若构建在安装依赖前提示令牌失效，更新令牌后可在构建记录中重试原提交。无需将密钥写入仓库或 GitHub Actions。

部署后检查首页公开数据集和 `/build/missing.js` 的 404 响应。执行 `node scripts/size.ts` 核对入口体积及旧运行时目录是否残留。AI 导出沙箱由构建插件生成，保留对应的静态文件与内容安全策略。
