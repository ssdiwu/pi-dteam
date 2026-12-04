/** dteam — 五个模型工具与用户管理命令 `/dteam`。 */
import { getAgentDir, type ExtensionAPI, type ExtensionCommandContext, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { matchesKey, Text } from "@earendil-works/pi-tui";
import { AdaptiveConcurrency, DEFAULT_CONCURRENCY_CONFIG } from "./src/dispatch/concurrency.js";
import { DTEAM_CONFIG } from "./src/config.js";
import { WorkerManager, projectDteamWaitResult } from "./src/runtime/worker-manager.js";
import { sanitizeUnknown } from "./src/runtime/sanitize.js";
import { formatDteamConfigWarning, loadDteamConfig, saveDteamConfig, type DteamConfigStatus } from "./src/session/model-config.js";
import type { Tier } from "./src/types/dispatch.js";
import type { ControlAction, DteamControlParams, DteamDispatchParams, DteamRecoverParams, DteamRespondParams, DteamWaitParams, ParentEvent, RecoveryAction, WorkerRequest } from "./src/runtime/types.js";
import { clampSelection, detailLineCount, nextDteamView, nextScrollOffset, nextWorkerSelection, renderDteamTabs, renderWorkerDetail, renderWorkerFallback, renderWorkerList, workersForView, type DteamView } from "./src/tui/dteam-dialog.js";
import { catalogModels, createTierDrafts, cycleCandidateThinking, moveCandidate, renderCatalog, renderModelConfig, renderTierEditor, serializeTierDrafts, type CatalogModel, type TierDrafts } from "./src/tui/model-config-dialog.js";
import { setupI18n, t } from "./src/tui/i18n.js";
import { confirmWorkerCancellation } from "./src/tui/cancel.js";
import { humanizeToolResult } from "./src/tui/tool-result.js";

function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: `dteam: ${message}` }], isError: true, details: {} };
}

function managerFor(
  pi: ExtensionAPI,
  current: { manager?: WorkerManager; render?: () => void; idleParentEventTimer?: ReturnType<typeof setTimeout> },
  ctx: ExtensionContext,
  config: DteamConfigStatus,
): WorkerManager {
  if (!config.valid) throw new Error(formatDteamConfigWarning(config));
  if (current.manager) return current.manager;
  let lastActive: number | undefined;
  const syncStatus = () => {
    const active = current.manager?.active().length ?? 0;
    if (active === lastActive) return;
    lastActive = active;
    ctx.ui?.setStatus?.("dteam", active > 0 ? t("status.active", { count: active }) : undefined);
  };
  let manager!: WorkerManager;
  const scheduleIdleParentFlush = () => {
    if (!ctx.isIdle() || current.idleParentEventTimer) return;
    current.idleParentEventTimer = setTimeout(() => {
      current.idleParentEventTimer = undefined;
      if (ctx.isIdle()) manager.flushParentEvents();
    }, 500);
  };
  manager = new WorkerManager({
    cwd: ctx.cwd || process.cwd(),
    modelRegistry: ctx.modelRegistry,
    model: ctx.model,
    parentActiveTools: typeof pi.getActiveTools === "function" ? pi.getActiveTools() : (ctx as any).getActiveTools?.() ?? [],
    getParentActiveTools: () => typeof pi.getActiveTools === "function" ? pi.getActiveTools() : (ctx as any).getActiveTools?.() ?? [],
    tierModelRoutes: config.routes,
    concurrency: new AdaptiveConcurrency(DEFAULT_CONCURRENCY_CONFIG),
    usageLedger: { agentDir: getAgentDir(), parentSessionId: ctx.sessionManager.getSessionId() },
    appendParentUsage: pi.appendUsage?.bind(pi),
    onParentEvent: (event) => sendParentEvent(pi, event, ctx.hasUI),
    onParentEventAvailable: scheduleIdleParentFlush,
    onChange: () => {
      syncStatus();
      current.render?.();
    },
  });
  current.manager = manager;
  syncStatus();
  return manager;
}

export function sendParentEvent(pi: ExtensionAPI, event: ParentEvent, hasUI = true): void {
  const payload = sanitizeUnknown(event.payload);
  const body = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : { payload };
  const title = String(sanitizeUnknown(event.title));
  const text = JSON.stringify({ ...body, dteam: event.type, workerId: event.workerId, title });
  const details = { ...event, title, payload };
  pi.sendMessage?.({ customType: "dteam-worker", content: text, display: false, details }, { triggerTurn: hasUI, deliverAs: hasUI ? "followUp" : "nextTurn" });
}

function validateResponse(raw: any): { ok: true; value: DteamRespondParams["response"] } | { ok: false; error: string } {
  if (raw?.type === "provide_context" && typeof raw.context === "string") return { ok: true, value: { type: raw.type, context: raw.context } };
  if (raw?.type === "grant_tools" && Array.isArray(raw.tools) && raw.tools.every((tool: unknown) => typeof tool === "string")) return { ok: true, value: { type: raw.type, tools: raw.tools } };
  if (raw?.type === "grant_tool_budget" && typeof raw.additionalCalls === "number" && Number.isFinite(raw.additionalCalls)) return { ok: true, value: { type: raw.type, additionalCalls: raw.additionalCalls } };
  if (raw?.type === "decision" && typeof raw.decision === "string") return { ok: true, value: { type: raw.type, decision: raw.decision } };
  if (raw?.type === "deny" && typeof raw.reason === "string") return { ok: true, value: { type: raw.type, reason: raw.reason } };
  if (raw?.type === "cancel" && typeof raw.reason === "string") return { ok: true, value: { type: raw.type, reason: raw.reason } };
  return { ok: false, error: "respond response 字段不符合 type 对应 schema" };
}

function isRespondParams(value: unknown): value is DteamRespondParams {
  return !!value && typeof value === "object" && typeof (value as any).workerId === "string" && typeof (value as any).requestId === "string" && !!(value as any).response;
}

function validateRecovery(raw: unknown): { ok: true; value: RecoveryAction } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || typeof (raw as any).workerId !== "string" || typeof (raw as any).requestId !== "string") return { ok: false, error: "需要 workerId、requestId 和 action" };
  const value = raw as any;
  if (value.action === "retry") return { ok: true, value: { action: "retry" } };
  if (value.action === "escalate" && ["T1", "T2", "T3"].includes(value.tier)) return { ok: true, value: { action: "escalate", tier: value.tier } };
  if (value.action === "extend" && typeof value.additionalMs === "number" && Number.isFinite(value.additionalMs) && value.additionalMs > 0) return { ok: true, value: { action: "extend", additionalMs: value.additionalMs } };
  if (value.action === "stop" && (value.reason === undefined || typeof value.reason === "string")) return { ok: true, value: { action: "stop", ...(typeof value.reason === "string" ? { reason: value.reason } : {}) } };
  return { ok: false, error: "recover action 字段不符合对应 schema" };
}

function validateControl(raw: unknown): { ok: true; value: ControlAction } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "需要 workerId 和 action" };
  const value = raw as Record<string, unknown>;
  if (typeof value.workerId !== "string" || !value.workerId.trim() || typeof value.action !== "string") return { ok: false, error: "需要 workerId 和 action" };
  const allowed = new Set(["workerId", "action", "instruction", "reason"]);
  if (Object.keys(value).some((key) => !allowed.has(key))) return { ok: false, error: "control 不允许额外字段" };
  if (value.action === "steer" && typeof value.instruction === "string" && value.instruction.trim() && value.reason === undefined) return { ok: true, value: { action: "steer", instruction: value.instruction } };
  if ((value.action === "graceful_stop" || value.action === "cancel") && value.instruction === undefined && (value.reason === undefined || (typeof value.reason === "string" && value.reason.trim()))) return { ok: true, value: { action: value.action, ...(typeof value.reason === "string" ? { reason: value.reason } : {}) } };
  return { ok: false, error: "control action 字段不符合对应 schema" };
}

export default function registerDteam(pi: ExtensionAPI) {
  const runtime: { manager?: WorkerManager; config?: DteamConfigStatus; render?: () => void; idleParentEventTimer?: ReturnType<typeof setTimeout> } = {};
  setupI18n(pi, () => runtime.render?.());

  pi.on("session_start", (_event, ctx) => {
    if (runtime.idleParentEventTimer) clearTimeout(runtime.idleParentEventTimer);
    runtime.idleParentEventTimer = undefined;
    runtime.manager?.shutdown();
    runtime.manager = undefined;
    runtime.config = loadDteamConfig();
    if (!runtime.config.valid) {
      ctx.ui?.notify?.(formatDteamConfigWarning(runtime.config), "warning");
      return;
    }
    managerFor(pi, runtime, ctx, runtime.config);
  });
  pi.on("session_shutdown", (_event, ctx) => {
    if (runtime.idleParentEventTimer) clearTimeout(runtime.idleParentEventTimer);
    runtime.idleParentEventTimer = undefined;
    runtime.manager?.shutdown();
    runtime.manager = undefined;
    runtime.config = undefined;
    ctx.ui?.setStatus?.("dteam", undefined);
  });
  // Pi >= 0.79 provides agent_settled. The agent_end idle check keeps 0.78 compatible
  // without enqueueing follow-up while the main agent can still call dteam_wait.
  pi.on("agent_end", (_event, ctx) => {
    setTimeout(() => {
      try {
        if (ctx.isIdle()) runtime.manager?.flushParentEvents();
      } catch {
        // session replacement / shutdown can invalidate ctx before this compatibility tick
      }
    }, 0);
  });
  (pi.on as any)("agent_settled", () => {
    runtime.manager?.flushParentEvents();
  });
  pi.on("session_compact", () => {
    runtime.manager?.markCompactionResync();
  });
  // 仅在 compaction 后的下一次模型调用中重注入 Manager 内存里的未收口证据；
  // context 修改不写回 session，因此不形成 worker transcript 或跨 reload 状态。
  pi.on("context", (event: any) => {
    const summary = runtime.manager?.consumeCompactionResync();
    if (!summary) return;
    return {
      messages: [...event.messages, {
        role: "custom",
        customType: "dteam-compaction-resync",
        content: summary,
        display: false,
      }],
    };
  });

  const toolDescription = "dteam 模型分级后台 worker 工具。主 LLM 负责理解、路由、证据筛选、冲突裁决和收口；非极小代码任务先用多轮、多证据面的 T3 只读探测，外部信息由主代理选源后交 T3 有界提取；T2 处理已定位的常规实现，T1 只处理复杂判断、高风险收敛和验收。worker 必须接收自包含、相互独立的任务，并通过内部 dteam_report 如实提交 outcome、实际 activities、facts 与 verification，由主代理核验证据并决定后续动作。worker 的 task 限制和 writeScope 只约束该 worker，不代表父任务的交付范围或完成；主代理收口前必须核对局部范围、facts、verification、remaining 与 uncertainties。跨档仅传有界 handoff，不传完整会话或 worker P2P 消息。可写 worker 必须声明 writeScope；中断时主 LLM 必须派 fresh T3 检查 scope 的 diff、编译或定向测试。";
  const workerSchema = {
    type: "object",
    properties: {
      title: { type: "string" }, task: { type: "string" }, tier: { type: "string", enum: ["T1", "T2", "T3"] },
      addTools: { type: "array", items: { type: "string" } },
      writeScope: { type: "array", items: { type: "string" } },
      handoff: { type: "object", additionalProperties: false, properties: {
        facts: { type: "array", items: { type: "object", additionalProperties: false, properties: { claim: { type: "string" }, evidence: { type: "string" }, workerId: { type: "string" } }, required: ["claim", "evidence", "workerId"] } },
        constraints: { type: "array", items: { type: "string" } }, uncertainties: { type: "array", items: { type: "string" } },
      }, required: ["facts"] },
    },
    required: ["title", "task", "tier"],
  };
  const renderResult = (kind: "dispatch" | "respond" | "recover" | "wait" | "control") => (result: any, { expanded }: { expanded: boolean }) => new Text(humanizeToolResult(kind, result, expanded), 0, 0);
  const toolManager = (ctx: ExtensionContext) => {
    const config = runtime.config ?? loadDteamConfig();
    runtime.config = config;
    return managerFor(pi, runtime, ctx, config);
  };

  pi.registerTool({
    name: "dteam_dispatch", label: "dteam dispatch", description: toolDescription,
    parameters: { type: "object", properties: { workers: { type: "array", minItems: 1, maxItems: 32, items: workerSchema } }, required: ["workers"] } as any,
    async execute(_toolCallId, rawParams, _signal, _onUpdate, ctx) {
      if (!rawParams || typeof rawParams !== "object" || !Array.isArray((rawParams as any).workers)) return errorResult("workers 必须是 1–32 项数组");
      try {
        const accepted = toolManager(ctx).dispatch((rawParams as DteamDispatchParams).workers as WorkerRequest[]);
        return { content: [{ type: "text" as const, text: JSON.stringify({ accepted }, null, 2) }], details: { accepted } };
      } catch (error) { return errorResult(error instanceof Error ? error.message : String(error)); }
    },
    renderResult: renderResult("dispatch"),
  });

  pi.registerTool({
    name: "dteam_respond", label: "dteam respond", description: "回应 worker 的普通阻塞 request：提供上下文、授予本次预授权工具、追加一次工具额度、作出业务决策、拒绝或取消。当决定自己接管该 worker 的任务时，用 cancel 直接停掉它，不要 deny 后任其在后台空跑；timeout recovery 请使用 dteam_recover。",
    parameters: { type: "object", properties: {
      workerId: { type: "string" }, requestId: { type: "string" },
      response: { type: "object", properties: { type: { type: "string", enum: ["provide_context", "grant_tools", "grant_tool_budget", "decision", "deny", "cancel"] }, context: { type: "string" }, tools: { type: "array", items: { type: "string" } }, additionalCalls: { type: "number" }, decision: { type: "string" }, reason: { type: "string" } }, required: ["type"] },
    }, required: ["workerId", "requestId", "response"] } as any,
    async execute(_toolCallId, rawParams, _signal, _onUpdate, ctx) {
      if (!isRespondParams(rawParams)) return errorResult("需要 workerId、requestId 和 response");
      const response = validateResponse(rawParams.response);
      if (!response.ok) return errorResult(response.error);
      try {
        const result = toolManager(ctx).respond(rawParams.workerId, rawParams.requestId, response.value);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }], details: { result, response: response.value } };
      } catch (error) { return errorResult(error instanceof Error ? error.message : String(error)); }
    },
    renderResult: renderResult("respond"),
  });

  pi.registerTool({
    name: "dteam_control",
    label: "dteam control",
    description: "主动控制 running worker：steer 纠偏、graceful_stop 要求优雅提交 partial 报告，或 cancel 强制取消。无需 requestId；不授予工具、不扩大 writeScope；waiting request 请用 dteam_respond，timeout recovery 请用 dteam_recover。",
    parameters: { type: "object", additionalProperties: false, properties: {
      workerId: { type: "string" },
      action: { type: "string", enum: ["steer", "graceful_stop", "cancel"] },
      instruction: { type: "string" },
      reason: { type: "string" },
    }, required: ["workerId", "action"] } as any,
    async execute(_toolCallId, rawParams, _signal, _onUpdate, ctx) {
      const action = validateControl(rawParams);
      if (!action.ok) return errorResult(action.error);
      try {
        const result = await toolManager(ctx).control((rawParams as DteamControlParams).workerId, action.value);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }], details: { result, action: action.value } };
      } catch (error) { return errorResult(error instanceof Error ? error.message : String(error)); }
    },
    renderResult: renderResult("control"),
  });

  pi.registerTool({
    name: "dteam_recover", label: "dteam recover", description: "只回应 worker 的 timeout recovery：选择 fresh retry、相邻 escalate、有限 extend 或 stop。Worker Manager 强制 fresh session、相邻升级和恢复预算上限。",
    parameters: { type: "object", properties: {
      workerId: { type: "string" }, requestId: { type: "string" },
      action: { type: "string", enum: ["retry", "escalate", "extend", "stop"] }, tier: { type: "string", enum: ["T1", "T2", "T3"] }, additionalMs: { type: "number" }, reason: { type: "string" },
    }, required: ["workerId", "requestId", "action"] } as any,
    async execute(_toolCallId, rawParams, _signal, _onUpdate, ctx) {
      const action = validateRecovery(rawParams);
      if (!action.ok) return errorResult(action.error);
      try {
        const result = toolManager(ctx).recover((rawParams as any).workerId, (rawParams as any).requestId, action.value);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }], details: { result, action: action.value } };
      } catch (error) { return errorResult(error instanceof Error ? error.message : String(error)); }
    },
    renderResult: renderResult("recover"),
  });

  pi.registerTool({
    name: "dteam_wait", label: "dteam wait", description: "仅在后续工作依赖指定 worker 时等待其下一可消费事件（finding、request 或终态）。调用时会一次消费全部已排队的匹配事件；否则任一目标产生事件时立即返回。timeout 只结束本次等待，不取消 worker；pendingWorkerIds 只表示本轮未返回，不代表仍在运行或必须继续等待。匹配事件不重复 follow-up。",
    parameters: { type: "object", properties: { workerIds: { type: "array", minItems: 1, maxItems: 32, items: { type: "string" } }, timeoutMs: { type: "integer", minimum: 1, maximum: DTEAM_CONFIG.dispatch.maxWaitMs } }, required: ["workerIds", "timeoutMs"] } as any,
    async execute(_toolCallId, rawParams, _signal, onUpdate, ctx) {
      if (!rawParams || typeof rawParams !== "object" || !Array.isArray((rawParams as any).workerIds) || typeof (rawParams as any).timeoutMs !== "number") return errorResult("需要 workerIds 和 timeoutMs");
      try {
        const manager = toolManager(ctx);
        const params = rawParams as DteamWaitParams;
        const startedAt = Date.now();
        const waiting = manager.wait(params.workerIds, params.timeoutMs);
        const targetWorkers = params.workerIds.map((workerId) => {
          const worker = manager.get(workerId)!;
          return { id: worker.id, title: worker.title };
        });
        const publishProgress = () => onUpdate?.({
          content: [{ type: "text" as const, text: "正在等待 dteam worker" }],
          details: { waiting: { targetWorkers, waitedMs: Date.now() - startedAt, timeoutMs: params.timeoutMs } },
        });
        publishProgress();
        const progressTimer = setInterval(publishProgress, 1_000);
        try {
          const view = projectDteamWaitResult(await waiting);
          return { content: [{ type: "text" as const, text: humanizeToolResult("wait", { details: { result: view } }, true) }], details: { result: view } };
        } finally { clearInterval(progressTimer); }
      } catch (error) { return errorResult(error instanceof Error ? error.message : String(error)); }
    },
    renderResult: renderResult("wait"),
  });

  pi.registerCommand("dteam", {
    description: "管理 dteam worker 与模型档位",
    handler: async (_args: string, ctx: ExtensionCommandContext) => {
      const config = runtime.config ?? loadDteamConfig();
      runtime.config = config;
      if (!config.valid) { ctx.ui.notify(formatDteamConfigWarning(config), "warning"); return; }
      const manager = managerFor(pi, runtime, ctx, config);
      if (!ctx.ui?.custom) { ctx.ui.notify(renderWorkerFallback(manager.list()).join("\n"), "info"); return; }
      let models: CatalogModel[];
      try {
        models = await catalogModels(ctx.modelRegistry);
      } catch {
        ctx.ui.notify(t("models.unavailable"), "warning");
        models = [];
      }
      try {
        await ctx.ui.custom((tui, theme, _kb, done) => {
          runtime.render = () => tui.requestRender();
          const tiers: Tier[] = ["T1", "T2", "T3"];
          let selected = 0;
          let detail = false;
          let detailOffset = 0;
          let selectedWorkerId: string | undefined;
          let view: DteamView = "active";
          let drafts = createTierDrafts(config.routes);
          let selectedTier = 0;
          let selectedCandidate = 0;
          let selectedCatalog = 0;
          let modelMode: "list" | "tier" | "catalog" = "list";
          let modelFilter = "";
          let dirty = false;
          const currentTier = () => tiers[selectedTier]!;
          const visibleWorkers = () => workersForView(manager.list(), view === "models" ? "active" : view);
          const selectedWorker = () => visibleWorkers()[clampSelection(selected, visibleWorkers().length)];
          const detailWorker = () => selectedWorkerId ? manager.get(selectedWorkerId) : undefined;
          const topLevelTabs = () => {
            const workers = manager.list();
            return renderDteamTabs(view, workersForView(workers, "active").length, workersForView(workers, "history").length, t);
          };
          const updateDraft = (next: TierDrafts) => { drafts = next; dirty = true; };
          const save = () => {
            try {
              const saved = saveDteamConfig(serializeTierDrafts(drafts), config.path);
              runtime.config = saved;
              manager.updateTierModelRoutes(saved.routes);
              drafts = createTierDrafts(saved.routes);
              dirty = false;
              ctx.ui.notify(t("models.saved"), "info");
            } catch (error) {
              ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
            }
          };
          return {
            render: (width: number) => {
              if (view === "models") {
                const tabs = topLevelTabs();
                if (modelMode === "catalog") return renderCatalog(models, selectedCatalog, modelFilter, width, t, tabs);
                if (modelMode === "tier") return renderTierEditor(currentTier(), drafts[currentTier()], selectedCandidate, width, t, tabs);
                return renderModelConfig(drafts, currentTier(), dirty, width, t, tabs);
              }
              const worker = detail ? detailWorker() : selectedWorker();
              if (detail && worker) return renderWorkerDetail(worker, theme, width, t, detailOffset, topLevelTabs());
              return renderWorkerList(manager.list(), theme, selected, width, t, view);
            },
            invalidate: () => {},
            handleInput: (data: string) => {
              const worker = detail ? detailWorker() : selectedWorker();
              if (matchesKey(data, "escape") || data === "q") {
                if (view === "models" && modelMode === "catalog") modelMode = "tier";
                else if (view === "models" && modelMode === "tier") modelMode = "list";
                else if (detail) { detail = false; detailOffset = 0; selectedWorkerId = undefined; }
                else { done(undefined); return; }
              } else if (!detail && modelMode === "list" && data === "m") {
                view = "models"; selected = 0;
              } else if (!detail && modelMode === "list" && (matchesKey(data, "left") || data === "h")) {
                view = nextDteamView(view, -1); selected = 0;
              } else if (!detail && modelMode === "list" && (matchesKey(data, "right") || data === "l")) {
                view = nextDteamView(view, 1); selected = 0;
              } else if (view === "models") {
                if (modelMode === "list") {
                  const next = nextWorkerSelection(data, selectedTier, tiers.length);
                  if (next !== null) selectedTier = next;
                  else if (data === "\r") { modelMode = "tier"; selectedCandidate = 0; }
                  else if (data === "w") save();
                } else if (modelMode === "tier") {
                  const candidates = drafts[currentTier()];
                  const next = nextWorkerSelection(data, selectedCandidate, candidates.length);
                  if (next !== null) selectedCandidate = next;
                  else if (data === "a") { modelMode = "catalog"; selectedCatalog = 0; }
                  else if (data === "d" && candidates.length > 1) {
                    updateDraft({ ...drafts, [currentTier()]: candidates.filter((_, index) => index !== selectedCandidate) });
                    selectedCandidate = clampSelection(selectedCandidate, candidates.length - 1);
                  } else if (data === "[") {
                    updateDraft({ ...drafts, [currentTier()]: moveCandidate(candidates, selectedCandidate, -1) });
                    selectedCandidate = Math.max(0, selectedCandidate - 1);
                  } else if (data === "]") {
                    updateDraft({ ...drafts, [currentTier()]: moveCandidate(candidates, selectedCandidate, 1) });
                    selectedCandidate = Math.min(candidates.length - 1, selectedCandidate + 1);
                  } else if (data === "t" && candidates[selectedCandidate]) {
                    updateDraft({ ...drafts, [currentTier()]: candidates.map((candidate, index) => index === selectedCandidate ? cycleCandidateThinking(candidate) : candidate) });
                  }
                } else {
                  const filtered = modelFilter ? models.filter((model) => model.label.toLowerCase().includes(modelFilter.toLowerCase())) : models;
                  const next = nextWorkerSelection(data, selectedCatalog, filtered.length);
                  if (next !== null) selectedCatalog = next;
                  else if (data === "f") {
                    void ctx.ui.input(t("models.filterTitle"), modelFilter).then((value) => { if (value !== undefined) { modelFilter = value; selectedCatalog = 0; tui.requestRender(); } });
                  } else if (data === "\r" && filtered[selectedCatalog]) {
                    const model = filtered[selectedCatalog]!;
                    const candidates = drafts[currentTier()];
                    if (candidates.some((candidate) => candidate.model === model.ref)) ctx.ui.notify(t("models.duplicate"), "warning");
                    else { updateDraft({ ...drafts, [currentTier()]: [...candidates, { model: model.ref }] }); selectedCandidate = candidates.length; modelMode = "tier"; }
                  }
                }
              } else if (!detail) {
                const workers = visibleWorkers();
                const next = nextWorkerSelection(data, selected, workers.length);
                if (next !== null) selected = next;
                else if (data === "\r" && worker) { detail = true; detailOffset = 0; selectedWorkerId = worker.id; }
              } else if (worker) {
                const next = nextScrollOffset(data, detailOffset, detailLineCount(worker, t));
                if (next !== null) detailOffset = next;
                else if (data === "s" && ["queued", "running", "waiting"].includes(worker.state)) {
                  void ctx.ui.input(t("steering.title"), t("steering.placeholder")).then((instruction) => { if (instruction) return manager.steer(worker.id, instruction); }).catch((error) => ctx.ui.notify(error instanceof Error ? error.message : String(error), "warning"));
                } else if (data === "c" && ["queued", "running", "waiting"].includes(worker.state)) {
                  void confirmWorkerCancellation(ctx.ui, manager, worker.id, worker.title, t).catch((error) => ctx.ui.notify(error instanceof Error ? error.message : String(error), "warning"));
                }
              }
              tui.requestRender();
            },
          };
        }, { overlay: true, overlayOptions: { anchor: "center", width: "100%", maxHeight: "85%", margin: 1 } });
      } finally {
        runtime.render = undefined;
      }
    },
  });
}
