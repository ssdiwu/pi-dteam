# pi-dteam — Agent 规范

## 文件职责与阅读顺序

- 本文件只记录多模型 worker 执行层长期工程、安全与交付边界，不复制当前工具数量、角色/档位清单、实现完成度或 ADR 编号表。
- 修改前读取 `README.md`、`doc/README.md`、`doc/术语表.md`、`doc/架构/`、`src/README.md`、当前类型中心和相关 ADR；公开工具、模型档位、报告与控制契约以当前代码、类型和测试为准。
- 被覆盖的 ADR、旧角色、旧 loop 或历史信号设计只提供背景，不得回流为平行在役路径。
- `doc/架构/` 是当前机制的唯一正文，`doc/规格/` 是契约、接口与产品规则的唯一正文；`doc/references/20-能力参考/`、`doc/references/30-路线图/` 与 `doc/references/90-归档/` 只是追溯用证据，不是现行正文，不从这些文本恢复平行在役路径。已实施的主代理运行中主动协调需求规格现位于 `doc/规格/40-主代理运行中主动协调需求规格.md`。

## 协调与安全边界

- 主代理负责理解目标、拆分独立证据问题、筛选报告、解决冲突和最终收口；Worker Manager 只管理已派发 worker 的隔离会话、生命周期和事件。
- worker task 必须自包含且有界；跨档只传最小 handoff 事实、约束和不确定项，不传完整会话或隐式 P2P 消息。
- worker 报告区分实际活动、事实、验证深度、剩余工作与不确定项；主代理不得把局部 scope 或“动作完成”外推为父目标完成。
- finding、request、control、recovery 和 wait 只通过结构化事件流转，不解析自由文本来猜状态或进度。
- 动态工具能力最小授权、有限次数且受 worker scope 约束；密钥、用户配置、完整 prompt、敏感输出和私有路径不得进入日志或用量账本。
- 取消、恢复、模型升级和真实 worker 调用都有成本或副作用；遵守确认、预算、fresh session 和相邻升级边界。

## 架构与失败恢复

- 会话隔离、模型选择、Manager、事件消费、报告、用量和 TUI 各自保持单一职责；不要重新引入独立 orchestrator loop 或平行状态系统。
- 公开工具或 WorkerReport 变化必须同步类型、Manager、入口、TUI、测试和文档消费者。
- 运行中事件一次消费，超时恢复使用 fresh session；中断可写 worker 后必须由 fresh 只读 worker 检查 scope diff 与定向验证。
- 调试先建立可重复 worker/report/event 测试；连续两次同类失败且范围未缩小时停止原路径，重读当前 ADR 和类型。
- TUI 只是展示层；渲染失败不能改变 worker 生命周期、报告、取消或用量记录。

## 验证

```bash
npm test
git diff --check
```

- 入口、生命周期、事件或 TUI 变化还需从当前仓库加载扩展，执行最小 dispatch→report/wait 流程；控制、取消或恢复只在隔离 worker 上验证。
- 真实模型行为和 TUI smoke 与自动测试分开报告；未执行真实调用时明确说明。

## 文档与 Git

- 工具、档位、隔离、报告、事件、恢复、用量或用户行为变化时同步两版 README、术语、架构文档和必要 ADR；`README.md` 与 `README-zh.md` 顶部互链，英文贡献导航在 `doc/README.md`。
- 两份变更日志都在本 GitHub 仓库维护：`CHANGELOG.md` 是英文发布记录，`CHANGELOG-zh.md` 是中文日常记录；两份只写用户可感知事实，不写验证日志、内部过程或纯文档整理。
- 日常用中文把已完成的用户可感知变化写入 `CHANGELOG-zh.md`；准备发布（release）时按版本把同一版本的用户可感知条目同步进英文 `CHANGELOG.md`，两份都保留该版本记录，并核对版本、日期与 issue 链接。
- `README.md` 是英文默认版（npm 默认展示），`README-zh.md` 是同包附带的中文版；两份 README 与两份 changelog 都随 npm 包发布。发布前用 `npm pack --dry-run --ignore-scripts --json` 核对清单包含 `README.md`、`README-zh.md`、`CHANGELOG.md`、`CHANGELOG-zh.md`。
- 未经用户明确要求，不执行 commit、push、tag 或 npm publish。
