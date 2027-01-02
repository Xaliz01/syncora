/**
 * Pure read-guard decisions for benchmark arm C+H.
 * Cursor hook I/O lives in scripts/benchmark-read-guard.mjs.
 */

export const DEFAULT_CONFIG = {
  enabled: true,
  parentRules: false,
  maxReadsPerFile: 3,
  fullReadMaxLines: 300,
  explorerMaxReadGrepAfterBundle: 5,
};

export const MESSAGES = {
  fullReread: "Already read this file. Re-read with offset and limit for the lines you need.",
  maxReads: "This file was already read 3 times. Use the explorer line ranges.",
  largeFull:
    "File is too long for a full read. Pass offset and limit from the explorer line ranges.",
  explorerDone: "return your summary now",
};

/** JSON clone for Node 16, which lacks the global clone helper added in Node 17. */
export function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export function mergeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    enabled: src.enabled !== false,
    parentRules: src.parentRules === true,
    maxReadsPerFile: positiveInt(src.maxReadsPerFile, DEFAULT_CONFIG.maxReadsPerFile),
    fullReadMaxLines: positiveInt(src.fullReadMaxLines, DEFAULT_CONFIG.fullReadMaxLines),
    explorerMaxReadGrepAfterBundle: positiveInt(
      src.explorerMaxReadGrepAfterBundle,
      DEFAULT_CONFIG.explorerMaxReadGrepAfterBundle,
    ),
  };
}

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function emptyState(conversationId) {
  return {
    conversationId,
    role: "parent",
    bundleCalled: false,
    explorerReadGrep: 0,
    files: {},
    lastRead: null,
    decisions: [],
  };
}

export function emptyIndex() {
  return { explorers: [], writers: [], parents: [], typesByToolCall: {} };
}

function idVariants(value) {
  const raw = String(value || "");
  if (!raw) return [];
  const parts = raw
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.includes(raw) ? parts : [raw, ...parts];
}

function listHas(list, value) {
  if (!Array.isArray(list) || !value) return false;
  return idVariants(value).some((id) => list.includes(id));
}

function typeLooksLike(type, needle) {
  const text = String(type || "").toLowerCase();
  return text === needle || text.endsWith(`/${needle}`) || text.includes(needle);
}

export function rememberSubagent(index, payload) {
  const next = cloneJson(index && typeof index === "object" ? index : emptyIndex());
  next.explorers = Array.isArray(next.explorers) ? next.explorers : [];
  next.writers = Array.isArray(next.writers) ? next.writers : [];
  next.parents = Array.isArray(next.parents) ? next.parents : [];
  next.typesByToolCall =
    next.typesByToolCall && typeof next.typesByToolCall === "object" ? next.typesByToolCall : {};
  const type = String(payload.subagent_type || payload.agent_type || "");
  const role = typeLooksLike(type, "explorer")
    ? "explorer"
    : typeLooksLike(type, "writer")
      ? "writer"
      : "";
  const ids = [
    ...idVariants(payload.subagent_id),
    ...idVariants(payload.conversation_id),
    ...idVariants(payload.tool_call_id),
    ...idVariants(payload.parent_tool_call_id),
  ];
  if (payload.parent_conversation_id && !next.parents.includes(payload.parent_conversation_id)) {
    next.parents.push(payload.parent_conversation_id);
  }
  if (role === "explorer" || role === "writer") {
    const bucket = role === "explorer" ? next.explorers : next.writers;
    for (const id of ids) {
      if (id && !bucket.includes(id)) bucket.push(id);
      if (id) next.typesByToolCall[id] = role;
    }
  }
  return next;
}

export function resolveRole(payload, index) {
  const idx = index && typeof index === "object" ? index : emptyIndex();
  const type = String(payload.subagent_type || payload.agent_type || payload.agentType || "");
  if (typeLooksLike(type, "explorer")) return "explorer";
  if (typeLooksLike(type, "writer")) return "writer";
  const conversationId = payload.conversation_id || "";
  const toolCallId = payload.parent_tool_call_id || payload.tool_call_id || "";
  if (listHas(idx.explorers, conversationId) || listHas(idx.explorers, toolCallId))
    return "explorer";
  if (listHas(idx.writers, conversationId) || listHas(idx.writers, toolCallId)) return "writer";
  const mapped = idx.typesByToolCall && toolCallId ? idx.typesByToolCall[toolCallId] : "";
  if (mapped === "explorer" || mapped === "writer") return mapped;
  const parentId = payload.parent_conversation_id || "";
  if (parentId && conversationId && parentId !== conversationId) return "subagent";
  return "parent";
}

export function bindConversation(index, payload, role) {
  if (role !== "explorer" && role !== "writer") return index;
  return rememberSubagent(index, {
    ...payload,
    subagent_type: role,
    subagent_id: payload.conversation_id,
  });
}

export function isSlice(input) {
  if (!input || typeof input !== "object") return false;
  return input.offset != null || input.limit != null;
}

export function toolPath(input) {
  if (!input || typeof input !== "object") return "";
  return String(input.path || input.file_path || input.target_file || input.filePath || "");
}

export function normalizeToolName(name) {
  return String(name || "")
    .replace(/^MCP:/i, "")
    .trim();
}

export function isReadTool(name) {
  const n = normalizeToolName(name).toLowerCase();
  return n === "read" || n === "read_file" || n === "readfile";
}

export function isGrepTool(name) {
  const n = normalizeToolName(name).toLowerCase();
  return n === "grep" || n === "grep_search";
}

export function isBundleTool(name) {
  const n = normalizeToolName(name).toLowerCase();
  return n.includes("build_context_bundle") || n.includes("build-context-bundle");
}

export function payloadIsBundle(payload) {
  if (!payload || typeof payload !== "object") return false;
  if (isBundleTool(payload.tool_name)) return true;
  const input = payload.tool_input;
  if (typeof input === "string" && input.toLowerCase().includes("build_context_bundle"))
    return true;
  return false;
}

export function isWriteTool(name) {
  const n = normalizeToolName(name).toLowerCase();
  return (
    n === "write" ||
    n === "edit" ||
    n === "streplace" ||
    n === "strreplace" ||
    n === "delete" ||
    n === "applypatch" ||
    n === "editnotebook"
  );
}

export function countLines(text) {
  if (!text) return 0;
  const parts = String(text).split("\n");
  return parts[parts.length - 1] === "" ? parts.length - 1 : parts.length;
}

function fileRecord(state, path) {
  if (!state.files[path]) state.files[path] = { reads: 0, fullReads: 0 };
  return state.files[path];
}

function logDecision(state, decision) {
  state.decisions.push({
    at: new Date().toISOString(),
    ...decision,
  });
  if (state.decisions.length > 500) state.decisions = state.decisions.slice(-500);
}

function deny(state, message, meta) {
  logDecision(state, { permission: "deny", message, ...meta });
  return { permission: "deny", message, state };
}

function allow(state, meta) {
  logDecision(state, { permission: "allow", ...meta });
  return { permission: "allow", state };
}

/**
 * Decide a Read. `lineCount` is required for a full read of an existing file.
 * Does not mutate the caller's state object; returns the next state.
 */
export function decideRead(state, config, { path, sliced, lineCount, event }) {
  const next = cloneJson(state);
  const cfg = mergeConfig(config);
  const meta = { event, tool: "Read", path, sliced: Boolean(sliced) };

  if (!cfg.enabled) return allow(next, meta);
  if (!path) return allow(next, { ...meta, reason: "no-path" });

  if (next.role === "explorer") {
    return decideExplorerAccess(next, cfg, { ...meta, tool: "Read" });
  }

  if (!cfg.parentRules || next.role !== "parent") {
    next.lastRead = { path, sliced: Boolean(sliced), permission: "allow", event };
    return allow(next, { ...meta, reason: "parent-rules-off" });
  }

  const rec = fileRecord(next, path);
  if (rec.reads >= cfg.maxReadsPerFile) {
    return deny(next, MESSAGES.maxReads.replace("3", String(cfg.maxReadsPerFile)), {
      ...meta,
      reason: "max-reads",
    });
  }

  if (!sliced && rec.fullReads >= 1) {
    return deny(next, MESSAGES.fullReread, { ...meta, reason: "full-reread" });
  }

  if (!sliced && lineCount > cfg.fullReadMaxLines) {
    return deny(next, `${MESSAGES.largeFull} (${lineCount} lines, max ${cfg.fullReadMaxLines}).`, {
      ...meta,
      reason: "large-full",
      lineCount,
    });
  }

  rec.reads += 1;
  if (!sliced) rec.fullReads += 1;
  next.lastRead = { path, sliced: Boolean(sliced), permission: "allow", event };
  return allow(next, { ...meta, reason: "ok", reads: rec.reads });
}

export function decideGrep(state, config, { event }) {
  const next = cloneJson(state);
  const cfg = mergeConfig(config);
  const meta = { event, tool: "Grep" };
  if (!cfg.enabled) return allow(next, meta);
  if (next.role !== "explorer") return allow(next, meta);
  return decideExplorerAccess(next, cfg, meta);
}

function decideExplorerAccess(state, cfg, meta) {
  if (!state.bundleCalled) {
    if (meta.tool === "Read" && meta.path) {
      const rec = fileRecord(state, meta.path);
      rec.reads += 1;
      if (!meta.sliced) rec.fullReads += 1;
    }
    return allow(state, { ...meta, reason: "explorer-before-bundle" });
  }
  if (state.explorerReadGrep >= cfg.explorerMaxReadGrepAfterBundle) {
    return deny(state, MESSAGES.explorerDone, { ...meta, reason: "explorer-cap" });
  }
  state.explorerReadGrep += 1;
  if (meta.tool === "Read" && meta.path) {
    const rec = fileRecord(state, meta.path);
    rec.reads += 1;
    if (!meta.sliced) rec.fullReads += 1;
    state.lastRead = {
      path: meta.path,
      sliced: Boolean(meta.sliced),
      permission: "allow",
      event: meta.event,
    };
  }
  return allow(state, {
    ...meta,
    reason: "explorer-ok",
    explorerReadGrep: state.explorerReadGrep,
  });
}

/**
 * beforeReadFile has no offset/limit. If preToolUse already allowed this path,
 * replay that allow so a permitted slice is not blocked. Otherwise treat as a
 * full read and do not increment again when preToolUse already counted it.
 */
export function decideBeforeReadFile(state, config, { path, lineCount }) {
  const last = state.lastRead;
  if (last && last.path === path && last.permission === "allow" && last.event === "preToolUse") {
    const next = cloneJson(state);
    logDecision(next, {
      permission: "allow",
      event: "beforeReadFile",
      tool: "Read",
      path,
      reason: "replay-preToolUse",
    });
    next.lastRead = { ...last, event: "beforeReadFile" };
    return { permission: "allow", state: next };
  }
  if (last && last.path === path && last.permission === "deny" && last.event === "preToolUse") {
    const next = cloneJson(state);
    return deny(next, last.message || MESSAGES.fullReread, {
      event: "beforeReadFile",
      tool: "Read",
      path,
      reason: "replay-deny",
    });
  }
  return decideRead(state, config, {
    path,
    sliced: false,
    lineCount,
    event: "beforeReadFile",
  });
}

export function markBundleCalled(state) {
  const next = cloneJson(state);
  next.bundleCalled = true;
  logDecision(next, {
    permission: "allow",
    event: "postToolUse",
    tool: "build_context_bundle",
    reason: "bundle-called",
  });
  return next;
}

export function rememberDenial(state, path, message) {
  const next = cloneJson(state);
  next.lastRead = { path, sliced: false, permission: "deny", event: "preToolUse", message };
  return next;
}
