import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createAgentSession, DefaultResourceLoader, ModelRuntime, SessionManager, SettingsManager } from "@earendil-works/pi-coding-agent";
import { createAssistantMessageEventStream, getCurrentTools } from "@earendil-works/pi-ai";
import { workerReport } from "./worker-report.fixture.ts";

const cwd = process.cwd();
const agentDir = process.env.PI_CODING_AGENT_DIR;
assert.ok(agentDir);
const modelName = "usage-smoke/offline";
writeFileSync(join(agentDir, "pi-dteam.json"), JSON.stringify({ tiers: { T1: [modelName], T2: [modelName], T3: ["usage-smoke/empty", modelName] } }));
const { default: registerDteam } = await import("../index.ts");
const counters = { input: 3, output: 2, cacheRead: 0, cacheWrite: 0 };
let callCount = 0;
const parentManager = SessionManager.create(cwd, agentDir);
const settingsManager = SettingsManager.inMemory();
const modelRuntime = await ModelRuntime.create({ agentDir });
modelRuntime.registerProvider("usage-smoke", {
  api: "usage-smoke", baseUrl: "http://127.0.0.1:1", apiKey: "offline",
  models: ["empty", "offline"].map(id => ({ id, name: "Offline", input: ["text"], reasoning: false, contextWindow: 16000, maxTokens: 2000, cost: counters })),
  streamSimple(model, context) {
    const stream = createAssistantMessageEventStream();
    const names = getCurrentTools(context.messages).map(tool => tool.name);
    const results = context.messages.filter(message => message.role === "toolResult");
    const tool = (name, args) => ({ type: "toolCall", id: `offline-${++callCount}`, name, arguments: args });
    let item;
    if (names.includes("dteam_report")) {
      item = model.id === "empty" ? { type: "text", text: "" }
        : results.length === 0 ? tool("dteam_report", workerReport()) : { type: "text", text: "worker done" };
    } else {
      const accepted = results.find(message => message.toolName === "dteam_dispatch");
      if (!accepted) {
        const workers = ["one", "two"].map(title => ({ title, task: "offline inspection", tier: "T3" }));
        item = tool("dteam_dispatch", { workers });
      } else {
        const { accepted: workers } = JSON.parse(accepted.content[0].text);
        const completed = results.filter(r => r.toolName === "dteam_wait")
          .flatMap(r => r.details.result.events.filter(e => e.type === "completed").map(e => e.workerId));
        const pending = workers.map(w => w.workerId).filter(id => !completed.includes(id));
        assert.ok(results.length < 8, JSON.stringify(results));
        item = pending.length ? tool("dteam_wait", { workerIds: pending, timeoutMs: 5000 })
          : { type: "text", text: "parent done" };
      }
    }
    const billed = names.includes("dteam_report") && results.length === 0;
    const cost = billed ? 0.125 : 0;
    const message = {
      role: "assistant", api: model.api, provider: model.provider, model: model.id, timestamp: Date.now(),
      content: [item], stopReason: item.type === "toolCall" ? "toolUse" : "stop",
      usage: { input: billed ? 3 : 0, output: billed ? 2 : 0, cacheRead: 0, cacheWrite: 0,
        totalTokens: billed ? 5 : 0, cost: { input: cost, output: 0, cacheRead: 0, cacheWrite: 0, total: cost } },
    };
    stream.push({ type: "start", partial: { ...message, content: [] } });
    stream.push({ type: "done", reason: message.stopReason, message });
    stream.end();
    return stream;
  }
});
const resourceLoader = new DefaultResourceLoader({
  cwd, agentDir, settingsManager, noExtensions: true, noSkills: true, noContextFiles: true,
  extensionFactories: [registerDteam],
});
await resourceLoader.reload();
const model = modelRuntime.getModel("usage-smoke", "offline");
assert.ok(model);
const { session } = await createAgentSession({ cwd, agentDir, sessionManager: parentManager, modelRuntime, model, settingsManager, resourceLoader });
try {
  await session.prompt("Dispatch and wait.");
  const entries = parentManager.getEntries();
  const results = entries.filter(entry => entry.type === "message" && entry.message.role === "toolResult");
  const events = results.filter(r => r.message.toolName === "dteam_wait").flatMap(r => r.message.details.result.events);
  assert.equal(new Set(events.filter(e => e.type === "completed").map(e => e.workerId)).size, 2, JSON.stringify(events));
  const waitCount = results.filter(r => r.message.toolName === "dteam_wait").length;
  assert.equal(session.messages.filter(message => message.role === "assistant").length, waitCount + 2);
  assert.equal(session.getSessionStats().cost, 0.5);
  const ledger = join(agentDir, "dteam-usage.jsonl");
  // Ledger appends finish asynchronously, including the two unbilled final turns.
  let rows = [];
  for (let i = 0; i < 200; i++) {
    if (existsSync(ledger)) rows = readFileSync(ledger, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
    if (rows.length >= 6) break;
    await Bun.sleep(10);
  }
  assert.equal(rows.length, 6);
  assert.equal(new Set(rows.map(row => row.candidateId)).size, 4);
} finally { session.dispose(); }
const reopened = SessionManager.open(parentManager.getSessionFile());
const usage = reopened.getEntries().filter(entry => entry.type === "usage");
assert.equal(usage.length, 4);
assert.ok(usage.every(e => e.kind === "subagent" && e.provider === "usage-smoke" && e.usage.totalTokens === 5));
for (const worker of new Set(usage.map(e => e.note))) {
  assert.deepEqual(usage.filter(e => e.note === worker).map(e => e.model).sort(), ["empty", "offline"]);
}
const { session: resumed } = await createAgentSession({ cwd, agentDir, sessionManager: reopened, modelRuntime, settingsManager, resourceLoader });
try {
  const stats = resumed.getSessionStats();
  assert.equal(stats.tokens.total, 20);
  assert.equal(stats.cost, 0.5);
} finally { resumed.dispose(); }
