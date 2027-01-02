#!/usr/bin/env node
/**
 * Cursor read-guard for benchmark arm C+H.
 * Fail open on any error. State: .context-kit/guard/<conversation_id>.json
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import {
  countLines,
  decideBeforeReadFile,
  decideGrep,
  decideRead,
  emptyIndex,
  emptyState,
  isBundleTool,
  isGrepTool,
  isReadTool,
  isSlice,
  isWriteTool,
  markBundleCalled,
  mergeConfig,
  rememberDenial,
  toolPath,
} from "./benchmark-read-guard-lib.mjs";

const root = process.env.CONTEXT_KIT_PROJECT_ROOT || process.cwd();
const guardDir = join(root, ".context-kit", "guard");
const indexPath = join(guardDir, "index.json");
const configPath = join(root, ".context-kit", "read-guard.json");
const errorsPath = join(guardDir, "errors.log");

function logError(err) {
  try {
    mkdirSync(guardDir, { recursive: true });
    const message = err && err.stack ? err.stack : String(err);
    appendFileSync(errorsPath, `${new Date().toISOString()} ${message}\n`);
  } catch {
    // Logging must never block the fail-open path.
  }
}

function readStdin() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on("data", (chunk) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    process.stdin.on("error", reject);
  });
}

function allow(extra) {
  process.stdout.write(JSON.stringify({ permission: "allow", ...extra }));
}

function deny(message, event) {
  const body = { permission: "deny", user_message: message, agent_message: message };
  if (event === "beforeReadFile") {
    process.stdout.write(
      JSON.stringify({ permission: "deny", user_message: message, agent_message: message }),
    );
    return;
  }
  process.stdout.write(JSON.stringify(body));
}

function loadJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

function saveJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function safeId(id) {
  return String(id || "unknown")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 180);
}

function statePath(conversationId) {
  return join(guardDir, `${safeId(conversationId)}.json`);
}

function loadState(conversationId) {
  const loaded = loadJson(statePath(conversationId), null);
  if (loaded && typeof loaded === "object" && !Array.isArray(loaded)) return loaded;
  return emptyState(conversationId);
}

function relPath(filePath) {
  if (!filePath) return "";
  const abs = isAbsolute(filePath) ? filePath : join(root, filePath);
  const rel = relative(root, abs);
  return rel && !rel.startsWith("..") ? rel : filePath;
}

function lineCountFor(filePath, content) {
  if (typeof content === "string") return countLines(content);
  try {
    const abs = isAbsolute(filePath) ? filePath : join(root, filePath);
    return countLines(readFileSync(abs, "utf8"));
  } catch {
    return 0;
  }
}

function roleFor(conversationId, index) {
  if (conversationId && index.explorers.includes(conversationId)) return "explorer";
  if (conversationId && index.writers.includes(conversationId)) return "writer";
  return "parent";
}

function pushUnique(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

async function main() {
  const raw = await readStdin();
  let payload = {};
  try {
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    allow();
    return;
  }

  const config = mergeConfig(loadJson(configPath, {}));
  if (!config.enabled) {
    allow();
    return;
  }

  const event = payload.hook_event_name;
  const index = { ...emptyIndex(), ...loadJson(indexPath, emptyIndex()) };
  index.explorers = Array.isArray(index.explorers) ? index.explorers : [];
  index.writers = Array.isArray(index.writers) ? index.writers : [];
  index.parents = Array.isArray(index.parents) ? index.parents : [];

  if (event === "subagentStart") {
    const type = String(payload.subagent_type || "");
    if (payload.parent_conversation_id) pushUnique(index.parents, payload.parent_conversation_id);
    if (type === "explorer" || type.endsWith("/explorer") || type.includes("explorer")) {
      pushUnique(index.explorers, payload.subagent_id);
    } else if (type === "writer" || type.includes("writer")) {
      pushUnique(index.writers, payload.subagent_id);
    }
    saveJson(indexPath, index);
    allow();
    return;
  }

  const conversationId = payload.conversation_id || payload.parent_conversation_id || "unknown";
  const state = loadState(conversationId);
  state.role = roleFor(conversationId, index);

  if (event === "postToolUse" && isBundleTool(payload.tool_name)) {
    saveJson(statePath(conversationId), markBundleCalled(state));
    allow();
    return;
  }

  if (event === "preToolUse") {
    const tool = payload.tool_name;
    if (isWriteTool(tool) || (!isReadTool(tool) && !isGrepTool(tool) && !isBundleTool(tool))) {
      allow();
      return;
    }
    if (isBundleTool(tool)) {
      allow();
      return;
    }
    if (isGrepTool(tool)) {
      const result = decideGrep(state, config, { event });
      saveJson(statePath(conversationId), result.state);
      if (result.permission === "deny") deny(result.message, event);
      else allow();
      return;
    }
    const input = payload.tool_input || {};
    const path = relPath(toolPath(input));
    const sliced = isSlice(input);
    const result = decideRead(state, config, {
      path,
      sliced,
      lineCount: sliced ? 0 : lineCountFor(path),
      event,
    });
    let next = result.state;
    if (result.permission === "deny") next = rememberDenial(next, path, result.message);
    saveJson(statePath(conversationId), next);
    if (result.permission === "deny") deny(result.message, event);
    else allow();
    return;
  }

  if (event === "beforeReadFile") {
    const path = relPath(payload.file_path);
    const result = decideBeforeReadFile(state, config, {
      path,
      lineCount: lineCountFor(payload.file_path, payload.content),
    });
    saveJson(statePath(conversationId), result.state);
    if (result.permission === "deny") deny(result.message, event);
    else allow();
    return;
  }

  allow();
}

main().catch((err) => {
  logError(err);
  allow();
});
