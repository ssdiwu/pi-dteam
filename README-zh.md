# dteam

[English](./README.md) | 简体中文

> Pi 扩展：让 Pi 干活时用便宜的小模型取证、探索带证据的技术候选和做机械活，你的强模型只管判断和收口——省 token、省时间。

## 这是什么

dteam 是 [Pi](https://github.com/earendil-works/pi-mono) 的一个扩展。装上之后，当主模型遇到非极小的代码任务（要读代码、查事实、探索技术路径、做改动、跑验证），它可以按 dteam 协议把取证、带证据的候选探测和机械活派给便宜、快速的小模型（T3），把结果汇报回来；需要更强能力时逐级升级到标准模型（T2）或旗舰模型（T1）。**你用的那个强模型始终负责理解任务、做决策、做最终验收**——它只是不再亲自去读每一个文件、跑每一个小检查。

一句话：**小模型干活，强模型判断。**

## 装了之后你会感受到什么

- 同样的任务，**花得更少、跑得更快**：读文件、找事实、探索带证据的技术候选和机械改动这些活交给了便宜模型，强模型的调用次数和 token 显著下降。
- 强模型**专注真正需要它的部分**：问题理解、方案决策、冲突裁决、关键验收。
- 你**不用手动选模型**：dteam 按任务需要自动路由档位；想细看或接管，用 `/dteam` 命令。

## 和 dgoal 的关系

dteam 和 [`pi-dgoal`](https://github.com/ssdiwu/pi-dgoal) 是两个独立的 Pi 扩展，正交可组合：

- **dteam**：多模型分级路由——让便宜模型干活、强模型判断。
- **dgoal**：单模型建检循环——给目标冻结验收契约、做独立审核。

需要省 token / 省时间用 dteam；需要冻结验收和独立审核用 dgoal；两者都要就组合。怎么选看[触发协议](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/架构/14-dteam触发协议.md)。

## 快速上手

父会话记账需要 Pi 1.8.0+ 提供的 `pi.appendUsage()`（旧版 Pi 上跳过记账，不影响派发）；`peerDependencies` 按 Pi 约定声明为 `"*"`。每次工作者候选尝试单独暂存各轮完整、非零的模型用量，收尾时逐条向仍打开的父会话追加一次，计入底栏费用与 `/session` 统计。失败候选、重试和取消的尝试只要已收到用量都计入。父会话提前关闭时，该次尝试尚未入账的用量会跳过（`parent_usage_skipped`），重开后不会补记。

dteam 必须有个人配置文件，不按模型名猜档、也不静默回落当前模型。

```bash
# 1. 配置档位模型 ~/.pi/agent/pi-dteam.json：
# {
#   "tiers": {
#     "T1": ["openai-codex/gpt-5.6-terra:high"],
#     "T2": ["openai-codex/gpt-5.6-luna:medium"],
#     "T3": ["openai-codex/gpt-5.3-codex-spark:low"]
#   }
# }

# 2. 装到 Pi
pi install "$(pwd)"

# 3. 在 Pi 里 /reload

# 4. 让主模型干一个非极小的代码任务，观察它自动派 T3 取证
```

配置文件缺失或不完整时，dteam 会在启动时提醒并拒绝派发。每档是按顺序尝试的候选数组，格式 `provider/model[:thinking]`，后续项是回退模型。

## 档位

| 档位 | 模型 | 思考 | 用途 |
|---|---|---|---|
| **T1 旗舰** | 旗舰模型 | 高 | 思考、决策、关键验收、回退重做 |
| **T2 标准** | 标准模型 | 中 | 常规实现 |
| **T3 快速** | 快速 / 本地模型 | 低 | 机械小任务、取证探测 |

- 默认**只读**；任何写入都要在派发时显式 `addTools` 授权并声明项目相对 `writeScope`。
- 每个 worker 有初始工作工具调用额度（T3 60 / T2 120 / T1 180）；`dteam_signal` 与最终 `dteam_report` 不计入。

## 五个工具（主模型使用，你一般不用直接碰）

`dteam_dispatch`（派发）、`dteam_respond`（回应 worker 请求）、`dteam_control`（向运行中 worker 发送 steer、要求优雅停止或强制取消）、`dteam_recover`（超时恢复）、`dteam_wait`（等待 worker 事件）。`dteam_control` 不需要 `requestId`，不授予工具、不扩大 `writeScope`，只作用于 `running` worker。其 steer / graceful-stop 结果区分 `queued`、`injected`、`superseded`、`expired`；`injected` 只表示指令已离开 Pi 队列，绝不表示 worker 已理解或执行。`dteam_wait` 只返回有界、脱敏投影：worker task、完整 Snapshot 和原始 request/event payload 都不会进入 tool result。`/dteam` 同时显示 context usage 与待回应请求的精确 response type；在浮窗中按 `m` 编辑全局 T1/T2/T3 候选链，保存只影响后续派发。

## 开发与测试

开发与验证使用 Pi SDK 1.8.0。

```bash
npm test
git diff --check
```

改动入口、生命周期、事件或 TUI 时，需从当前 checkout 在 Pi 中加载扩展，在隔离 worker 上跑最小 dispatch → report/wait 流程；真实模型与 TUI 检查与自动测试分开报告。贡献者边界见 [`AGENTS.md`](https://github.com/ssdiwu/pi-dteam/blob/HEAD/AGENTS.md)；工具契约见 [`doc/架构/12-API参考.md`](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/架构/12-API参考.md) 与 [`doc/规格/40-主代理运行中主动协调需求规格.md`](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/规格/40-主代理运行中主动协调需求规格.md)。

## 深入

- [文档导航](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/README.md) —— 所有文档的入口
- [术语表](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/术语表.md)
- [工具 API 参考](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/架构/12-API参考.md)
- [什么时候用 dteam vs dgoal](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/架构/14-dteam触发协议.md)
- [项目路线图](https://github.com/ssdiwu/pi-dteam/blob/HEAD/doc/references/30-路线图/30-项目路线图.md)
- [CHANGELOG](./CHANGELOG.md)
