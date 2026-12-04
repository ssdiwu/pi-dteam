# 变更日志

本项目遵循 [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) 的基本格式。带 tag 的发布以 Git tag 为版本号；已发布版本由发布负责人负责维护英文 `CHANGELOG.md`，本文件是对应版本的中文镜像。两份日志只记录用户可感知事实，日常用中文记录，准备发布（release）时按版本同步到英文，并都随 npm 包发布。

新发布使用 `## [x.y.z] - YYYY-MM-DD` 格式的标题；条目可唯一对应 GitHub issue 时，在末尾附 `(#xx)`。历史条目保留原有标题格式。

## [0.11.0] - 2026-12-04

- 新增可通过 `npm test` 运行的离线用量记账集成测试，使用真实 `SessionManager` 验证落盘与重开统计。两名工作者各经历一次空输出和一次候选回退。重开父会话后，四笔用量共 20 token，费用为 0.5。
- 每次工作者候选尝试结束时，完整非零的模型用量计入仍打开的父会话底栏费用和 `/session` 统计，包括失败、回退、重试和取消前已收到的用量。父会话提前关闭时，该次待写用量不会补记。记账依赖 Pi 1.8.0 的 `pi.appendUsage()`，旧版 Pi 上跳过；`peerDependencies` 按 Pi 约定声明为 `"*"`。

## [0.10.1] - 2026-11-25

- 在 Pi 1.6.0 中可派发工作会话、提交结构化报告并等待结果。

## [0.10.0] - 2026-08-09
### Added
- 新增第五个模型工具 `dteam_control`：主 agent 可对 `running` 的 worker 执行 `steer`、`graceful_stop` 或 `cancel`，无需 `requestId`；主动控制不授予工具，也不扩大 `writeScope`，被强制取消的可写 worker 会同步返回中断守卫。
- worker 现在可提交带 `summary` / `evidence` / `impact` 的可操作 `finding`；事件按每 worker 上限合并去重，由 `dteam_wait` 或空闲/结算后的跟进一次性消费，普通 `progress` 仍只更新可观察状态。
- Worker Snapshot 与 `/dteam` 详情现在包含只读的上下文用量、脱敏的 pending-request 摘要与确切的响应类型；展开 `dteam_wait` 会给出可读的 `dteam_respond` / `dteam_recover` 响应提示。

### Changed
- 运行期间主 agent 主动协调现在是默认能力：消费可操作的 finding 后，主模型自行决定跨 worker 转发、纠偏、优雅收束或强制取消；Worker Manager 继续只负责投递、生命周期与安全边界，不恢复 Orchestrator Loop、轮询、worker P2P 或自动派发。
- `dteam_signal(kind="finding")` 现在要求三个非空字段且各不超过 1000 字符，并按信号 kind 拒绝多余或跨类型字段；升级后需在 Pi 中运行 `/reload` 以启用第五个公开工具及其新 schema。
- 主动控制现在有内部命令 ID 与 `queued / injected / superseded / expired` 投递状态；同一个逻辑隔离 worker session 内连续的 steer 或 graceful stop 采用 latest-wins，所有展示都明确说明离开队列不等于 worker 已执行该命令。

### Fixed
- 主 agent 空闲时对短窗口重复 finding 增加有界延迟合并，避免同一 worker 反复上报触发连续跟进；主 agent 取消、用户取消与 session 关闭现在保留不同的 `cancelInitiator` 值，显式放弃 worker 仍会清除旧的 pending replay 事件。
- 修复 `dteam_wait` 把 `pendingWorkerIds` 误导性显示为“仍在等待”：结果投影现在说明“本轮已返回 / 本轮无事件”，并明确 pending 只表示该 worker 本轮未进入 `ready`，不代表它仍在运行或必须等待；事件队列与单次消费行为不变。
- 同档回退、超时恢复等待窗口或超时新恢复之后，前一候选的迟到 `dteam_signal` 现在会在写入 Signal Log、Snapshot、Request State 或父事件前失败关闭；信号与报告都绑定当前 `candidateId`，防止旧 session 污染新尝试。
- 修复 Signal Log Snapshot 只在阻塞请求已注册进 Request State 后才投影的问题，这曾导致 `/dteam` 短暂显示缺失的 pending request；compaction 报告 unknown、API 缺失或 getter 抛错时，上下文用量不再复用旧值。
- 修复 `dteam_wait` 执行层把完整 JSON 写入 session content/details：现在只返回可读的有界投影，不再暴露 worker 任务、完整 Snapshot 或原始 request/event payload。


## [0.9.3] - 2026-07-31
### Changed
- 同步开发依赖到 Pi 0.83.0，并记录 `ModelRuntime` 取代旧 session 模型/认证参数的兼容边界。

### Fixed
- 修复 Pi 0.83 上全新 worker 能解析但无法调用父扩展注册的自定义 provider 的问题：worker 现在只把所选 provider 的原生运行时或配置复制到独立的 `ModelRuntime`，且不加载第三方扩展工具。

## [0.9.2] - 2026-07-27
### Added
- 在 `DTEAM_DIAGNOSTICS=1` 时，没有 assistant 文本的 worker 失败会在 `dteam_wait`（显式等待）与 Worker Snapshot 中提供脱敏、有界的瞬时诊断；默认不采集也不暴露任何内容，且不写入持久化日志。
- `/dteam`（管理 overlay）新增全局模型配置页：可编辑 T1/T2/T3 的有序候选链及各候选的思考档位，从 Pi 目录中选择模型；保存后对后续派发立即生效，已被接受的 worker 保留原有路由快照。

### Changed
- 主 agent 的证据驱动路由现在可在技术路径不明时派发有界的候选探测；候选必须带有主张、可复现证据、边界或风险，以及最小验证动作。主 agent 保留裁决与用户决策边界，Worker Manager 不增加状态、自动派发或持久化候选队列。
- 同步开发依赖到 Pi 0.82.1：`dteam_report` 继续通过 `strict: "prefer"` 使用上游严格 JSON Schema 支持，同时对不支持的模型保留普通工具调用回退。
- `/dteam` 顶层现在始终是可见的“Running / History / Model Config”标签栏，`▶` 表示当前视图；`←/→` 或 `h/l` 在三个视图间循环。
- 修复 `/dteam` 模型目录错误列出 Pi 已知全部模型的问题：现在只显示当前用户已认证、实际可调用的模型。

### Fixed
- 修复 `dteam_report` 在支持严格 JSON Schema 的 Codex 模型上因对象级 `required` 不完整而被拒绝的问题：空的 `remaining` / `uncertainties` 现在以空数组提交，非严格模型仍兼容旧的省略字段方式。
- 修复 Pi 0.82 Codex 严格工具调用拒绝 `uniqueItems` / `oneOf` 导致 T3 零输出的问题：`dteam_report` 现在依赖内部解析器保留对重复活动与验证的交叉检查；提交有效报告但无附带文本的 worker 会以报告摘要完成。
- `writeScope` 与 worker 任务的本地限制现在明确只作用于对应 worker；完成事件、`dteam_wait`（显式等待）与 `/dteam`（管理视图）会注明该范围不表示父任务已完成，防止本地限制被误用为整体交付边界。
- 主 session compaction 后，dteam 会一次性把运行中、异常或带 `partial` / `remaining` / `uncertainties` 的 worker 的有界证据摘要重新注入下一个模型上下文；不保存 worker transcript，重载后也不恢复。
- 主 agent 通过 `dteam_respond(cancel)` 或 `dteam_recover(stop)` 显式放弃 worker 时，现在同步返回可写中断守卫，并清除该 worker 排队的父事件，防止终态后旧的 `request`、`write_interrupted` 等事件在空闲/结算阶段迟到重放；通过 `/dteam` 的用户取消以及超时未显式停止的第一次守卫保持原有行为。

## [0.9.1] - 2026-07-21

### Fixed
- 主 agent 通过 `dteam_respond`（普通响应工具）带 `cancel` 取消等待中的 worker 后，`cancelled` 与 `write_interrupted` 不再在空闲/结算后作为迟到跟进重放；写守卫现在在 `respond` 结果中同步返回，仍可被 `dteam_wait`（显式等待）消费。通过 `/dteam` 的用户取消保留原有跟进通知。

## [0.9.0] - 2026-07-21

### Added
- `dteam_respond` 新增 `cancel` 响应：worker 请求交互（等待）时，主 agent 可直接取消它，例如在接管任务时停止后台 worker，避免 worker 在 `deny` 后空转或在完成时重放并打断主 agent。这不是通用取消工具，仅在 worker 等待时可用；见 ADR 0023。

## [0.8.9] - 2026-07-20

### Fixed
- 没有 `writeScope` 且没有 assistant 文本或 `WorkerReport` 的只读 worker 失败，现在只保留供后续 `dteam_wait`（显式等待）与 `/dteam`（管理视图）查询，不再在主 agent 结算后触发多余的跟进；可写中断、超时恢复请求与其他失败通知不变。
- 可写 worker 的超时恢复守卫已发出并作为 `write_interrupted` 消费后，选择 `stop` 不再强制再次返回同一范围；第一次中断守卫仍保留，供主 agent 做完整性检查。

## [0.8.8] - 2026-07-19

### Fixed
- 主 agent 通过 `dteam_wait` 处理超时恢复并选择 `stop` 后，`dteam_recover` 现在同步返回终态，不再在主 session 结算后追加多余的失败跟进；`/dteam` 仍保留终态与可写 worker 的中断通知。

### Verification
- `npm test`（20 文件 / 151 测试）、`git diff --check` 与 Pi 扩展加载通过；在新 Pi 进程中并发派发的四个短 T3 worker 全部完成，没有真实 worker 超时。

## [0.8.7] - 2026-07-18

### Changed
- 把开发与测试链迁到 Bun（直接执行 TypeScript）：移除 `tsc`（TypeScript 编译器）、Vitest（测试框架）与预编译配置；`npm test` 现在直接运行 `bun test`。
- 测试改用 `bun:test`（Bun 测试 API）；由于 Bun 的 module mock 在进程内共享，测试以单并发运行以保持隔离稳定。

### Verification
- `npm test`（20 文件 / 150 测试）与 `git diff --check` 通过。

## [0.8.6] - 2026-07-17

### Added
- 为主 agent 新增证据驱动的多轮路由协议：非平凡代码任务默认跨互补证据面派发 T3，聚合后只有具体缺口才进入下一轮；外部信息由主 agent 获取并交给 T3 做有界提取，长期目标继续由 dgoal、issues 与规格等外部地图承载。
- `dteam_report` 新增任务 `outcome`、实际 `activities` 与必填 `verification`，明确区分 Manager 完成、任务完成、已执行动作、验证结果与剩余未验证项。
- 新增独立的脱敏数字账本 `~/.pi/agent/dteam-usage.jsonl`，记录所有 worker assistant 消息（包括失败、回退与恢复尝试）的 token、缓存与成本，供 `pi-session-insights` 只读聚合。

### Changed
- 旧的 worker 报告结构不再兼容；重载后报告必须包含 `outcome / summary / activities / facts / verification / uncertainties?`。完成事件仍只注入真实 `workerId` 用于 facts，验证不进入交接。
- 展开的 `dteam_wait` 结果与 `/dteam` 终态详情现在以可读形式显示报告完整性、动作、验证深度、证据、剩余与不确定项，不暴露原始 JSON。
- 同步系统架构、触发协议、API、源码地图、路线图、术语表以及 Wayfinder / Ponytail 研究结论；路由基准改为后续证伪与收窄的机制。

### Fixed
- 父事件改为单次消费：事件发生后进入 Manager 的 pending 队列；`dteam_wait` 即使在事件之后到达也会移除 pending 重放项，主 agent 只在空闲/结算后重放仍未消费的事件，避免已知结果触发跟进。
- worker 终态、候选切换、超时与取消路径现在都在有界 abort 后调用 `AgentSession.dispose()`，并忽略旧 Pi 兼容 tick 遇到的过期 ctx，避免 print/JSON 进程结束后残留活跃句柄或生命周期异常。
- 同档从失败的模型候选切换时，现在会使前一候选的报告 token 失效并清除其 WorkerReport，防止回退复用旧 facts / activities / verification 而不报告，或把旧 session 的迟到报告误判为完成。
- `dteam_report` 不再消耗工作工具配额；其公开 schema 现在与解析器一致，约束 `none + not_run + []` 与非空验证证据。
- `WorkerManager.receiveReport` 现在也复用共享解析器，防止非工具恢复路径绕过 WorkerReport 枚举、必填字段与跨字段不变量。
- `dteam_wait` 中可读的报告投影会过滤 ESC 等 C0/C1 控制字符，与 `/dteam` 详情保持同样的终端安全边界。
- 修复 `dteam_wait` 消费 worker 终态事件后状态栏仍显示运行计数的问题；状态栏现在跟随 Worker Manager 生命周期变化同步清除。

### Verification
- `npm run build`、测试类型检查、`npm test`（20 文件 / 150 测试）、Pi 扩展加载与 `git diff --check` 通过。
- 新 Pi JSON 冒烟测试成功通过 `dteam_wait` 一次性消费 `completed` 事件，无重复跟进，正常退出，并继续写入用量账本。

## [0.8.5] - 2026-07-16

### Added
- 新增四个公开模型工具：`dteam_dispatch`、`dteam_respond`、`dteam_recover`、`dteam_wait`；worker 必须在完成前提交结构化 `dteam_report`，主模型可通过有界 `handoff` 传递来源事实。
- 新增显式依赖等待：等待指定 worker 的下一个可消费事件，返回部分结果或超时，不取消后台 worker，也不重复跟进。
- 为可写 worker 新增 `writeScope` 与 `write_interrupted` 守卫：中断、超时、失败、取消、关闭或缺少报告都会返回受影响的范围，供新的 T3 完整性检查使用。

### Changed
- T1/T2/T3 现在默认只读；`edit` / `write` 必须在每次派发时显式最小授权。
- 超时恢复从普通响应中拆分，改由 `dteam_recover` 处理；所有工具结果默认紧凑，`Ctrl+O` 展开完整但可读的响应、恢复、报告与请求详情，而不是原始结构。
- `dteam_wait` 现在默认显示目标 worker、已等待时间与超时上限，运行时每秒刷新计时器。

### Fixed
- 修复升级恢复遗漏 `dteam_report`、复用上一次尝试的报告，以及超时终态遗漏写范围的问题。
- 限制并脱敏 handoff 内容，拒绝未定义的 handoff 字段，避免过长或敏感的上下文传给新 worker。


## [0.8.4] - 2026-07-15

### Changed
- 校准仓库项目地图：归档被推翻的架构、路线图与实现材料，补齐当前运行时、测试与决策的导航。

## [0.8.3] - 2026-07-15

### Changed
- `/dteam` 管理 modal 现在把运行中的 worker 与终态历史拆分为两个视图，可用左右方向键切换；历史按最新终态优先显示。列表与详情支持有界键盘滚动，大量 worker 不会在 modal 中被裁掉。

### Fixed
- worker 进入超时恢复前清除旧的阻塞请求，防止过期响应泄漏到新尝试。
- `/dteam` 详情保持按 worker ID 定位，worker 结束后仍显示原始记录；非交互回退输出同时包含运行与历史记录。

## [0.8.2] - 2026-07-15

### Added
- worker 可通过类型化信号向主 agent 申请一次性把工具配额从 +60 提高到 +120（以 10 为单位）；配额再次耗尽时，明确要求主 agent 派发新 worker，而不是自动继续。

### Changed
- worker 工作工具调用配额按档位分配：T3 为 60，T2 为 120，T1 为 180；`dteam_signal` 不计入配额。

### Fixed
- 修复旧 `dispatch` 路径不解析 `provider/model[:thinking]` 模型候选后缀的问题，确保模型 ID 与思考档位正确传到新 worker。

## [0.8.1] - 2026-07-14

### Added
- 跨档升级现在由主 agent 决定：`T3 → T2 → T1`（ADR 0012）；同档模型候选仍可自动回退。
- worker 超时进入可恢复生命周期：主 agent 通过 `dteam.respond` 选择同档 `retry`、相邻 `escalate`、`extend` 或 `stop`；恢复创建新 worker 并注入长度受限的裁剪摘要。
- `/dteam` 列表与详情现在实时显示 worker 文本、思考、当前工具、最近活动与超时诊断。

### Changed
- 每次 worker 尝试的默认预算为五分钟（`workerTimeoutMs=300000`），当前 session 中同一 worker 的累计超时恢复上限为十分钟（`maxRecoveryBudgetMs=600000`）。
- 模型候选配置改用 dgoal 风格的有序数组 `provider/model[:thinking]`；后续条目形成该档的回退链。
- 所有用户可见的时长与超时文案用 `s` 或 `mXs`，而不是原始毫秒。

### Fixed
- 统一 worker 结果、实时 Snapshot 与父事件的脱敏；常见 key、连接串与 Basic Auth 凭据不再进入恢复提示或父 agent 事件。
- 修复后台 worker 工具调用限制不生效、初次尝试不遵守较小总预算，以及 session 创建期间取消不释放并发槽的问题。
- 修复重复请求、工具授权 API 错误、外部回调错误与关闭延迟 timer 刷新导致的状态/生命周期问题。
- 修复 `/dteam` 管理 modal 无边框、无标题、缺少关键 worker 信息的问题；现在显示居中边框、worker 数量、任务、状态、档位与有效结果信息。
- 接入 `pi.i18n.v1` bundle：`/dteam` UI 默认中文并跟随 `pi-di18n` locale。
- 修复 worker 内部事件直接出现在主对话导致重复消息的问题，并加强 assistant 文本提取与 worker 最终文本约束。
- 在 `dteam` 工具描述中加入 T1/T2/T3 选档规则、回退行为与 dispatch/respond 使用边界。
- 进一步澄清 T3 默认工具白名单、`addTools` 权限边界，以及 `respond` 不会创建新 worker。
- 修复 worker 超时触发 `abort` 被误报为“未返回 assistant 文本”的竞态。

### Verification
- `npm run build`、`npm test`（13 文件 / 105 测试）、离线 Pi 扩展加载与 `git diff --check` 通过。
- 真实 Pi CLI 冒烟测试成功接受一个 T3 `read` worker：`workerId=aee2f8a9-152d-4ef6-bdb5-afb15704c89e`，`state=queued`；主 session 启用 `dteam,read`，未修改文件。

## [0.8.0] - 2026-07-14

### Added
- 实现 0.8 session 级 Worker Manager：`dteam` 立即接受 1–32 个 worker，在后台执行并聚合完成结果。
- 实现带类型的 A/B/C 信号、阻塞式 request/respond、受限动态工具、`/dteam` 管理视图，以及取消的二次确认。

### Changed
- 唯一的模型工具从 0.7 的 `dteam_dispatch` 改为 `dteam({ type: "dispatch" | "respond", ... })`；`/dteam` 仍是面向用户的管理命令。
- 新增必填的个人模型配置 `~/.pi/agent/pi-dteam.json`：T1/T2/T3 均为必填；配置缺失或不完整时启动告警并拒绝派发，而不是静默回退到当前 `ctx.model`。
- 动态工具只对已注册候选激活并失败关闭；第三方扩展候选若无法以最小权限安全加载，会降级为内置与 dteam 自定义工具。
- 保留 T1/T2/T3 分档路由、同档候选回退与共享并发；跨档升级由主 agent 决定 T3→T2→T1。工作流、Orchestrator Loop、TTL Signal Store、batch、P2P 与恢复不恢复。

### Fixed
- 修复 worker 取消或 session 关闭不立即中断挂起的 prompt，以及并发槽释放过慢的问题。
- 修复 `/dteam` 管理视图不随 Worker Snapshot 变化自动刷新的问题，并处理 steering/cancel 竞态的异步错误。

## [0.7.0] - 2026-07-10

### Added
- 新增唯一公开工具 `dteam_dispatch(task, tier, thinking?, tools?)`：每次调用创建一个全新的、逻辑隔离的进程内 worker；执行、可选的新验收检查与回退都复用该工具。
- 新增 T1/T2/T3 档位：默认思考档位 high/medium/low；T3 默认只读，`bash` / `edit` / `write` 必须由调用方通过 `tools` 显式授权。
- 新增显式模型路由环境配置：`DTEAM_T1_MODEL` / `T2` / `T3` 及对应的 `_FALLBACK_MODELS`；只有未配置的主模型才回退到当前 `ctx.model`，绝不猜测模型档位。
- 新增同档 provider 回退、worker 超时、Pi 取消与共享自适应并发；跨档升级由主 agent 决定。初始并发为 2，遇到 429 可降到 1。

### Changed
- dteam 从 0.6.0 的 Orchestrator Loop 入口改为分档模型派发；主模型掌握路由，T3 可并行扇出，关键任务按需通过 T1 做只读的新验收。
- 把 `package.json` 与 `package-lock.json` 升到 `0.7.0`；同步根 README、AGENTS、术语表、架构/API/触发协议、路线图与 ADR 0008 到当前行为。

### Fixed
- 派发 deadline 现在覆盖等待并发槽、worker session 创建与 prompt；超时/取消有界等待 abort，避免在回退开始前过早释放槽位。

### Removed
- 移除 0.6 的 Orchestrator Loop、Signal Store、五种角色、Reporter、Signal UI、`/dteam` slash 命令及其测试/类型/prompt；不保留兼容入口。

### Verification
- `npm run build` 与 `npm test` 通过（5 文件 / 36 测试）。
- 离线扩展加载成功（`pi -ne -e ./index.ts --offline --no-session --verbose --list-models`）。
- 真实 Pi 冒烟测试：`pi -ne -e ./index.ts --no-session --model minimax-cn/MiniMax-M2.7 --tools dteam_dispatch -p '...'` 调用 `dteam_dispatch(task="...", tier="T3", tools=["read"])`，返回 `status=done`、`tier=T3`、`fellBack=false`，无回退；其他 provider/模型仍需人工验证。
- 创建 Git tag `v0.7.0`；npm publish 与远端推送等待 507 确认。

## [0.6.0] - 2026-06-22

> 初始重定义落地于 2026-06-18；输出契约重构与端到端验证完成于 2026-06-22。

### Redefinition
- dteam 从“后台二维编排引擎”重新定义为“目标驱动、自发增长的多 worker 集体智能扩展”。十八项根本决定记录在 [ADR 0005](./doc/决策档案/0005-dteam-0.6.0-重定义为自发生长召唤池.md)。
- 明确与姊妹项目 `pi-dgoal` 的边界：**dteam = 集体智能（召唤池），dgoal = 检查构建循环（单 worker + 独立审核）**——相互独立、并行，不合并，也不自动切换。

### Overturned (kept for traceability)
- 推翻 [ADR 0003](./doc/决策档案/0003-后台运行依附Extension-Runtime而非单次tool-call.md)（后台运行依附 Extension Runtime）：dteam 现在使用同步前台 Orchestrator Loop，不再返回 `runId`，也不再后台运行。
- 推翻旧的 0.6.0 “Task Plan + Live Plan + `mode: solo/chain/team`”：没有前置 Task Plan，召唤轨迹就是计划。
- 移除二维编排（`solo/chain/team` 组织模式 × `direct/build_check/adaptive` 执行策略）、穷举 planner / 快速规则计划 / LLM JSON 回退、以 `SchedulingPlan`/`FileGraph` 为主轴，以及默认进程级 OS 子进程隔离。

### Output-contract refactor and end-to-end verification wrap-up (2026-06-22)
- Orchestrator 决策从“自由文本 JSON + 正则解析”改为 **Pi 工具调用契约**：新增 `orchestrator_decide` 自定义工具（`decision-tool.ts`），LLM 调用就是 runLoop 从接收端取得的结构化决策。消除探测报告 P0-1（JSON 截断导致目标失败）。
- 检查收口从“按关键词猜通过”改为 **工具调用契约**：新增 `check_conclude` 自定义工具（`check-tool.ts`），带结构化 passed/issues/summary。消除 P0-4（脆弱的检查判定）。
- 为 Orchestrator 任务字段增加 `maxLength=200` 约束（`decision-tool.ts`），缓解 P1-2（无任务长度限制）。
- 把 `parseOrchestratorDecision` 标记为已弃用（工具调用上线后无调用点，保留供参考）；`parseCheckResult` 现在只在未调用 check_conclude 时回退使用。

#### Worker execution safeguards
- `leaf.execute` 现在有 `maxToolRounds` 上限（默认 8，`config.ts`），超过时调用 `session.abort()`，防止慢模型无限调用工具；应对探测报告中 worker 不收敛的问题。
- `leaf.execute` 支持透传 `extraCustomTools`，让 runCheck 可注入 `check_conclude`。

#### Orchestrator constraints (guard against loss of control)
- **目标性质 → 角色能力**（P0-2）：系统 prompt 声明只读/信息型目标（read/query/describe/explain/locate）不得召唤 build/close 角色，防止 worker 未授权修改仓库。
- **连续失败后切换策略**（P0-3）：SummonStep 新增 `interrupted` 字段标记被工具上限停止的 worker；同一角色连续 ≥2 次失败/中断后，用户 prompt 追加换策略警告，系统 prompt 强制换角色、收窄任务或收尾。
- **收紧 explore prompt**（P1-1）：`agents/explore.md` 从“全面调研”改写为“保持专注、达成目标即停、从最相关文件开始、限制每次召唤、按需探索而非穷尽”，防止 worker 过多调用工具。
- **任务长度上限**（P1-2）：`orchestrator_decide` 工具的任务字段有 `maxLength=200`（已在工具调用契约中实现）。

#### Fixed
- `role-config.ts`：从 explore 移除硬编码的 `tinyfish_search/tinyfish_fetch`（违反 ADR 0005 第 11 条逻辑隔离）；从所有角色工具移除 `reference_architecture`，只保留给 design（`session.ts` 仅为 design 注入该自定义工具）。
- `index.ts`：移除 `DTEAM_ENABLE` 环境变量门控（加载机制本身就是开关，门控冗余）。
- `orchestrator-loop/decision.ts`：修复相对路径（`../../` → `../`），使构建真正通过。

### Added (0.6.0 form, code implemented)
- Orchestrator Loop：同步前台主循环，每轮由 LLM 驱动召唤决策（`orchestrator-loop.ts` + `decision.ts`）。
- 进程内 `AgentSession` worker + 逻辑隔离：logicalIsolation 下 `session.ts` 跳过 `discoverAndLoadExtensions`。
- 双通道 `session.subscribe`：worker 执行期间被动收集 turn_end 作为进度信号，与 `worker_sendSignal` 自定义工具并行。
- Signal Store（TTL 衰减 `2^(-age/halfLife)`，仅限单个目标生命周期，绝不写入项目目录）：`signal-store.ts`。
- 自适应并发：429 时降并发、连续成功后升并发，并应用冷却（`concurrency.ts`）。
- 多 provider 路由：每个角色一个主模型加回退链（`model-routing.ts`）。
- Completion Gate：强制基于 `check` 的收口，Orchestrator 不能自行停止（`check-gate.ts` + loop done 分支）。
- 启动模式 C，混合：显式 `/dteam <goal>` 启动加主 LLM 自动触发。

### Docs
- 创建 ADR 0005 并重新编号，消除两个冲突的 ADR 0001（现唯一编号 0001~0005）。
- 重写术语表、路线图、`doc/README` 与五份架构文档（10/11/12/13/14）。
- 创建根 `README-zh.md`（中文）并重写根 `README.md`（英文）以对齐 0.6.0。
- 更新 `AGENTS.md`：解除“不实现自适应并发”的禁令，并加入 0.6.0 并发立场说明。
- 把 `41-v0.5.0` 实施方案归档到 `doc/90-归档/版本实施方案/`。

### Code implementation (Phase 0–5)
- 删除旧编排源码：`orchestrator.ts` / `planner.ts` / `pool.ts` / `orchestrator/*`（strategies/history-context/signal-handlers/help-self-heal/peer-forwarder）/ `scheduler/*` / `ui/helpers.ts`。
- 删除旧二维编排类型：把 `tools.ts` 重写为纯 re-export；把 `ArchitecturePattern` 本地移入 `reference-data.ts`。
- 精简 UI 层：`reporter.ts` 变成 no-op；从 `ui/store.ts` 移除 mode/scheduling/strategies 字段；把 `ui/panel.ts` 重写为最小 worker 显示。
- `index.ts`：`action=run` 现在走同步前台 `runLoop`（移除后台 runId/activeRuns/sendMessage triggerTurn/旧渲染分支/dteam-report renderer）；工具描述/枚举对齐同步前台语义。
- 删除依赖旧结构的 14 个测试并重写 `tests/README.md`。
- `package.json` 版本 0.5.0 → 0.6.0；按 0.6.0 结构重写 `src/README.md`。

### Notes
- **代码已实现**：`src/` 从 0.5.0 后台二维编排重写为 0.6.0 同步前台 Orchestrator Loop，140 个单元测试全部通过（`vi.mock` 验证决策流/并发/路由）。
- **版本 0.6.0**：代码行为已是 0.6.0（同步前台 Orchestrator Loop + 强制检查收口）。
- **待人工验证**：`/dteam <goal>` 的端到端真实 LLM 运行仍需在带 API Key 的 Pi 环境中人工验证。

## [0.5.0] - 2026-06-11

### Added
- 新增轻量依赖图调度：从 `PlanStep.files` 构建 `FileGraph`，支持相对 `import`、`export from`、`require`、目录 `index.*` 与常见 JS/TS 扩展名。
- 新增预检调度：`team` 模式在执行前识别硬冲突、共享文件、依赖边与未知边界，产出可解释的 `SchedulingPlan.batches`。
- 新增 `pi.appendEntry()` 检查点：写入 `dteam-plan` 与 `dteam-scheduling`，不污染 LLM 上下文。
- 把 plan / fileGraph / scheduling / step task-strategy-files 加入 `dteam-report.details`，完成后可回看计划、批次与冲突原因。
- 新增运行时 compact widget 任务树：显示模式、完成/总数、耗时、运行中 worker 的最新输出与延迟原因。
- `/dteam` 新增内容标签页：`0 Overview`、`1 Batches`、`2 Workers`、`3 Signals`、`4 Reports`。

### Changed
- `team` 不再简单以固定 `batchSize` 并行；现在先走预检批次：无冲突仍并行，明显冲突自动拆成批次。
- `solo` / `chain` 现在只携带 fileGraph / scheduling 信息，不改变 planner 给出的执行顺序。
- 完成状态不再立即清除：widget 与 `/dteam` 保留上一轮结果，直到下一次 `dteam(action="run")` 开始。
- 已完成的 worker 在 widget 中用删除线 + 暗色弱化；运行中/失败/延迟使用更清晰的图标与颜色语义。
- `Workers` 标签页显示步骤文件与每个 worker 最多 2 行输出，避免调试面板式堆叠。
- 给 `SchedulingPlan` 新增 `delayedSteps`，解释每个延迟步骤及其原因。

### Out of scope
- 没有固定的六阶段流水线。
- 没有自定义角色系统；保留五个硬编码角色。
- 没有文件锁、worktree 或自动 merge/rebase。
- 默认没有持久化/恢复或进程级隔离。
- 没有 TypeScript compiler API 或 Babel AST；文件图仍是文本扫描。

### Verification
- `npm run build` 通过。
- `npm test` 通过（19 个测试文件，302 个测试）。

## [0.4.2] - 2026-06-11

### Changed
- 重新校准 dteam 在文档中的定位：Pi 中的轻量多子 agent 协作引擎；简单任务由主 LLM 直接处理，只有复杂任务才调用 dteam。
- 路线图把固定流水线降级为“暂不做”，把 UI 可观测性作为 0.5 的起点。
- 新增对 @juicesharp/rpiv-todo、SwarmFlow、MiMo Code 与 pi-subagents 的借鉴边界。

### Notes
- 此版本主要调整文档与发布元数据；不改变运行时 API。

## [0.4.1] - 2026-06-08

### Added
- 新增后台任务稳定性实施方案，后归档到 `doc/90-归档/版本实施方案/42-v0.4.1-后台任务稳定性实施方案.md`。
- 新增 `tests/index-background-run.test.ts`，覆盖后台 `run` 立即返回后不得调用 `onUpdate`（流式更新回调）的回归场景。
- 新增根 `CHANGELOG.md`，记录版本级用户可见变化。
- `dteam-report`（结果报告）完成消息进入主对话，用户不再只看到启动时的 `runId`。

### Changed
- `dteam(action="run")` 现在明确使用 **后台任务模式**：启动只返回 `runId`；实时进度主要通过 `/dteam` 面板、widget 与状态栏观察，完成后通过 `dteam-report` 通知主对话。
- 把启动通道与运行时显示通道分离：工具调用返回后，后台执行只更新 UI / 状态栏 / 通知，不再借用已经结束的工具调用通道。
- 保留 `availableTools` 的方案 D：主 LLM 仍显式传入 worker 可用工具的全集；dteam 不扫描运行时加载的工具。
- 更新文档导航、路线图、API 参考与系统架构描述以匹配后台任务模型。

### Fixed
- 修复工具调用结束后继续使用 `onUpdate` 导致的 `Agent listener invoked outside active run` 崩溃。
- 移除后台运行对 `onUpdate` 的依赖，避免越界的部分更新。

### Verification
- `npm run build` 通过。
- `npm test` 通过（当前基线：16 个测试文件全部通过）。

### Impact
- 调用 `dteam(action="run")` 后用户立即收到 `runId`，不应期待工具调用本身持续流式输出。
- 通过 `/dteam` 观察实时过程；最终结果见 `dteam-report`。
