# dteam 重定位为模型分级路由执行层

> **状态：✅ 有效（模型分级执行层权威；主代理路由、结果模型与运行中主动协调分别由 ADR 0020、0021、0024 补充）**
> **推翻**：[ADR 0006](./0006-dteam重定位为对抗式合议.md)（对抗式合议）+ [ADR 0007](./0007-对抗回合结构与积分制.md)（对抗回合结构与积分制）——经原型验证"繁琐且无用"（积分制成本与收益不成正比，git `78e03a7`）。
> **保留有效**：0001（有立场替代层）、0002 精神（角色收敛）、0004（不做 resume）。0005 的执行基底（进程内 `AgentSession` + Logical Isolation、Multi-Provider Routing、Adaptive Concurrency）保留并承载新定位；0005 的 Signal Store 与 Orchestrator Loop 在本 ADR 砍掉。
> **实施状态**：模型分级定位已生效；0.8 的 T1/T2/T3 fresh worker、档位路由、同档候选、五分钟 attempt、十分钟 timeout recovery、主代理相邻升级和会话级后台运行时已实现。这里的 `dispatch / respond / recover / wait` 早期四项工具形态是本 ADR 当时的决策时序，后续已由 ADR 0018、0024 演进为当前五工具；旧 Orchestrator Loop、五角色与 Signal Store 已删除，当前运行态由 Worker Snapshot、Signal Log 和 `/dteam` 展示。

## 1. 一句话决定

dteam 从「对抗式合议」重定位为：**模型分级路由执行层——主模型（T1）思考/路由/验收，小任务 fan-out 给小模型（T3）批量并行做，思考跟随档位；同档可用性自动候选，跨档由主代理按 T3→T2→T1 相邻决定。**

## 2. 背景：为什么放弃对抗式合议，为什么是这个新定位

对抗式合议（0006/0007）经原型验证后被判定"繁琐且无用"——积分制成本与收益不成正比。更深的根因：对抗式合议和 0005 自发生长**同属一个失败模式**——"先发明一个重型编排机制，再让任务往机制里套"。dteam 三次定位（自发生长 → 群策群力 → 对抗式合议）都败在这。

新定位的来源不是机制设计，是**真实痛点**：强模型做小任务是**双重浪费**（贵 + 慢）。507 的 iOS 项目 Curio 的真实开发轨迹印证：大量 refactor / UI 小任务积压，本该用小模型批量做，却全压在强模型上串行。一线实践（zcode-swarm 插件一手源，追溯证据 `doc/references/20-能力参考/29-zcode-swarm蜂群插件参考.md` + 用户群聊）独立演化出"主模型调度 + 小模型执行 + 独立审核"的分立结构，印证方向。

**关键差异化**：dgoal 是单模型建检（全程一个强模型），结构上没有"模型分级"。dteam 的存在理由 = 给 dgoal 没有的"分级路由"能力——这是前几次定位都没找到的、dgoal 真正做不到的东西。

## 3. 定位钉死：模型分级路由

**dteam = 模型分级路由执行层。**

主模型（T1 思考档）是 owner，负责思考/决策/综合/路由/验收；小任务 fan-out 给 T3 快速档小模型批量并行；思考强度跟随档位；同档候选由 Manager 自动尝试，硬失败、质量问题或 timeout 回传主模型，由主模型决定 retry、fresh 验收或按 T3→T2→T1 相邻升级。

**vs dgoal（零重叠）**：

| | dgoal | dteam |
|---|---|---|
| 模型 | 单模型全程 | 多模型分级路由 |
| 形态 | 主代理单兵带 plan + 独立审核审 DoD | 主模型路由 + fan-out 小模型 + fresh 验收 + 回退 |
| 适合 | 单兵够用、需独立验证完成 | 有大量小任务可分级并行、需降本加速 |

两者独立并列，不合并，不自动切换。主 LLM 自己判断用哪个。

## 4. 核心机制

### 4.1 Model Tier 三档（取代五角色）

旧五角色（explore/design/build/check/close）是**职能分工**（流水线/对抗视角产物，已放弃）。新定位下 dteam 内部的"角色"= **能力分级**：

| 档位 | 模型 | 思考 | 默认工具 | 用途 |
|---|---|---|---|---|
| **T1 思考档** | 旗舰 | 高 | 默认只读；显式最小授权写 | 思考 / 决策 / 验收 / 回退重做 |
| **T2 标准档** | 标准 | 中 | 默认只读；显式最小授权写 | 常规实现 |
| **T3 快速档** | 快速 / 本地 | 低 | 默认只读；显式最小授权写 | 机械小任务 |

- **标准锚定供应商产品线层级**（每家供应商都已分好旗舰/标准/快速三线），价格为辅验证。
- **思考强度跟随档位**（T1 高 / T2 中 / T3 低），不独立成维——理由：思考收益随档位降低而递减（小模型高思考不划算），且难任务走回退换强模型（自带高思考），不需要让小模型多想。
- **标准本质是人为划档**（模型能力连续，档位是离散近似），不是客观物理边界。

### 4.2 当时的单工具形态（已被 ADR 0013 + 0018 更新）

本 ADR 当时决定暴露单工具 `dteam({ type: "dispatch" | "respond", ... })`；随后 ADR 0013/0018/0024 将公开工具演进为当前 `dteam_dispatch / dteam_respond / dteam_control / dteam_recover / dteam_wait` 五工具，以下只保留决策时序：
- `dispatch` 创建 fresh 进程内 worker session（Logical Isolation，不继承主会话），立即返回接收状态，结果通过 parent event/follow-up 通知。
- `respond` 回应 waiting worker 的结构化请求；timeout recovery 支持 `retry`、相邻 `escalate`、`extend`、`stop`，恢复使用 fresh session 和裁剪摘要。
- **执行 / 验收 / 恢复都是 dteam 的不同用法**；主代理并发调用多个 dispatch = 并行 fan-out；`/dteam` 展示 Worker Snapshot 实时状态。

单工具够用的关键：dispatch 创建的 worker 都是 fresh session，验收 worker 天然不看主会话/方案出处——所以验收不需要第二个工具。

### 4.3 回退与升级（可用性兜底）

- **同档候选**：小模型报错、限流或工具异常时，Manager 只自动尝试当前 tier 的后续候选。
- **硬失败、质量不过或 timeout**：回传主模型；主模型可经结构化 `respond` 选择 recovery，或重新 dispatch 下一轮。
- **跨档升级**：只能由主代理按 `T3 → T2 → T1` 相邻决定；Manager 不自动从 T3/T2 跳到 T1。

### 4.4 fresh 验收（对抗主模型倾向）

主模型既是分配者又是验收者，有倾向性（给自己分配的活放水）+ 上下文锚定——这是 dgoal「不让学生判卷」原则**从"完成判定"迁移到"路由+验收"**。

dispatch 的 fresh 特性保证：主模型想验收时，验收 worker 是独立 fresh session，不看主会话/方案出处。**这是复活 ADR 0007 的"fresh 独立 check 对抗主模型倾向"零件**——不是回到对抗式合议（那个积分制/多轮对抗繁琐），是把这一个有效零件用在 dispatch 的验收用法上。

## 5. 推翻了什么

| 旧 | 推翻理由 |
|---|---|
| 0006 对抗式合议 | 原型验证繁琐无用；仍是"造重型机制"的失败模式 |
| 0007 对抗回合 + 积分制 + N design 差异化 + summary 不转原文 | 同上；但 **fresh check 零件复活**到验收用法 |
| 五角色（explore/design/build/check/close 职能分工） | 被 T1/T2/T3 能力分级取代 |
| Orchestrator Loop（独立编排循环） | 主模型自己路由，不要独立 loop |
| 旧 Signal Store（信号驱动编排，0005 保留项） | 不恢复 TTL/编排循环；0.8 仅保留当前会话的 Signal Log、Worker Snapshot 和结构化等待请求 |

## 6. 保留有效

| 基底 | 说明 |
|---|---|
| 进程内 `AgentSession` + Logical Isolation（0005） | dispatch 的实现基底 |
| **Multi-Provider Routing + FallbackModels**（0005） | 新定位核心，加 `tier` + `thinking` 字段激活 |
| Adaptive Concurrency（0005） | 并行 fan-out 需要 |
| 0001 有立场替代层 | dteam 仍是贴合 507 工作流的替代层 |
| 0002 精神（角色收敛） | 从五角色收敛成三档 |
| 0004 不做 resume | 新定位不跨任务持久化 |

## 7. 代价与权衡

| 取舍 | 代价 | 换来 |
|---|---|---|
| 放弃对抗式合议 | 牺牲了"方案经多视角对抗检验" | 换来轻量（单工具 + 三档，不造重型机制） |
| 五角色 → 三档 | 旧 prompt / 工具配置要改 | 换来和模型分级路由自洽的内部结构 |
| 砍 Orchestrator Loop / Signal Store | 失去信号驱动编排 | dispatch fan-out + 收结果更简单直接 |
| 主模型路由有倾向性 | 可能偷懒 / 上下文干扰 | fresh 验收兜底对抗倾向 |
| 独立不合并 dgoal | 两个扩展要维护 | 换来真差异化（分级路由 vs 单模型），避免合并后边界含糊 |

## 8. 实施默认与待定分支

已在 0.7.0 dteam 实施 Phase 1 收敛的默认：

- **fresh 验收默认可选**：关键任务由主模型显式以 T1 + 只读 `tools` 调 dispatch；不为每次产出强制增加质量闸门。
- **T3 默认只读**：独立小改需调用方在 `tools` 显式授予限定 `edit` / `write`；回退不得越过该显式上限。

已验证的实现：

- 0.8 `dteam.dispatch` 立即返回结构化接收状态；主模型通过 parent event/follow-up 收到完成或等待通知，并经 `dteam.respond` 恢复阻塞请求。

仍留实施验证的分支：

- dteam 与 dgoal 在同一会话里的配合细节（dgoal goal 里调 dispatch fan-out）

## 9. 关联

- **推翻**：0006、0007
- **保留**：0001、0002 精神、0004、0005 执行基底（进程内 AgentSession / Multi-Provider Routing / Adaptive Concurrency）
- **术语**（已同步 `doc/术语表.md`）：Model Tier / Thinking Budget / dteam / timeout recovery / fresh 验收
- **外部依据**：Curio 项目真实开发轨迹（本地调研时核验）、zcode-swarm 插件一手源（追溯证据 `doc/references/20-能力参考/29-zcode-swarm蜂群插件参考.md`）、ZCode 用户群聊实践
- **姊妹项目**：[`pi-dgoal`](../../../pi-dgoal)（单模型建检，独立并列）
- **设计参考**：ant-colony（多态分工 + Multi-Provider Routing + Adaptive Concurrency 的源头）、swarm coordinator 形态（主模型派发 worker）
