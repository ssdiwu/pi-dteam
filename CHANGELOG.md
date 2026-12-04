# Changelog

This project follows the basic format of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). For tagged releases, use the version from the Git tag. The tagged release is maintained by the release owner in this English `CHANGELOG.md`; daily user-perceivable changes are recorded in the Chinese `CHANGELOG-zh.md` in this repository. Both files contain user-perceivable facts only and ship in the npm package.

For new releases, use headings in the format `## [x.y.z] - YYYY-MM-DD`. When an entry can be linked unambiguously to a GitHub issue, append `(#xx)`. Historical entries keep their original heading format.

## [0.11.0] - 2026-12-04

- Added an offline usage-accounting integration test that runs via `npm test`, using a real `SessionManager` to verify persistence and statistics after reopening. Two workers each went through one empty output and one candidate fallback. After reopening the parent session, the four usage records total 20 tokens and cost 0.5.
- At the end of each worker candidate attempt, complete non-zero model usage is counted into the still-open parent session's footer cost and `/session` statistics, including usage received before a failure, fallback, retry, or cancellation. If the parent session closes early, that attempt's pending usage is not recorded retroactively. Accounting relies on `pi.appendUsage()` from Pi 1.8.0 and is skipped on older Pi versions; `peerDependencies` is declared as `"*"` per Pi convention.

## [0.10.1] - 2026-11-25

- Supports worker dispatch, structured reports and waits on Pi 1.6.0.

## [0.10.0] - 2026-08-09
### Added
- Added a fifth model tool, `dteam_control`: the main agent can `steer`, `graceful_stop`, or `cancel` a `running` worker without a `requestId`; proactive control grants no tools and does not expand `writeScope`, and a writable worker that is forcibly cancelled returns an interruption guard synchronously.
- Workers can now submit actionable `finding`s with `summary` / `evidence` / `impact`; events are merged and deduplicated with bounds per worker and consumed once by `dteam_wait` or an idle / settled follow-up, while ordinary `progress` still only updates observable state.
- Worker Snapshots and `/dteam` details now include read-only context usage, redacted pending-request summaries, and the exact response type; expanding `dteam_wait` provides readable `dteam_respond` / `dteam_recover` response hints.

### Changed
- Proactive coordination by the main agent during a run is now a default capability: after consuming an actionable finding, the main model decides on its own whether to forward it across workers, correct course, converge gracefully, or force cancellation; the Worker Manager continues to handle only delivery, lifecycle, and safety boundaries, with no return of the Orchestrator Loop, polling, worker P2P, or automatic dispatch.
- `dteam_signal(kind="finding")` now requires three non-empty fields of at most 1000 characters each and rejects extra or cross-kind fields according to the signal kind; after upgrading, run `/reload` in Pi to activate the fifth public tool and its new schema.
- Proactive control now has an internal command ID and `queued / injected / superseded / expired` delivery states; consecutive steers or graceful stops use latest-wins within the same logically isolated worker session, and all displays make clear that leaving the queue does not imply the worker executed the command.

### Fixed
- Added bounded-delay coalescing for short-window duplicate findings while the main agent is idle, so repeated findings from the same worker do not trigger consecutive follow-ups; main-agent cancellation, user cancellation, and session shutdown now retain distinct `cancelInitiator` values, and explicitly abandoning a worker still clears old pending replay events.
- Fixed `dteam_wait` misleadingly showing `pendingWorkerIds` as "still waiting": the result projection now says "returned this round / no events this round" and makes clear that pending only means the worker did not enter `ready` this round, not that it is still running or must be waited on; event queue and single-consumption behavior are unchanged.
- After same-tier fallback, a timeout-recovery wait window, or timeout fresh recovery, a previous candidate's late `dteam_signal` is now fail-closed before being written to the Signal Log, Snapshot, Request State, or parent event; signals and reports are both bound to the current `candidateId`, preventing an old session from polluting a new attempt.
- Fixed the Signal Log Snapshot being projected only after a blocking request had already been registered in Request State, which made `/dteam` briefly show a missing pending request; context usage no longer reuses stale values when compaction reports unknown, the API is missing, or the getter throws.
- Fixed `dteam_wait`'s execution layer writing full JSON into session content/details: it now returns only a human-readable bounded projection, no longer exposing the worker task, full Snapshot, or raw request/event payloads.


## [0.9.3] - 2026-07-31
### Changed
- Synced development dependencies to Pi 0.83.0 and documented the compatibility boundary where `ModelRuntime` replaces the old session model/auth parameters.

### Fixed
- Fixed an issue on Pi 0.83 where a fresh worker could resolve but not call a custom provider registered by the parent extension; workers now copy only the selected provider's native runtime or config into a standalone `ModelRuntime` and do not load third-party extension tools.

## [0.9.2] - 2026-07-27
### Added
- With `DTEAM_DIAGNOSTICS=1`, worker failures with no assistant text now provide redacted, bounded transient diagnostics in `dteam_wait` (explicit wait) and the Worker Snapshot; nothing is collected or exposed by default, and nothing is written to persistent logs.
- `/dteam` (management overlay) gained a global model-configuration page: edit ordered candidate chains for T1/T2/T3 and each candidate's thinking level, selecting models from Pi's catalog; saving takes effect for subsequent dispatches immediately, while already-accepted workers keep their original routing snapshot.

### Changed
- Evidence-driven routing by the main agent can now dispatch bounded candidate probes when the technical path is unclear; candidates must carry a claim, reproducible evidence, boundaries or risks, and a minimal verification action. The main agent retains adjudication and user-decision boundaries, and the Worker Manager adds no state, automatic dispatch, or persistent candidate queue.
- Synced development dependencies to Pi 0.82.1: `dteam_report` continues to use upstream strict JSON Schema support via `strict: "prefer"` while keeping plain tool-call fallback for models that do not support it.
- The top level of `/dteam` is now an always-visible "Running / History / Model Config" tab bar, with `▶` indicating the current view; `←/→` or `h/l` cycles through the three views.
- Fixed `/dteam`'s model catalog incorrectly listing every model known to Pi: it now shows only models the current user has authenticated for and can actually call.

### Fixed
- Fixed `dteam_report` being rejected on Codex models that support strict JSON Schema because of incomplete object-level `required`; empty `remaining` / `uncertainties` are now submitted as empty arrays, and non-strict models remain compatible with the old omitted fields.
- Fixed Pi 0.82 Codex strict tool calls rejecting `uniqueItems` / `oneOf`, which caused zero T3 output: `dteam_report` now relies on an internal parser to keep cross-checks for repeated activities and verification; workers that submit a valid report with no accompanying text now complete with the report summary.
- Local limits on `writeScope` and worker tasks are now explicitly scoped to the corresponding worker only; completion events, `dteam_wait` (explicit wait), and `/dteam` (management view) note that this scope does not mean the parent task is complete, preventing local limits from being misused as the overall delivery boundary.
- After compaction of the main session, dteam re-injects a bounded evidence summary of running, anomalous, or `partial` / `remaining` / `uncertainties`-bearing workers into the next model context once; worker transcripts are not stored and no restoration occurs across reload.
- When the main agent explicitly abandons a worker via `dteam_respond(cancel)` or `dteam_recover(stop)`, it now synchronously returns the writable interruption guard and clears that worker's queued parent events, preventing late replay of old `request`, `write_interrupted`, or other events in idle / settled phases after the terminal state; user cancellation via `/dteam` and the first guard for a timeout not explicitly stopped keep their original behavior.

## [0.9.1] - 2026-07-21

### Fixed
- After the main agent cancels a waiting worker via `dteam_respond` (the plain response tool) with `cancel`, `cancelled` and `write_interrupted` no longer replay as late follow-ups after idle / settled; the write guard is now returned synchronously in the `respond` result and can still be consumed by `dteam_wait` (explicit wait). User cancellation via `/dteam` keeps the original follow-up notification.

## [0.9.0] - 2026-07-21

### Added
- `dteam_respond` gained a `cancel` response: when a worker requests interaction (waiting), the main agent can cancel it directly, for example to stop a background worker when taking over a task, avoiding a worker idling after `deny` or replaying on completion and interrupting the main agent. This is not a general-purpose cancel tool and is available only while the worker is waiting; see ADR 0023.

## [0.8.9] - 2026-07-20

### Fixed
- Failures of read-only workers with no `writeScope` and no assistant text or `WorkerReport` are now kept only for later queries via `dteam_wait` (explicit wait) and `/dteam` (management view), and no longer trigger redundant follow-ups after the main agent settles; writable interruptions, timeout recovery requests, and other failure notices are unchanged.
- After a writable worker's timeout recovery guard has been issued and consumed as `write_interrupted`, choosing `stop` no longer forces the same scope to be returned again; the first interruption guard is still retained so the main agent can perform an integrity check.

## [0.8.8] - 2026-07-19

### Fixed
- After the main agent has handled timeout recovery via `dteam_wait` and chosen `stop`, `dteam_recover` now returns the terminal state synchronously and no longer appends a redundant failed follow-up after the main session settles; `/dteam` still retains the terminal state and the interruption notice for writable workers.

### Verification
- `npm test` (20 files / 151 tests), `git diff --check`, and Pi extension loading passed; four short T3 workers dispatched concurrently in a fresh Pi process all completed, with no real worker timeout.

## [0.8.7] - 2026-07-18

### Changed
- Moved the development and test chain to Bun (direct TypeScript execution): removed `tsc` (the TypeScript compiler), Vitest (the test framework), and precompile configuration; `npm test` now runs `bun test` directly.
- Tests now use `bun:test` (the Bun test API); because Bun module mocks are shared within a process, tests run with single concurrency to keep isolation stable.

### Verification
- `npm test` (20 files / 150 tests) and `git diff --check` passed.

## [0.8.6] - 2026-07-17

### Added
- Added an evidence-driven multi-round routing protocol for the main agent: non-trivial code tasks default to T3 dispatch across complementary evidence surfaces, and only concrete gaps get another round after aggregation; external information is sourced by the main agent and handed to T3 for bounded extraction, while long-term goals continue to be held by external maps such as dgoal, issues, and specs.
- `dteam_report` gained task `outcome`, actual `activities`, and required `verification`, clearly distinguishing Manager completion, task completion, actions performed, verification results, and remaining unverified items.
- Added a separate redacted numeric ledger at `~/.pi/agent/dteam-usage.jsonl`, recording tokens, cache, and cost for all worker assistant messages (including failures, fallbacks, and recovery attempts) for read-only aggregation by `pi-session-insights`.

### Changed
- The old worker-report shape is no longer compatible; after reload, reports must include `outcome / summary / activities / facts / verification / uncertainties?`. Completed events still inject the real `workerId` for facts only, and verification does not enter handoff.
- Expanded `dteam_wait` results and `/dteam` terminal details now show report completeness, actions, verification depth, evidence, remaining, and uncertainties in human-readable form without exposing raw JSON.
- Synced the system architecture, triggering protocol, API, source map, roadmap, glossary, and Wayfinder / Ponytail research conclusions; the routing benchmark was changed to a mechanism for later falsification and narrowing.

### Fixed
- Parent events are now single-consumption: after an event occurs it enters the Manager's pending queue; `dteam_wait` removes pending replay items even if it arrives after the event, and the main agent replays only still-unconsumed events after idle / settled, avoiding follow-ups triggered by already-known results.
- Worker terminal, candidate-switch, timeout, and cancellation paths now call `AgentSession.dispose()` after a bounded abort and ignore stale ctx encountered by legacy Pi compatibility ticks, avoiding lingering active handles or lifecycle exceptions after print/JSON processes finish.
- Switching away from a failed model candidate at the same tier now invalidates the previous candidate's report token and clears its WorkerReport, preventing fallback from reusing old facts / activities / verification without reporting, or misclassifying a late report from an old session as completed.
- `dteam_report` no longer consumes work-tool quota; its public schema now matches the parser in constraining `none + not_run + []` and non-empty verification evidence.
- `WorkerManager.receiveReport` now also reuses the shared parser, preventing non-tool recovery paths from bypassing WorkerReport enums, required fields, and cross-field invariants.
- The human-readable report projection in `dteam_wait` filters ESC and other C0/C1 control characters, keeping the same terminal-safety boundary as `/dteam` details.
- Fixed the status bar still showing a running count after `dteam_wait` consumed a worker terminal event; the status bar now follows Worker Manager lifecycle changes and clears in sync.

### Verification
- `npm run build`, test typecheck, `npm test` (20 files / 150 tests), Pi extension loading, and `git diff --check` passed.
- A fresh Pi JSON smoke test successfully consumed a `completed` event once through `dteam_wait`, produced no duplicate follow-up, exited normally, and kept appending to the usage ledger.

## [0.8.5] - 2026-07-16

### Added
- Added four public model tools: `dteam_dispatch`, `dteam_respond`, `dteam_recover`, and `dteam_wait`; workers must submit a structured `dteam_report` before completing, and the main model can pass sourced facts through a bounded `handoff`.
- Added explicit dependency waiting: wait for the next consumable event of a specified worker, returning a partial result or timeout without cancelling the background worker or repeating follow-ups.
- Added `writeScope` and `write_interrupted` guards for writable workers: interruption, timeout, failure, cancellation, shutdown, or a missing report returns the affected scope for a fresh T3 integrity check.

### Changed
- T1/T2/T3 are now read-only by default; `edit` / `write` require explicit minimal authorization on each dispatch.
- Timeout recovery was split out of ordinary responses and is now handled by `dteam_recover`; all tool results are compact by default, and `Ctrl+O` expands complete but human-readable details for responses, recovery, reports, and requests rather than raw structures.
- `dteam_wait` now shows the target worker, elapsed wait time, and timeout limit by default, refreshing the timer every second while running.

### Fixed
- Fixed escalated recovery omitting `dteam_report`, reusing the previous attempt's report, and omitting the write scope in timeout terminal states.
- Limited and redacted handoff content and rejected undefined handoff fields so overly long or sensitive context is not passed to a fresh worker.


## [0.8.4] - 2026-07-15

### Changed
- Calibrated the repository project map: archived overturned architecture, roadmap, and implementation material and completed navigation for the current runtime, tests, and decisions.

## [0.8.3] - 2026-07-15

### Changed
- The `/dteam` management modal now splits running workers from terminal history into two views switchable with the left/right arrow keys; history is shown newest terminal state first. Lists and details support bounded keyboard scrolling so a large number of workers cannot be clipped beyond view in the modal.

### Fixed
- Old blocking requests are cleared before a worker enters timeout recovery, preventing stale responses from leaking across a fresh attempt.
- `/dteam` details stay targeted by worker ID and keep showing the original record after the worker ends; non-interactive fallback output includes both running and historical records.

## [0.8.2] - 2026-07-15

### Added
- Workers can request a one-time tool-quota increase of +60 to +120 calls (in multiples of 10) from the main agent via a typed signal; if the quota is exhausted again, the main agent is explicitly asked to dispatch a fresh worker rather than auto-continuing.

### Changed
- Worker work-tool call quotas are now allocated by tier: 60 for T3, 120 for T2, 180 for T1; `dteam_signal` does not count toward the quota.

### Fixed
- Fixed the legacy `dispatch` path not parsing `provider/model[:thinking]` model-candidate suffixes, ensuring model IDs and thinking levels reach the fresh worker correctly.

## [0.8.1] - 2026-07-14

### Added
- Cross-tier escalation is now a main-agent decision: `T3 → T2 → T1` (ADR 0012); same-tier model candidates can still fall back automatically.
- Worker timeouts now enter a recoverable lifecycle: the main agent chooses same-tier `retry`, adjacent `escalate`, `extend`, or `stop` via `dteam.respond`; recovery creates a fresh worker and injects a length-bounded trimmed summary.
- `/dteam` lists and details now show worker text, thinking, current tool, last activity, and timeout diagnostics live.

### Changed
- The default budget per worker attempt is five minutes (`workerTimeoutMs=300000`), with a cumulative timeout-recovery cap of ten minutes for the same worker in the current session (`maxRecoveryBudgetMs=600000`).
- Model candidate configuration now uses a dgoal-style ordered array of `provider/model[:thinking]`; later entries form that tier's fallback chain.
- All user-visible durations and timeout wording use `s` or `mXs` instead of raw milliseconds.

### Fixed
- Unified redaction of worker results, live Snapshots, and parent events; common keys, connection strings, and Basic Auth credentials no longer enter recovery prompts or parent-agent events.
- Fixed background workers' tool-call limits not taking effect, initial attempts not respecting smaller total budgets, and cancellation during session creation not releasing concurrency slots.
- Fixed state/lifecycle issues caused by duplicate requests, tool-authorization API errors, external callback errors, and shutdown-delayed timer refreshes.
- Fixed the `/dteam` management modal having no border, title, or key worker information; it now shows a centered border, worker count, task, status, tier, and effective result information.
- Integrated the `pi.i18n.v1` bundle: the `/dteam` UI defaults to Chinese and follows the `pi-di18n` locale.
- Fixed duplicate messages caused by worker internal events appearing directly in the main conversation, and strengthened assistant-text extraction and constraints on final worker text.
- Added T1/T2/T3 tier-selection rules, fallback behavior, and dispatch/respond usage boundaries to the `dteam` tool descriptions.
- Further clarified the T3 default tool allowlist, the `addTools` permission boundary, and that `respond` does not create a new worker.
- Fixed the race where a worker timeout triggering `abort` was misreported as "no assistant text returned".

### Verification
- `npm run build`, `npm test` (13 files / 105 tests), offline Pi extension loading, and `git diff --check` passed.
- A real Pi CLI smoke test successfully accepted a T3 `read` worker: `workerId=aee2f8a9-152d-4ef6-bdb5-afb15704c89e`, `state=queued`; the main session enabled `dteam,read` and no files were modified.

## [0.8.0] - 2026-07-14

### Added
- Implemented the 0.8 session-level Worker Manager: `dteam` immediately accepts 1–32 workers, executes them in the background, and aggregates the completed results.
- Implemented typed A/B/C signals, blocking request/respond, restricted dynamic tools, the `/dteam` management view, and a second confirmation for cancellation.

### Changed
- The sole model tool changed from 0.7's `dteam_dispatch` to `dteam({ type: "dispatch" | "respond", ... })`; `/dteam` remains the user-facing management command.
- Added required personal model configuration at `~/.pi/agent/pi-dteam.json`: T1/T2/T3 are all mandatory; when the configuration is missing or incomplete, startup warns and dispatch is refused instead of silently falling back to the current `ctx.model`.
- Dynamic tools activate only from registered candidates and fail closed; third-party extension candidates degrade to built-in and dteam custom tools when they cannot be loaded safely with minimal privileges.
- Retained T1/T2/T3 tiered routing, same-tier candidate fallback, and shared concurrency; cross-tier escalation is decided by the main agent as T3→T2→T1. The workflow, Orchestrator Loop, TTL Signal Store, batch, P2P, and resume are not restored.

### Fixed
- Fixed worker cancellation or session shutdown not immediately interrupting a hanging prompt and concurrency slots being released too slowly.
- Fixed the `/dteam` management view not refreshing automatically as Worker Snapshots change, and handled asynchronous errors from steering/cancel races.

## [0.7.0] - 2026-07-10

### Added
- Added the sole public tool `dteam_dispatch(task, tier, thinking?, tools?)`: each call creates a fresh, logically isolated in-process worker; execution, optional fresh acceptance checks, and fallbacks all reuse this tool.
- Added T1/T2/T3 tiers: default thinking levels high/medium/low; T3 is read-only by default, and `bash` / `edit` / `write` must be explicitly authorized by the caller via `tools`.
- Added explicit model-routing environment configuration: `DTEAM_T1_MODEL` / `T2` / `T3` and the corresponding `_FALLBACK_MODELS`; only an unconfigured primary model falls back to the current `ctx.model`, and model tiers are never guessed.
- Added same-tier provider fallback, worker timeouts, Pi cancellation, and shared adaptive concurrency; cross-tier escalation is decided by the main agent. Initial concurrency is 2 and can drop to 1 on 429.

### Changed
- dteam switched from the 0.6.0 Orchestrator Loop entry point to tiered model dispatch; the main model owns routing, T3 can fan out in parallel, and critical tasks use read-only fresh acceptance via T1 as needed.
- Bumped `package.json` and `package-lock.json` to `0.7.0`; synced the root README, AGENTS, glossary, architecture/API/triggering protocol, roadmap, and ADR 0008 to current behavior.

### Fixed
- Dispatch deadlines now cover waiting for a concurrency slot, worker session creation, and the prompt; timeouts/cancellations wait boundedly for abort, avoiding early slot release before a fallback starts.

### Removed
- Removed the 0.6 Orchestrator Loop, Signal Store, five roles, Reporter, Signal UI, the `/dteam` slash command, and their tests/types/prompts; no compatibility entry point remains.

### Verification
- `npm run build` and `npm test` passed (5 files / 36 tests).
- Offline extension loading succeeded (`pi -ne -e ./index.ts --offline --no-session --verbose --list-models`).
- Real Pi smoke test: `pi -ne -e ./index.ts --no-session --model minimax-cn/MiniMax-M2.7 --tools dteam_dispatch -p '...'` called `dteam_dispatch(task="...", tier="T3", tools=["read"])`, returning `status=done`, `tier=T3`, `fellBack=false` with no fallback; other providers/models still need manual verification.
- Created Git tag `v0.7.0`; npm publish and remote push await 507's confirmation.

## [0.6.0] - 2026-06-22

> Initial redefinition landed 2026-06-18; output-contract refactor and end-to-end verification wrapped up 2026-06-22.

### Redefinition
- dteam was redefined from a "background two-dimensional orchestration engine" to a "goal-driven, spontaneously growing multi-worker collective-intelligence extension". Eighteen fundamental decisions are pinned down in [ADR 0005](./doc/决策档案/0005-dteam-0.6.0-重定义为自发生长召唤池.md).
- Clarified the boundary with the sister project `pi-dgoal`: **dteam = collective intelligence (summoning pool), dgoal = check-and-build loop (single worker + independent audit)** — independent and parallel, not merged and with no automatic switching.

### Overturned (kept for traceability)
- Overturned [ADR 0003](./doc/决策档案/0003-后台运行依附Extension-Runtime而非单次tool-call.md) (background runs depend on the Extension Runtime): dteam now uses a synchronous foreground Orchestrator Loop, no longer returns `runId` and no longer runs in the background.
- Overturned the old 0.6.0 "Task Plan + Live Plan + `mode: solo/chain/team`": there is no upfront Task Plan; the summoning trajectory is the plan.
- Removed two-dimensional orchestration (`solo/chain/team` organization modes × `direct/build_check/adaptive` execution strategies), exhaustive planner / quick rule-based plan / LLM JSON fallback, `SchedulingPlan`/`FileGraph` as the main axis, and process-level OS subprocess isolation as the default.

### Output-contract refactor and end-to-end verification wrap-up (2026-06-22)
- Orchestrator decisions changed from "free-text JSON + regex parsing" to the **Pi tool-calling contract**: added the `orchestrator_decide` custom tool (`decision-tool.ts`), where an LLM call is the structured decision that runLoop takes from the receiver. Eliminated probe-report P0-1 (JSON truncation causing goal failure).
- Check closure changed from "guessing passed from keywords" to the **tool-calling contract**: added the `check_conclude` custom tool (`check-tool.ts`) with structured passed/issues/summary. Eliminated P0-4 (fragile check verdicts).
- Added a `maxLength=200` constraint to the Orchestrator task field (`decision-tool.ts`), mitigating P1-2 (no task length limit).
- Marked `parseOrchestratorDecision` as deprecated (no call sites after tool calling went live; kept for reference); `parseCheckResult` is now a fallback for when check_conclude is not called.

#### Worker execution safeguards
- `leaf.execute` now has a `maxToolRounds` cap (default 8, `config.ts`) and calls `session.abort()` when exceeded, preventing unbounded tool calls by slow models; addresses the non-converging worker issue in the probe report.
- `leaf.execute` supports passing `extraCustomTools` through, allowing runCheck to inject `check_conclude`.

#### Orchestrator constraints (guard against loss of control)
- **Goal nature → role capability** (P0-2): the system prompt states that read-only/informational goals (read/query/describe/explain/locate) must not summon build/close roles, preventing workers from making unauthorized repository changes.
- **Switch strategy after consecutive failures** (P0-3): SummonStep gained an `interrupted` field marking workers halted by the tool limit; the user prompt appends a change-strategy warning after ≥2 consecutive failures/interruptions of the same role, and the system prompt forces changing roles, narrowing the task, or wrapping up.
- **Tightened the explore prompt** (P1-1): `agents/explore.md` was rewritten from "comprehensive survey" to "stay focused and stop once the goal is met, start from the most relevant files, limit each summon, explore on demand rather than exhaustively", preventing excessive worker tool calls.
- **Task length cap** (P1-2): the `orchestrator_decide` tool's task field has `maxLength=200` (already implemented in the tool-calling contract).

#### Fixed
- `role-config.ts`: removed hard-coded `tinyfish_search/tinyfish_fetch` from explore (violates ADR 0005 clause 11, Logical Isolation); removed `reference_architecture` from all role tools, keeping it only for design (`session.ts` injects that custom tool only for design).
- `index.ts`: removed the `DTEAM_ENABLE` environment-variable gate (the loading mechanism is itself the switch, so the gate was redundant).
- `orchestrator-loop/decision.ts`: fixed a relative path (`../../` → `../`) so the build actually passes.

### Added (0.6.0 form, code implemented)
- Orchestrator Loop: a synchronous foreground main loop with LLM-driven summoning decisions each round (`orchestrator-loop.ts` + `decision.ts`).
- In-process `AgentSession` workers + Logical Isolation: `session.ts` skips `discoverAndLoadExtensions` under logicalIsolation.
- Two-channel `session.subscribe`: passively collects turn_end as progress signals during worker execution, alongside the `worker_sendSignal` custom tool.
- Signal Store (TTL decay `2^(-age/halfLife)`, scoped to a single goal's lifetime, never written into the project directory): `signal-store.ts`.
- Adaptive Concurrency: lowers concurrency on 429, raises it after consecutive successes, and applies cooldowns (`concurrency.ts`).
- Multi-Provider Routing: a primary model per role plus a fallback chain (`model-routing.ts`).
- Completion Gate: enforces `check`-based closure so the Orchestrator cannot stop itself (`check-gate.ts` + loop done branch).
- Startup mode C, hybrid: explicit `/dteam <goal>` startup plus automatic launch by the main LLM.

### Docs
- Created ADR 0005 and renumbered to eliminate two conflicting ADR 0001s (now uniquely numbered 0001~0005).
- Rewrote the glossary, roadmap, `doc/README`, and five architecture documents (10/11/12/13/14).
- Created root `README-zh.md` (Chinese) and rewrote root `README.md` (English) to align with 0.6.0.
- Updated `AGENTS.md`: lifted the "do not implement adaptive concurrency" prohibition and added a note on the 0.6.0 concurrency position.
- Archived the `41-v0.5.0` implementation plan into `doc/90-归档/版本实施方案/`.

### Code implementation (Phase 0–5)
- Deleted old orchestration source: `orchestrator.ts` / `planner.ts` / `pool.ts` / `orchestrator/*` (strategies/history-context/signal-handlers/help-self-heal/peer-forwarder) / `scheduler/*` / `ui/helpers.ts`.
- Deleted old two-dimensional orchestration types: rewrote `tools.ts` as a pure re-export; moved `ArchitecturePattern` locally into `reference-data.ts`.
- Reduced the UI layer: `reporter.ts` became a no-op; removed mode/scheduling/strategies fields from `ui/store.ts`; rewrote `ui/panel.ts` as a minimal worker display.
- `index.ts`: `action=run` now goes through the synchronous foreground `runLoop` (removed background runId/activeRuns/sendMessage triggerTurn/old render branches/the dteam-report renderer); tool descriptions/enums aligned with synchronous foreground semantics.
- Deleted 14 tests that depended on the old structure and rewrote `tests/README.md`.
- `package.json` version 0.5.0 → 0.6.0; rewrote `src/README.md` for the 0.6.0 structure.

### Notes
- **Code implemented**: `src/` was rewritten from 0.5.0 background two-dimensional orchestration to the 0.6.0 synchronous foreground Orchestrator Loop, with all 140 unit tests passing (`vi.mock` verifies decision flow/concurrency/routing).
- **Version 0.6.0**: code behavior is already 0.6.0 (synchronous foreground Orchestrator Loop + enforced check closure).
- **Pending manual verification**: an end-to-end real-LLM run of `/dteam <goal>` still needs manual verification in a Pi environment with an API key.

## [0.5.0] - 2026-06-11

### Added
- Added lightweight dependency-graph scheduling: builds a `FileGraph` from `PlanStep.files`, supporting relative `import`, `export from`, `require`, directory `index.*`, and common JS/TS extensions.
- Added preflight scheduling: in `team` mode it identifies hard conflicts, shared files, dependency edges, and unknown boundaries before execution and produces an explainable `SchedulingPlan.batches`.
- Added `pi.appendEntry()` checkpoints: write `dteam-plan` and `dteam-scheduling` without polluting LLM context.
- Added plan / fileGraph / scheduling / step task-strategy-files to `dteam-report.details`, allowing the plan, batches, and conflict reasons to be reviewed after completion.
- Added a runtime compact widget task tree: shows mode, done/total, elapsed time, the latest output of running workers, and delayed reasons.
- Added content tabs to `/dteam`: `0 Overview`, `1 Batches`, `2 Workers`, `3 Signals`, `4 Reports`.

### Changed
- `team` no longer simply runs in parallel with a fixed `batchSize`; it now goes through preflight batches first: no conflicts still run in parallel, while clear conflicts are automatically split into batches.
- `solo` / `chain` now only carry fileGraph / scheduling information and do not change the execution order given by the planner.
- The completed state is no longer cleared immediately: the widget and `/dteam` retain the previous round's results until the next `dteam(action="run")` starts.
- Done workers are de-emphasized in the widget with strikethrough + dim; running / failed / delayed use clearer icons and color semantics.
- The `Workers` tab shows step files and at most 2 lines of output per worker, avoiding debug-panel-style stacking.
- Added `delayedSteps` to `SchedulingPlan` to explain each delayed step and its reason.

### Out of scope
- No fixed six-stage pipeline.
- No custom role system; the five hard-coded roles remain.
- No file locks, worktrees, or automatic merge/rebase.
- No persistence/resume or process-level isolation by default.
- No TypeScript compiler API or Babel AST; the file graph remains text scanning.

### Verification
- `npm run build` passed.
- `npm test` passed (19 test files, 302 tests).

## [0.4.2] - 2026-06-11

### Changed
- Recalibrated dteam's positioning in the docs: a lightweight multi-subagent collaboration engine in Pi; simple tasks are handled directly by the main LLM, and only complex tasks call dteam.
- The roadmap downgraded the fixed pipeline to "not for now" and made UI observability the starting point for 0.5.
- Added the borrowing boundaries for @juicesharp/rpiv-todo, SwarmFlow, MiMo Code, and pi-subagents.

### Notes
- This release mainly adjusts documentation and release metadata; it does not change the runtime API.

## [0.4.1] - 2026-06-08

### Added
- Added a background-task stability implementation plan, later archived to `doc/90-归档/版本实施方案/42-v0.4.1-后台任务稳定性实施方案.md`.
- Added `tests/index-background-run.test.ts`, covering the regression scenario in which a background `run` must not call `onUpdate` (the streaming update callback) after returning immediately.
- Added a root `CHANGELOG.md` for recording version-level user-visible changes.
- The `dteam-report` (result report) completion message enters the main conversation so users do not see only the startup `runId`.

### Changed
- `dteam(action="run")` now explicitly uses **background task mode**: startup returns only a `runId`; live progress is observed mainly through the `/dteam` panel, the widget, and the status bar, and completion is then notified to the main conversation via `dteam-report`.
- Separated the launch channel from the runtime display channel: after the tool call returns, background execution only updates UI / status bar / notifications and no longer borrows the already-finished tool-call channel.
- Retained option D for `availableTools`: the main LLM still explicitly passes the universe of tools available to workers; dteam does not scan tools loaded at runtime.
- Updated documentation navigation, the roadmap, API reference, and the system architecture description to the background-task model.

### Fixed
- Fixed an `Agent listener invoked outside active run` crash caused by continuing to use `onUpdate` after the tool call had ended.
- Removed background runs' dependence on `onUpdate`, avoiding out-of-bound partial updates.

### Verification
- `npm run build` passed.
- `npm test` passed (current baseline: all 16 test files pass).

### Impact
- After calling `dteam(action="run")` users receive a `runId` immediately and should not expect the tool call itself to stream continuously.
- Watch `/dteam` for the live process; see `dteam-report` for the final result.
