# pi-dteam 文档入口

> 本目录记录 dteam 的当前定义、决策与证据。
>
> 当前主线：**dteam = 模型分级路由执行层 + 主代理证据驱动多轮路由协议 + 会话级后台运行时**。主代理负责定义证据问题、分轮派发、综合、升级、运行中主动协调与验收；Worker Manager 只负责已派发 worker 的生命周期、signal、可行动发现、主动控制安全边界和统一报告。
>
> 与 [`pi-dgoal`](../../pi-dgoal) 独立并列：**dteam = 多模型分级路由，dgoal = 单模型建检循环**。主 LLM 自己判断用哪个，不合并，不自动切换。
>
> **实施状态**：0.7 T1/T2/T3 fresh dispatch 基础、0.8 Worker Manager 与五工具、ADR 0020 主代理协议、ADR 0021 统一 WorkerReport 和 ADR 0024 主代理运行中主动协调已落地；当前实现与验证记录见 [`规格/40-主代理运行中主动协调需求规格.md`](./规格/40-主代理运行中主动协调需求规格.md)。

1. [术语表](./术语表.md) — dteam 项目语言与禁用同义词（命名权威）
2. [架构正文](./架构/) — 当前机制的唯一正文
3. [规格正文](./规格/) — 契约、接口与产品规则的唯一正文
4. [决策档案](./决策档案/) — 难逆转决定的刻碑
5. [经验笔记](./经验笔记.md) — 可改的做法与避坑经验
6. [代理协作规则](../AGENTS.md) 与 [工程入口](../README.md)

`doc/架构/` 是当前机制的权威正文；`doc/规格/` 是当前契约与验收记录的权威正文；`doc/决策档案/` 是决策权威；`doc/references/` 保存来源、验证证据、路线图与历史方案，不维护第二份现行机制正文。

## 架构正文（`doc/架构/`）

| 文件 | 回答什么 |
|---|---|
| [10-系统架构.md](./架构/10-系统架构.md) | 当前已实现的产品定位、模型分级路由、主动协调、dispatch、回退、fresh 验收 |
| [11-角色系统.md](./架构/11-角色系统.md) | T1/T2/T3 档位、默认思考与工具白名单、fresh 验收 |
| [12-API参考.md](./架构/12-API参考.md) | 五个公开工具的契约、主动控制、显式等待与内部报告协议 |
| [14-dteam触发协议.md](./架构/14-dteam触发协议.md) | 主 LLM 什么时候该用 dteam vs dgoal |
| [15-dteam会话级后台运行时与信号协议.md](./架构/15-dteam会话级后台运行时与信号协议.md) | 0.8 Worker Manager、后台 worker、有类型星型 signal 与 `/dteam` Modal 的设计蓝图（**0.8 历史蓝图，仅追溯**） |

## 规格正文（`doc/规格/`）

| 文件 | 回答什么 |
|---|---|
| [40-主代理运行中主动协调需求规格.md](./规格/40-主代理运行中主动协调需求规格.md) | 已实施的主代理运行中主动协调需求与验收合同、验证记录 |

## 决策与经验

- [决策档案/README.md](./决策档案/README.md)：ADR 索引。当前决策权威与已被推翻的条目都在该索引表里；修订以「后记」追加，不改写原文。
- [经验笔记.md](./经验笔记.md)：可改的做法与避坑经验（现象 + 做法 + 证据），不承载术语定义或架构决策。

## 证据与历史（`doc/references/`）

只保存来源、验证记录、路线图与历史阶段，不维护第二份现行机制正文：

| 目录 | 内容 |
|---|---|
| `references/20-能力参考/` | 外部能力参考（pi-intercom、Wayfinder/Ponytail、多 worker 编排系统、zcode-swarm、Skill-MAS、Pi 版本兼容性、扩展 API、Routa、harness、swarm-ide、gemma concurrent、OpenTeams 等）及 `agents/` 下的历史做法参考 |
| `references/30-路线图/` | 项目路线图（dteam 演进计划的唯一权威正文所在位置）、0.8 实施切片与未实施候选 |
| `references/90-归档/` | 早期版本实施方案（0.4.1–0.6.0）、被推翻的架构与路线图草案、对比调研与 `版本实施方案/smoke-logs/` 真实冒烟日志 |

## 维护规则

- 机制变化 → 更新 `doc/架构/` 对应正文；契约或验收规则变化 → 更新 `doc/规格/`；难逆转决策 → 新增 ADR 并同步索引；可复用做法 → 追加 `经验笔记.md`。
- 历史方案与来源沉淀 → 放入 `doc/references/` 对应子目录，不与现行正文并行维护。
- 用户可感知的已完成变化 → 日常写入本仓中文 `CHANGELOG-zh.md`，准备发布时按版本把同一版本条目同步进英文 `CHANGELOG.md`；两份只写用户可感知事实且都随 npm 包发布。

## Contributing (English)

- User-facing behavior and setup: [README.md](../README.md) / [README-zh.md](../README-zh.md), cross-linked at the top.
- Development and tests: `npm test`, `git diff --check`; see "Development and tests" in either README. Entry/lifecycle/event/TUI changes also need a minimal dispatch → report/wait flow on an isolated worker in Pi.
- Contracts: [AGENTS.md](../AGENTS.md), [规格/40-主代理运行中主动协调需求规格.md](./规格/40-主代理运行中主动协调需求规格.md), and [架构/12-API参考.md](./架构/12-API参考.md). Sections above are internal notes in Chinese.
