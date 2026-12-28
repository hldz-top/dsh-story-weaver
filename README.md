---
description: "基于 DSH 的独立长篇小说创作、去 AI 味评审与持久化写作插件。"
kind: "package-bundle"
---
# DSH Story Weaver

<p>
  <a href="https://www.npmjs.com/package/dsh-story-weaver"><img src="https://img.shields.io/npm/v/dsh-story-weaver.svg" alt="npm version"></a>
  <a href="https://www.npmjs.com/package/dsh-story-weaver"><img src="https://img.shields.io/npm/l/dsh-story-weaver.svg" alt="License MIT"></a>
  <a href="https://github.com/hldz-top/dsh-story-weaver"><img src="https://img.shields.io/badge/repository-dsh--story--weaver-181717?logo=github" alt="GitHub repository"></a>
  <a href="https://www.npmjs.com/package/dsh-story-weaver"><img src="https://img.shields.io/badge/npm-dsh--story--weaver-cb3837?logo=npm" alt="npm package page"></a>
</p>

![Story Weaver — 长篇小说创作引擎](assets/screenshots/01-banner.png)

`dsh-story-weaver` 是运行在 DeepSeek Harness 中的独立长篇小说创作插件，覆盖从开书头脑风暴、题材调研、多维设定、全书大纲、章节细纲到正文创作、连贯性校验与去 AI 味审校的完整流程。全部阶段产物与运行状态持久化保存在本地，随时可以停、随时可以续。插件以 `dsh-story-weaver@1.1.1` 发布在 npm 公共仓库，DSH Desktop 与 DSH Web 均可一键安装。

## v1.1.1 更新亮点

- **原生兼容 DSH 0.4+（`0.4.0-rc.1` 起）**：升级 `engines.dsh`、全部 `@deepseek-ai/dsh-*` peerDependencies 及运行时宿主版本契约至 `>=0.4.0-rc.1 <0.5.0-0`（DSH `0.3.x` 用户请停留在 `1.1.0`）。
- **适配 DSH 0.4 系统提示词与子代理机制**：工作流引导段位切换至 `TOOLS_SDK`；写作子代理改由插件在子作用域内自挂载 `structured_output` 工具与终止守卫，兼容 DSH 0.4 移除宿主 `outputSchema` 后的子代理执行流程。

## v1.1.0 更新亮点

- **Prompt v26 全风格自然质感笔法**：全面解除旧版对环境描写与心理独白的一刀切压制，对所有节奏预设统一生效；换场以**简约两三句话**立住现场空间，自然融入气味、声音、触感与身体体感，在关键情绪停顿点用自由间接引语写出人物内心纵深与贴合经验世界的比喻，不设僵硬数字或比例配额，彻底告别“干瘪对白剧本稿”。
- **章纲规划锚点与评审解绑**：章纲保留精炼骨架的同时新增可选的氛围锚点与内心拐点并透传正文；章纲评审不再将感官规划误判为注水，正文评审新增不阻断发布的质感提示。
- **轻量化跨章感官与人物细节记忆**：零新增开书步骤——设定阶段补充地点感官与人物底色种子，每章写完后在连续性阶段顺带提取并累积常驻地点感官锚点、人物习惯与已用闪回，自动喂入后续章纲、正文与润色，保持长篇跨章呼应且避免重复照搬。
- **润色步骤升级为可补质感**：不新增模式，直接升级现有润色阶段并放宽扩写护栏（`-20% ~ +40%`，严守章字数上限、场景顺序、出场人物与 AI 腔护栏），可针对偏扁平的草稿自然补齐空间白描、非视觉感官与情绪停顿。
- **零 Token 诊断校准与离线档案面板升级**：对话占比改为 `15–35%` 双向区间考核，长段含感官或心理线索不再被误判为灌输说明，校准开篇具象白描评分；离线 HTML 诊断面板升级为 4×2 指标卡与 7 列逐章体检表（新增非视觉感官与内心停顿统计）。

## v1.0.0 更新亮点

- **开书前多轮「头脑风暴」互动共创**：不再一上来“盲写跑偏”。开书前会按轮次围绕书名策略、节奏预设、题材与核心情绪、主角形态与反差、核心冲突与反派层级等关键决策主动提问，每题给出带推荐理由的选项并支持自定义想法，讨论收敛后再沉淀为结构化设定、大纲与章纲。
- **四档节奏预设与三级确认卡点**：设置页新增「快节奏爽文 / 脑洞连载 / 悬疑正剧 / 自定义」四档节奏预设，自动联动章字数区间与爽点/钩子节奏；默认开启「设定与人物 → 全书大纲 → 章纲」三级逐级确认卡点，每个卡点暂停期间随时支持 `story_revise` 局部改稿并无冲突续跑。
- **Prompt v25 卖点卡、黄金开篇三选一与立体人物功能**：全书大纲自动产出商业化「市场卖点卡」（一句话钩子、核心基因标签、读者预期与差异化）、**黄金开篇三选一**对比方案及长篇分卷脉络；人物体系深化功能定位、情绪价值、关系反差与专属口癖，杜绝工具人配角。
- **离线阅读档案升级与 DSH 0.3.0-rc.5 兼容**：离线 HTML 阅读档案新增市场卖点卡与黄金开篇三选一对比视图（暗夜/日间双主题与移动端自适应）；兼容 DSH `0.3.0-rc.5` 子代理工具作用域并增强人物设定卡字段容错。

## 界面预览

> 在线体验真实成稿档案：[打开《我靠运气当上了最强长老》互动 HTML 阅读档案（3 章完整示例）](https://hldz-top.github.io/dsh-story-weaver/demo/strongest-elder.html)

| 离线 HTML 阅读档案 · 鲸蓝深潜暗夜 | 离线 HTML 阅读档案 · 日间素雅主题 |
| --- | --- |
| ![Story Weaver 暗夜阅读档案首页](assets/screenshots/04-archive-hero.png) | ![Story Weaver 日间阅读档案首页](assets/screenshots/08-archive-light.png) |

| 开书前多轮「头脑风暴」与方案推荐 | 设定/大纲/章纲三级确认卡点与实时创作进度 |
| --- | --- |
| ![Story Weaver 开书前多轮头脑风暴](assets/screenshots/09-brainstorm.jpg) | ![Story Weaver 三级确认卡点与实时进度](assets/screenshots/10-checkpoint-resume.jpg) |

| 原生六环节模型与思考强度设置页 | 实时任务进度面板与当前模型展示 |
| --- | --- |
| ![Story Weaver 设置页](assets/screenshots/02-settings.png) | ![Story Weaver 实时任务进度面板](assets/screenshots/05-run-progress.png) |

| 多源动态交互人物关系网 | 沉浸正文阅读模式与章节目录 |
| --- | --- |
| ![Story Weaver 人物关系图](assets/screenshots/03-archive-graph.png) | ![Story Weaver 沉浸正文阅读模式](assets/screenshots/06-archive-reader.png) |

**分部大纲与人物弧线视图**

![Story Weaver 分部大纲与人物弧线](assets/screenshots/07-archive-outline.png)

## 一键安装

### DSH Desktop（推荐应用内安装）

> DSH `0.3.0-rc.2` 起，`desktop` profile 由 Electron 桌面应用独占管理，CLI 不再支持 `dsh plugin --profile desktop ...` 命令。

在 DSH Desktop 中任选其一即可完成安装：

- 在对话框中直接发送「安装插件 `dsh-story-weaver`」，由宿主完成安装；
- 打开「设置 → 插件管理」，搜索 `dsh-story-weaver` 后点击安装。

### DSH Web 一键命令

```sh
dsh plugin --profile web add dsh-story-weaver
```

国内 npm 镜像同步存在延迟，如果命令提示找不到 `dsh-story-weaver` 或找不到最新版本，在命令末尾追加 `--registry=https://registry.npmjs.org`，直接走官方源安装：

```sh
dsh plugin --profile web add dsh-story-weaver --registry=https://registry.npmjs.org
```

### 标准 npm / pnpm 安装

不使用 DSH 插件命令时，也可以把它当作普通依赖装进使用它的项目：

```sh
# npm
npm install dsh-story-weaver

# pnpm
pnpm add dsh-story-weaver
```

### 升级与卸载

- **DSH Desktop**：在「设置 → 插件管理」中直接点击更新或移除，或在对话框发送「升级插件 `dsh-story-weaver`」。
- **DSH Web / npm / pnpm**：

```sh
# DSH Web 插件升级 / 卸载
dsh plugin --profile web update dsh-story-weaver
dsh plugin --profile web remove dsh-story-weaver

# npm / pnpm 依赖升级 / 卸载
npm update dsh-story-weaver
pnpm update dsh-story-weaver
npm uninstall dsh-story-weaver
pnpm remove dsh-story-weaver
```

安装或升级完成后，在「设置 → Story Weaver」中确认配置页正常打开，即表示插件已生效。

## 核心功能

- **开书前「头脑风暴」互动共创**：在动笔建书前引导作者进行多轮结构化头脑风暴，逐轮对齐书名策略、节奏预设、题材与情绪基调、主角成长与反差、反派阶梯与金手指规则；每道题均提供带推荐项的方案对比并支持自由补充，只有经过作者拍板的核心创意才会沉淀进正式设定与大纲。
- **原生六环节可视化设置页与四档节奏预设**：在「设置 → Story Weaver」中把写作流程拆成 6 个独立环节——设定构建、规划与大纲、正文写作、正文润色、评审与核查、连续性记录——每个环节都能单独选择模型，并按所选模型公布的能力动态联动思考强度；内置「快节奏爽文（2200–3000 字） / 脑洞连载（3000–4500 字） / 悬疑正剧（3500–5500 字） / 自定义」四档节奏预设（选定后自动填入推荐章字数，仍可手工微调），并提供「写作确认卡点」与「启用正文润色」流程开关，保存即热生效，不必重启 DSH。
- **三级确认卡点与暂停期无冲突改稿**：默认在「设定与人物」「全书大纲」「章节细纲」三处逐级暂停（可在设置页切换为仅停某一段或全程不停）；每一关都会把核心设定、角色功能表、卖点卡、黄金开篇三选一与全书/分章梗概直接呈给作者核对，暂停期间可随时用 `story_revise` 定向修改任意维度，确认后再调用 `story_resume` 无冲突续跑下游阶段。
- **Prompt v25 市场卖点卡、黄金开篇与立体人物功能**：基于生效设定规划全书脉络、长篇分卷与分章细纲，全书大纲自动产出「市场卖点卡」（一句话钩子、核心基因标签、读者爽点预期）与**黄金开篇三选一**对比方案，首屏以自然大白话讲清「故事简介」与「分章剧情梗概」（无结构黑话）；人物设计深化功能定位、情绪价值、关系反差、误读框架与专属口癖，确保开篇即撞冲突、每场有具象破防与情绪回响，并在总编级评审中拦截纯开会、独角戏与无看点水章。
- **可控外部研究与分层长篇记忆**：围绕题材类型、受众、风格基调、时空背景、主角人设、金手指与核心主线等维度生成结构化设定集，并可导入作者自定义设定。外部研究默认关闭，新书开写不会被联网卡住；开启后自动检索并在资料抓取不可用时降级保留摘要，不让失败被悄悄吞掉。跨章连续性采用分层记忆：L0 不可逆硬事实与未回收伏笔常驻上下文，近章详记、远章按预算压缩，几十万字后仍能守住设定与人设。
- **独立正文润色、局部修订与深度去 AI 味审校**：过审正文可经独立「正文润色」环节精修对白、节奏与口语表达，宿主零额外消耗复核场景顺序、字数浮动与人物完整度，异常时自动回退保留已过审初稿不丢稿。去 AI 味检测覆盖翻案腔、套话、名词化总结与高频结构病，按密度分为 hint / notice / heavy 三级并带可选 `poison` 标记，只有达到门槛的真实问题才进入补丁修补；所有阶段产物与运行状态持久化保存在本地，支持局部修订、下游按需重建与断点续跑。
- **互动 HTML 阅读档案**：一键生成默认「鲸蓝深潜」配色的离线互动阅读档案，内置 DeepSeek 蓝鲸动态视觉、市场卖点卡（含一句话钩子、故事基因标签与黄金开篇三选一对比视图）、多源人物关系网，以及设定、大纲、正文、伏笔的分类浏览；另有零 Token 的「创作体检与节奏诊断」面板，用黄金三章四维与移动端可读性诊断提前照出节奏问题，窄屏自适应布局让手机阅读同样顺手；子智能体执行时显示中文步骤标签，长任务进度一眼可读。

## 推荐模型搭配

建议在「设置 → Story Weaver」中把六个环节全部显式绑定到具体模型，不要留在「跟随当前会话」：多章连续写作时各环节固定同一模型，文风、判断口径与产出节奏才能保持一致、可复现。

| 写作环节 | 推荐模型 | 思考强度 | 推荐理由 |
| --- | --- | --- | --- |
| **设定构建** | `kimi-k3` | 默认（无思考强度） | 人设与世界观鲜活接地气，结构化目录一次通过率高、省返工 |
| **规划与大纲** | `deepseek-v4-pro` | `high` | 因果链、伏笔埋设与三章节奏更稳，显著降低大纲与章纲返工 |
| **正文写作** | `kimi-k3.1-pro` | `high` | 中文叙事自然流畅、对白与喜剧/情绪张力最突出，调用占比最低，最值得配顶级文笔模型 |
| **正文润色** | `claude-sonnet`（如 `claude-sonnet-5-5`） | `medium` | 在过审正文上专攻对白嘴替、短句节奏与冷幽默润色；不改剧情、不删伏笔，中档兼顾文风与速度 |
| **评审与核查** | `deepseek-v4.1-flash` | `high` | **与正文错开不同厂商模型**，避免自审放水；调用频次最高需兼顾速度与成本，不建议换高耗时重推理模型以免过度返修磨平语气 |
| **连续性记录** | `deepseek-v4.1-flash` | `low`（或默认） | 以正文事实抽取与状态记录为主，轻量档位即可稳过且省时省 Token |

- **正文与润色互换搭配**：偏好更克制紧凑的画面感与结构执行力时，也可将「正文写作」与「正文润色」互换——用 `claude-sonnet`（`medium`）写正文初稿、再用 `kimi-k3.1-pro`（`high`）做中文口语与喜剧节奏润色；快节奏网文建议配合「快节奏爽文（2200–3000）」节奏预设。
- **外部研究开关**：纯架空、爽文或创意简报已写得很细时建议保持**关闭**（速度更快）；历史、医疗、刑侦、年代考据等需要检索现实资料时再**开启**（内置纯输入快筛，避免无联网需求时白跑额外阶段）。

## 安装与卸载

运行环境要求：

- Node.js `^22.19.0 || >=24`；
- DSH `>=0.4.0-rc.1 <0.5.0-0`（整个 `0.4.x` 系列均可加载，`0.3.x` 请使用 `1.1.0`）；
- 包管理器推荐 pnpm `11.7.0`。

完整的安装、升级与卸载命令见上方「一键安装」。三条常用排查思路：

- 安装后设置页未出现：DSH Desktop 请确认是在应用内插件管理完成安装；DSH Web 请确认命令使用了 `--profile web`；
- 提示找不到版本：确认包名拼写为 `dsh-story-weaver`，且 npm registry 指向公共仓库；
- 安装后功能异常：先升级到最新版本并重启 DSH，再重试。

## 常用工具

| 工具名称 | 功能说明 |
| --- | --- |
| `story_write` | 规划并执行设定调研、大纲生成与章节正文写作全流程 |
| `story_revise` | 单独修订指定的设定维度、全书大纲或章节大纲 |
| `story_update` | 根据上游设定或大纲的变更，重建受影响的下游章节内容 |
| `story_resume` / `story_stop` | 恢复未完成的写作任务，或安全停止当前运行 |
| `story_get_settings` / `story_get_manuscript` | 查看当前生效的设定集、手稿状态及待更新项 |
| `story_read_artifact` / `story_preview` | 分页读取产物全文，或生成可预览的 Markdown 文档 |
| `story_settings_import` | 导入作者手写的设定维度内容（需在配置中开启） |

## 本地开发

```sh
pnpm install
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
```

从源码检出目录本地安装到 DSH 时，需要使用绝对路径：

```sh
dsh plugin --profile web add file:/absolute/path/to/dsh-story-weaver
```

## 致谢与开源许可

本项目的去 AI 味检测规则与写作约束改编自 [lieflat-less-ai-tone](https://github.com/larashero3-dotcom/lieflat-less-ai-tone)（Copyright (c) 2026 shiujan，基于 [MIT 许可证](third_party/lieflat-less-ai-tone.LICENSE) 授权）。

本项目以 MIT 许可证开源，欢迎在 DSH 社区中使用并反馈问题。

使用反馈、问题交流或合作联系，欢迎发送邮件至：2442754800@qq.com
