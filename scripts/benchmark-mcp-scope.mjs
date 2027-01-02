#!/usr/bin/env node
/**
 * Optional Cursor hook for benchmark arm C.
 * Records explorer subagent starts, then denies context-kit MCP calls whose
 * conversation_id matches the parent chat. Subagent MCP scoping is not a
 * documented Cursor frontmatter field; this hook is best-effort.
 * Arm C installs it via scripts/benchmark-arm.mjs.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.env.CONTEXT_KIT_PROJECT_ROOT || process.cwd();
const statePath = join(root, ".context-kit", "benchmark-mcp-scope.json");
const errorsPath = join(root, ".context-kit", "guard", "errors.log");

function logError(err) {
  try {
    mkdirSync(dirname(errorsPath), { recursive: true });
    const message = err && err.stack ? err.stack : String(err);
    appendFileSync(errorsPath, `${new Date().toISOString()} mcp-scope ${message}\n`);
  } catch {
    // Logging must never block the fail-open path.
  }
}

process.on("uncaughtException", (err) => {
  logError(err);
  allow();
  process.exit(0);
});
process.on("unhandledRejection", (err) => {
  logError(err);
  allow();
  process.exit(0);
});

function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on("data", (chunk) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.on("error", reject);
  });
}

function loadState() {
  try {
    return JSON.parse(readFileSync(statePath, "utf8"));
  } catch {
    return { parentIds: [], explorerIds: [] };
  }
}

function saveState(state) {
  mkdirSync(dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}

function allow() {
  process.stdout.write(JSON.stringify({ permission: "allow" }));
}

function deny(agentMessage) {
  process.stdout.write(
    JSON.stringify({
      permission: "deny",
      agent_message: agentMessage,
    }),
  );
}

const raw = await readStdin();
let payload = {};
try {
  payload = raw ? JSON.parse(raw) : {};
} catch {
  allow();
  process.exit(0);
}

const event = payload.hook_event_name;
const state = loadState();

if (event === "subagentStart") {
  const type = String(payload.subagent_type || "");
  if (type === "explorer" || type.endsWith("/explorer") || type.includes("explorer")) {
    if (
      payload.parent_conversation_id &&
      !state.parentIds.includes(payload.parent_conversation_id)
    ) {
      state.parentIds.push(payload.parent_conversation_id);
    }
    if (payload.subagent_id && !state.explorerIds.includes(payload.subagent_id)) {
      state.explorerIds.push(payload.subagent_id);
    }
    saveState(state);
  }
  allow();
  process.exit(0);
}

if (event === "beforeMCPExecution") {
  const server = payload.mcp_server_name;
  if (server && server !== "context-kit") {
    allow();
    process.exit(0);
  }
  const conversationId = payload.conversation_id;
  if (conversationId && state.explorerIds.includes(conversationId)) {
    allow();
    process.exit(0);
  }
  if (conversationId && state.parentIds.includes(conversationId)) {
    deny(
      "Arm C: context-kit MCP is reserved for the explorer subagent. Launch explorer and use only its compact summary.",
    );
    process.exit(0);
  }
  // Unknown conversation: fail open so an explorer call is not blocked if Cursor
  // reports a child id that subagentStart did not record.
  allow();
  process.exit(0);
}

allow();
