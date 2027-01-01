#!/usr/bin/env node
/**
 * Session guardrail for Cursor agents.
 *
 * A single script registered on multiple hook events. Detects drifting
 * sessions and responds with warnings or blocks before tokens are burned.
 *
 * Hook events handled:
 *   preToolUse           — repeated identical tool calls, session budget
 *   postToolUse          — large tool outputs, record call outcomes
 *   postToolUseFailure   — repeated shell failures, record call outcomes
 *   afterShellExecution  — record actual shell output for outcome tracking
 *   preCompact           — context growing too large
 *   stop                 — session summary, cleanup
 *
 * Response mechanisms (per Cursor hooks spec):
 *   preToolUse:  { permission: "deny", user_message, agent_message }
 *   postToolUse: { additional_context }
 *   preCompact:  { user_message }
 *   stop:        (logs session summary)
 *
 * Per-session state is stored in output/guard-state/<conversation_id>.json.
 * Guard events are appended to the token-usage JSONL for the report.
 *
 * Debug: set CONTEXT_KIT_GUARD_DEBUG=1 or "debug": true in guard-config.json
 * to log raw hook payloads to output/guard-state/debug.log.
 */

import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import { isStructuralSource, requestMapRefresh, type MapRefreshSpawn } from "./map-refresh";
import {
  resolveProjectRoot,
  extractPathsFromPayload,
  extractMcpToolIdentity,
  guardConfigPath,
  tokenUsagePath,
  guardStateDir,
  debugLogPath,
  bundleMarkerPath,
  sanitizeConversationId,
  type BundleMarker,
} from "./project";

export interface RepeatedToolCallsConfig {
  enabled: boolean;
  windowSize: number;
  warnAfter: number;
  blockAfter: number;
  ignoreTools: string[];
  ignoreToolPatterns: string[];
}

export interface GuardConfig {
  enabled: boolean;
  debug?: boolean;
  repeatedToolCalls: RepeatedToolCallsConfig;
  repeatedShellFailures: {
    enabled: boolean;
    warnAfter: number;
    blockAfter: number;
  };
  contextGrowth: {
    enabled: boolean;
    warnAtPercent: number;
    blockAtPercent: number;
    maxCompactions: number;
  };
  largeToolOutput: {
    enabled: boolean;
    warnAtChars: number;
    blockAtChars: number;
  };
  sessionBudget: {
    enabled: boolean;
    warnAtToolCalls: number;
    blockAtToolCalls: number;
  };
  explorationBudget: {
    enabled: boolean;
    warnAtReads: number;
    warnRepeatedFileReads: number;
    /** When set to a positive number, unchanged reads at or above this count are denied. Null disables blocking. */
    blockRepeatedFileReads?: number | null;
    /** Warn once when Grep calls reach this count. Default 10. */
    warnAtGreps?: number;
  };
  terminalPolling: {
    warnAfter: number;
    blockAfter: number;
  };
  bundleFirst: {
    enabled: boolean;
    markerMaxAgeMs: number;
  };
  /** When true, the stop hook refreshes the map if this session edited a structural file. */
  autoRefreshMapOnStop?: boolean;
}

export interface RecentCall {
  fingerprint: string;
  resultHash: string | null;
}

export interface SessionState {
  conversationId: string;
  startedAt: string;
  toolCallCount: number;
  readGrepCount: number;
  terminalPollCount: number;
  bundleServed: boolean;
  bundleFiles: string[];
  filesRead: Record<string, number>;
  fileReadAt: Record<string, string>;
  fileSignatures: Record<string, string>;
  grepCount: number;
  terminalFinishedReads: Record<string, boolean>;
  warnedFlags: Record<string, boolean>;
  recentCalls: RecentCall[];
  pendingToolUseIds: Record<string, string>;
  shellFailureCount: number;
  consecutiveShellFailures: number;
  compactionCount: number;
  /** True after this conversation wrote, edited, or deleted a structural source file. */
  structuralEdits: boolean;
  maxContextPercent: number;
  maxContextTokens: number;
  warnings: string[];
  blocks: string[];
}

export interface GuardResult {
  level: "ok" | "warn" | "block";
  detector: string;
  /** Stable slug for reports, such as repeated-file-read. Falls back to detector. */
  reason?: string;
  message: string;
}

const DEFAULT_IGNORE_TOOLS = [
  "Read",
  "read_file",
  "Grep",
  "grep",
  "Glob",
  "glob",
  "list_dir",
  "list_directory",
  "codebase_search",
  "file_search",
  "search_files",
  "AwaitShell",
  "GetDynamicTools",
];

const DEFAULT_IGNORE_PATTERNS = [
  "^await",
  "^poll",
  "^sleep",
  "^wait",
  "^read",
  "^list",
  "^search",
  "^find",
  "^get_",
  "^check_",
  "^view_",
  "^show_",
];

const DEFAULT_REPEATED_TOOL_CALLS: RepeatedToolCallsConfig = {
  enabled: true,
  windowSize: 8,
  warnAfter: 3,
  blockAfter: 5,
  ignoreTools: DEFAULT_IGNORE_TOOLS,
  ignoreToolPatterns: DEFAULT_IGNORE_PATTERNS,
};

function isDebugEnabled(config: GuardConfig): boolean {
  return !!(config.debug || process.env.CONTEXT_KIT_GUARD_DEBUG === "1");
}

function debugLog(config: GuardConfig, projectRoot: string | null, ...args: unknown[]): void {
  if (!isDebugEnabled(config)) return;
  const logPath = projectRoot
    ? debugLogPath(projectRoot)
    : path.join(process.cwd(), ".context-kit", "debug.log");
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  const ts = new Date().toISOString();
  const line = `[${ts}] ${args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")}\n`;
  fs.appendFileSync(logPath, line);
}

export function loadConfig(configPath?: string | null): GuardConfig {
  const defaults: GuardConfig = {
    enabled: true,
    repeatedToolCalls: { ...DEFAULT_REPEATED_TOOL_CALLS },
    repeatedShellFailures: { enabled: true, warnAfter: 3, blockAfter: 6 },
    contextGrowth: { enabled: true, warnAtPercent: 75, blockAtPercent: 92, maxCompactions: 4 },
    largeToolOutput: { enabled: true, warnAtChars: 50000, blockAtChars: 200000 },
    sessionBudget: { enabled: true, warnAtToolCalls: 120, blockAtToolCalls: 250 },
    explorationBudget: {
      enabled: true,
      warnAtReads: 30,
      warnRepeatedFileReads: 3,
      blockRepeatedFileReads: null,
      warnAtGreps: 10,
    },
    terminalPolling: { warnAfter: 10, blockAfter: 15 },
    bundleFirst: { enabled: true, markerMaxAgeMs: 7200000 },
    autoRefreshMapOnStop: false,
  };
  if (!configPath || !fs.existsSync(configPath)) return defaults;

  const loaded = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  return {
    ...defaults,
    ...loaded,
    repeatedToolCalls: {
      ...defaults.repeatedToolCalls,
      ...(loaded.repeatedToolCalls || {}),
      ignoreTools: loaded.repeatedToolCalls?.ignoreTools ?? DEFAULT_IGNORE_TOOLS,
      ignoreToolPatterns: loaded.repeatedToolCalls?.ignoreToolPatterns ?? DEFAULT_IGNORE_PATTERNS,
    },
  };
}

export function loadState(conversationId: string, projectRoot?: string): SessionState {
  const stateDir = projectRoot
    ? guardStateDir(projectRoot)
    : path.join(process.cwd(), ".context-kit", "guard-state");
  const statePath = path.join(stateDir, `${sanitizeConversationId(conversationId)}.json`);
  if (fs.existsSync(statePath)) {
    try {
      const loaded = JSON.parse(fs.readFileSync(statePath, "utf-8"));
      return {
        conversationId,
        startedAt: loaded.startedAt || new Date().toISOString(),
        toolCallCount: loaded.toolCallCount || 0,
        readGrepCount: loaded.readGrepCount || 0,
        terminalPollCount: loaded.terminalPollCount || 0,
        bundleServed: loaded.bundleServed || false,
        bundleFiles: loaded.bundleFiles || [],
        filesRead: loaded.filesRead || {},
        fileReadAt: loaded.fileReadAt || {},
        fileSignatures: loaded.fileSignatures || {},
        grepCount: loaded.grepCount || 0,
        terminalFinishedReads: loaded.terminalFinishedReads || {},
        warnedFlags: loaded.warnedFlags || {},
        recentCalls: loaded.recentCalls || [],
        pendingToolUseIds: loaded.pendingToolUseIds || {},
        shellFailureCount: loaded.shellFailureCount || 0,
        consecutiveShellFailures: loaded.consecutiveShellFailures || 0,
        compactionCount: loaded.compactionCount || 0,
        structuralEdits: loaded.structuralEdits || false,
        maxContextPercent: loaded.maxContextPercent || 0,
        maxContextTokens: loaded.maxContextTokens || 0,
        warnings: loaded.warnings || [],
        blocks: loaded.blocks || [],
      };
    } catch {
      /* corrupt state, start fresh */
    }
  }
  return freshState(conversationId);
}

function freshState(conversationId: string): SessionState {
  return {
    conversationId,
    startedAt: new Date().toISOString(),
    toolCallCount: 0,
    readGrepCount: 0,
    terminalPollCount: 0,
    bundleServed: false,
    bundleFiles: [],
    filesRead: {},
    fileReadAt: {},
    fileSignatures: {},
    grepCount: 0,
    terminalFinishedReads: {},
    warnedFlags: {},
    recentCalls: [],
    pendingToolUseIds: {},
    shellFailureCount: 0,
    consecutiveShellFailures: 0,
    compactionCount: 0,
    structuralEdits: false,
    maxContextPercent: 0,
    maxContextTokens: 0,
    warnings: [],
    blocks: [],
  };
}

export function saveState(state: SessionState, projectRoot?: string): void {
  const stateDir = projectRoot
    ? guardStateDir(projectRoot)
    : path.join(process.cwd(), ".context-kit", "guard-state");
  fs.mkdirSync(stateDir, { recursive: true });
  const statePath = path.join(stateDir, `${sanitizeConversationId(state.conversationId)}.json`);
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
}

const EDIT_TOOLS = new Set([
  "write",
  "strreplace",
  "edit",
  "editnotebook",
  "delete",
  "search_replace",
]);

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((key) => obj[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(obj[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export function toolFingerprint(input: Record<string, unknown>): string {
  const name = (input.tool_name as string) || "";
  const toolInput = input.tool_input;
  let sig = name;
  if (toolInput && typeof toolInput === "object") {
    const ti = toolInput as Record<string, unknown>;
    if (EDIT_TOOLS.has(name.toLowerCase())) {
      const file =
        (typeof ti.path === "string" && ti.path) ||
        (typeof ti.file_path === "string" && ti.file_path) ||
        (typeof ti.target_file === "string" && ti.target_file) ||
        "";
      const payload: Record<string, unknown> = {};
      for (const key of Object.keys(ti)) {
        if (key === "path" || key === "file_path" || key === "target_file") continue;
        payload[key] = ti[key];
      }
      const contentHash = crypto
        .createHash("sha256")
        .update(stableJson(payload))
        .digest("hex")
        .slice(0, 12);
      const stamp = file ? fileSignature(file) : "";
      sig += `:${file}:${contentHash}:${stamp}`;
    } else if (ti.command) sig += `:${ti.command}`;
    else if (ti.path) sig += `:${ti.path}`;
    else if (ti.pattern) sig += `:${ti.pattern}`;
    else sig += `:${JSON.stringify(ti).slice(0, 120)}`;
  }
  return sig;
}

export function shellFingerprint(command: string): string {
  return `Shell:${command}`;
}

export function hashOutput(output: string): string {
  return crypto.createHash("sha256").update(output).digest("hex").slice(0, 16);
}

export function isReadOnlyTool(
  toolName: string,
  ignoreTools: string[],
  ignoreToolPatterns: string[],
): boolean {
  const lower = toolName.toLowerCase();
  if (ignoreTools.some((t) => t.toLowerCase() === lower)) return true;
  if (ignoreToolPatterns.some((p) => new RegExp(p, "i").test(toolName))) return true;
  return false;
}

/**
 * Extract the canonical output string from a hook input payload.
 *
 * For Shell calls, postToolUse wraps the terminal text in a JSON envelope
 * like {"output":"test\n","exitCode":0}. We unwrap it so the hash matches
 * the raw output from afterShellExecution.
 *
 * Priority: output (afterShellExecution) > unwrapped tool_output > raw
 * tool_output > error_message.
 */
export function extractOutput(input: Record<string, unknown>): string {
  const rawOutput = (input.output as string) || "";
  if (rawOutput) return rawOutput;

  const toolOutput = (input.tool_output as string) || "";
  if (toolOutput) {
    const unwrapped = unwrapShellToolOutput(toolOutput);
    if (unwrapped !== null) return unwrapped;
    return toolOutput;
  }

  return (input.error_message as string) || "";
}

/**
 * If tool_output is a JSON string with an "output" field (Shell wrapper),
 * return that inner value. Otherwise return null.
 */
export function unwrapShellToolOutput(toolOutput: string): string | null {
  if (!toolOutput.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(toolOutput);
    if (typeof parsed === "object" && parsed !== null && typeof parsed.output === "string") {
      return parsed.output;
    }
  } catch {
    // not JSON
  }
  return null;
}

export function checkRepeatedToolCalls(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.repeatedToolCalls.enabled)
    return { level: "ok", detector: "repeated_tool_calls", message: "" };

  const fp = toolFingerprint(input);
  const toolName = (input.tool_name as string) || "";
  const toolUseId = (input.tool_use_id as string) || "";
  const readOnly = isReadOnlyTool(
    toolName,
    config.repeatedToolCalls.ignoreTools,
    config.repeatedToolCalls.ignoreToolPatterns,
  );

  state.recentCalls.push({ fingerprint: fp, resultHash: null });
  if (toolUseId) state.pendingToolUseIds[toolUseId] = fp;

  const maxHistory = config.repeatedToolCalls.windowSize * 3;
  if (state.recentCalls.length > maxHistory) {
    state.recentCalls = state.recentCalls.slice(-maxHistory);
  }

  const { confirmedStale, totalMatches } = countStaleRepeats(
    fp,
    state.recentCalls,
    config.repeatedToolCalls.windowSize,
  );

  debugLog(config, "checkRepeatedToolCalls", {
    fp: fp.slice(0, 60),
    readOnly,
    confirmedStale,
    totalMatches,
    toolUseId,
  });

  if (readOnly) {
    if (confirmedStale >= config.repeatedToolCalls.warnAfter) {
      const msg = `WARNING: Same read-only call (${toolName}) repeated ${confirmedStale} times with identical results — no new information. Try a different query or approach.`;
      const result = warnOnce(state, `repeated_readonly:${fp}`, {
        level: "warn",
        detector: "repeated_tool_calls",
        message: msg,
      });
      if (result.level === "warn")
        state.warnings.push(`repeated_tool_calls:readonly:${fp.slice(0, 60)}`);
      return result;
    }
    return { level: "ok", detector: "repeated_tool_calls", message: "" };
  }

  if (confirmedStale >= config.repeatedToolCalls.blockAfter) {
    const msg = `BLOCKED: Repeated identical tool call detected (${confirmedStale}x with same result in last ${config.repeatedToolCalls.windowSize} calls). You are looping. Start a new chat or change your approach.`;
    state.blocks.push(`repeated_tool_calls:${fp.slice(0, 60)}`);
    return { level: "block", detector: "repeated_tool_calls", message: msg };
  }
  if (totalMatches >= config.repeatedToolCalls.warnAfter) {
    const msg = `WARNING: You've made the same tool call ${totalMatches} times recently. You may be looping. Try a different approach or use build_context_bundle to narrow scope.`;
    const result = warnOnce(state, `repeated:${fp}`, {
      level: "warn",
      detector: "repeated_tool_calls",
      message: msg,
    });
    if (result.level === "warn") state.warnings.push(`repeated_tool_calls:${fp.slice(0, 60)}`);
    return result;
  }
  return { level: "ok", detector: "repeated_tool_calls", message: "" };
}

/**
 * Count stale repeats of a fingerprint in the recent window.
 *
 * Returns two values:
 *   confirmedStale — calls with the same fingerprint AND a positively
 *     confirmed identical result hash. Used for DENY decisions.
 *   totalMatches — all calls with the same fingerprint regardless of
 *     whether a result was recorded. Used for WARN decisions.
 *
 * A call with resultHash === null (outcome unknown) is NOT counted as
 * confirmedStale. It IS counted in totalMatches for conservative warnings.
 *
 * When a call has a result hash different from the latest resolved hash,
 * both counters reset (that's progress).
 */
export function countStaleRepeats(
  fp: string,
  recentCalls: RecentCall[],
  window: number,
): { confirmedStale: number; totalMatches: number } {
  const windowCalls = recentCalls.slice(-window);
  const lastResolvedHash = findLastResolvedHash(fp, recentCalls);

  let confirmedStale = 0;
  let totalMatches = 0;

  for (const call of windowCalls) {
    if (call.fingerprint !== fp) continue;

    if (call.resultHash === null) {
      totalMatches++;
      if (lastResolvedHash !== null) {
        confirmedStale++;
      }
    } else if (lastResolvedHash === null || call.resultHash === lastResolvedHash) {
      confirmedStale++;
      totalMatches++;
    } else {
      confirmedStale = 0;
      totalMatches = 0;
    }
  }

  return { confirmedStale, totalMatches };
}

function findLastResolvedHash(fp: string, calls: RecentCall[]): string | null {
  for (let i = calls.length - 1; i >= 0; i--) {
    if (calls[i].fingerprint === fp && calls[i].resultHash !== null) {
      return calls[i].resultHash;
    }
  }
  return null;
}

export function recordCallOutcome(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): void {
  const toolUseId = (input.tool_use_id as string) || "";
  let fp: string;
  let matchIdx = -1;

  if (toolUseId && state.pendingToolUseIds[toolUseId]) {
    fp = state.pendingToolUseIds[toolUseId];
    delete state.pendingToolUseIds[toolUseId];
    for (let i = state.recentCalls.length - 1; i >= 0; i--) {
      if (state.recentCalls[i].fingerprint === fp) {
        matchIdx = i;
        break;
      }
    }
  } else {
    fp = toolFingerprint(input);
    for (let i = state.recentCalls.length - 1; i >= 0; i--) {
      if (state.recentCalls[i].fingerprint === fp && state.recentCalls[i].resultHash === null) {
        matchIdx = i;
        break;
      }
    }
  }

  const output = extractOutput(input);
  const rh = output ? hashOutput(output) : null;

  debugLog(config, "recordCallOutcome", {
    event: input.hook_event_name,
    fp: fp.slice(0, 60),
    toolUseId,
    matchIdx,
    alreadySet: matchIdx >= 0 ? state.recentCalls[matchIdx].resultHash : null,
    outputLen: output.length,
    outputPreview: output.slice(0, 80),
    resultHash: rh,
  });

  if (rh === null || matchIdx < 0) return;

  if (state.recentCalls[matchIdx].resultHash === null) {
    state.recentCalls[matchIdx].resultHash = rh;
  }

  const pendingKeys = Object.keys(state.pendingToolUseIds);
  if (pendingKeys.length > 50) {
    const toRemove = pendingKeys.slice(0, pendingKeys.length - 50);
    for (const k of toRemove) delete state.pendingToolUseIds[k];
  }
}

/**
 * Handle afterShellExecution: record the actual terminal output
 * as the outcome of the most recent pending Shell call with this command.
 */
export function recordShellOutcome(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): void {
  const command = (input.command as string) || "";
  const output = (input.output as string) || "";
  const fp = shellFingerprint(command);
  const rh = output ? hashOutput(output) : null;

  debugLog(config, "recordShellOutcome", {
    fp: fp.slice(0, 60),
    outputLen: output.length,
    outputPreview: output.slice(0, 80),
    resultHash: rh,
    inputKeys: Object.keys(input).sort(),
  });

  if (rh === null) return;

  for (let i = state.recentCalls.length - 1; i >= 0; i--) {
    if (state.recentCalls[i].fingerprint === fp && state.recentCalls[i].resultHash === null) {
      state.recentCalls[i].resultHash = rh;
      break;
    }
  }
}

export function checkSessionBudget(config: GuardConfig, state: SessionState): GuardResult {
  if (!config.sessionBudget.enabled)
    return { level: "ok", detector: "session_budget", message: "" };

  state.toolCallCount++;

  if (state.toolCallCount >= config.sessionBudget.blockAtToolCalls) {
    const msg = `BLOCKED: Session tool call budget exhausted (${state.toolCallCount}/${config.sessionBudget.blockAtToolCalls}). Start a new, focused chat. Use build_context_bundle to get targeted context.`;
    state.blocks.push(`session_budget:${state.toolCallCount}`);
    return { level: "block", detector: "session_budget", message: msg };
  }
  if (state.toolCallCount >= config.sessionBudget.warnAtToolCalls) {
    const msg = `WARNING: This session has made ${state.toolCallCount} tool calls (budget: ${config.sessionBudget.blockAtToolCalls}). Consider finishing up or starting a new chat for the next task.`;
    const result = warnOnce(state, "session_budget", {
      level: "warn",
      detector: "session_budget",
      message: msg,
    });
    if (result.level === "warn") state.warnings.push(`session_budget:${state.toolCallCount}`);
    return result;
  }
  return { level: "ok", detector: "session_budget", message: "" };
}

function warnOnce(state: SessionState, flag: string, result: GuardResult): GuardResult {
  if (state.warnedFlags[flag]) return { level: "ok", detector: result.detector, message: "" };
  state.warnedFlags[flag] = true;
  return result;
}

const WRITE_TOOLS = new Set([
  "write",
  "strreplace",
  "edit",
  "editnotebook",
  "delete",
  "search_replace",
]);

const READ_GREP_TOOLS = new Set([
  "read",
  "read_file",
  "grep",
  "glob",
  "codebase_search",
  "file_search",
  "search_files",
]);

export function readBundleMarker(
  projectRoot: string | undefined,
  maxAgeMs: number,
): BundleMarker | null {
  if (!projectRoot) return null;
  try {
    const mp = bundleMarkerPath(projectRoot);
    if (!fs.existsSync(mp)) return null;
    const marker: BundleMarker = JSON.parse(fs.readFileSync(mp, "utf-8"));
    const age = Date.now() - new Date(marker.timestamp).getTime();
    if (age > maxAgeMs) return null;
    return marker;
  } catch {
    return null;
  }
}

export function checkBundleFirst(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
): GuardResult {
  if (!config.bundleFirst?.enabled) return { level: "ok", detector: "bundle_first", message: "" };

  const mcp = extractMcpToolIdentity(input);
  if (mcp.isBundleCall || mcp.isContextKit) {
    if (mcp.isBundleCall) state.bundleServed = true;
    return { level: "ok", detector: "bundle_first", message: "" };
  }

  if (!state.bundleServed) {
    const marker = readBundleMarker(projectRoot, config.bundleFirst.markerMaxAgeMs || 7200000);
    if (marker) {
      state.bundleServed = true;
      state.bundleFiles = marker.files;
    }
  }

  if (state.bundleServed) return { level: "ok", detector: "bundle_first", message: "" };

  const toolName = mcp.toolName;
  if (READ_GREP_TOOLS.has(toolName) && state.readGrepCount < 2) {
    return { level: "ok", detector: "bundle_first", message: "" };
  }

  if (READ_GREP_TOOLS.has(toolName)) {
    return warnOnce(state, "bundle_first", {
      level: "warn",
      detector: "bundle_first",
      message:
        "You are exploring files without a context bundle. Call the build_context_bundle MCP tool first with your task description to get the minimal set of relevant files. This saves tokens and avoids reading unrelated code.",
    });
  }

  return { level: "ok", detector: "bundle_first", message: "" };
}

const TERMINAL_PATH_RE = /[/\\]\.cursor[/\\]projects[/\\][^/\\]+[/\\]terminals[/\\]/;

export function isTerminalPollPath(filePath: string): boolean {
  return TERMINAL_PATH_RE.test(filePath);
}

const TERMINAL_DONE_STATUS = new Set([
  "succeeded",
  "success",
  "failed",
  "failure",
  "error",
  "killed",
  "aborted",
  "completed",
  "exited",
  "done",
]);

/** True when a terminal capture shows the command has exited. */
export function terminalOutputFinished(text: string): boolean {
  if (/(?:^|\n)exit_code:\s*\d+/.test(text)) return true;
  if (/(?:^|\n)last_exit_code:\s*\d+/.test(text)) return true;
  const status = text.match(/(?:^|\n)status:\s*([A-Za-z_]+)/);
  if (!status) return false;
  return TERMINAL_DONE_STATUS.has(status[1].toLowerCase());
}

function readTerminalEdges(filePath: string): string | null {
  let fd: number | null = null;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    fd = fs.openSync(filePath, "r");
    const headLen = Math.min(stat.size, 4096);
    const head = Buffer.alloc(headLen);
    fs.readSync(fd, head, 0, headLen, 0);
    let tail = "";
    if (stat.size > headLen) {
      const tailLen = Math.min(2048, stat.size);
      const tailBuf = Buffer.alloc(tailLen);
      fs.readSync(fd, tailBuf, 0, tailLen, stat.size - tailLen);
      tail = tailBuf.toString("utf8");
    }
    return head.toString("utf8") + "\n" + tail;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        /* already closed */
      }
    }
  }
}

export function checkTerminalPolling(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  const toolName = ((input.tool_name as string) || "").toLowerCase();
  if (toolName !== "read" && toolName !== "read_file")
    return { level: "ok", detector: "terminal_polling", message: "" };

  const ti = input.tool_input as Record<string, unknown> | undefined;
  const filePath = toolFilePath(ti);
  if (!isTerminalPollPath(filePath))
    return { level: "ok", detector: "terminal_polling", message: "" };

  const edges = readTerminalEdges(filePath);
  if (edges !== null && terminalOutputFinished(edges)) {
    state.terminalFinishedReads = state.terminalFinishedReads || {};
    if (state.terminalFinishedReads[filePath]) {
      return warnOnce(state, `terminal-finished:${filePath}`, {
        level: "warn",
        detector: "terminal_polling",
        message: `The command in ${filePath} has finished and you already read its output. Reuse that output instead of reading the terminal file again.`,
      });
    }
    state.terminalFinishedReads[filePath] = true;
    return { level: "ok", detector: "terminal_polling", message: "" };
  }

  state.terminalPollCount++;
  const blockAt = config.terminalPolling?.blockAfter ?? 15;
  const warnAt = config.terminalPolling?.warnAfter ?? 10;

  if (state.terminalPollCount >= blockAt) {
    const msg = `BLOCKED: ${state.terminalPollCount} reads of a terminal file while the command is still running. Use the await tool (AwaitShell) to wait until it finishes, then read the output once.`;
    state.blocks.push(`terminal_polling:${state.terminalPollCount}`);
    return { level: "block", detector: "terminal_polling", message: msg };
  }

  if (state.terminalPollCount >= warnAt) {
    return warnOnce(state, "terminal_polling", {
      level: "warn",
      detector: "terminal_polling",
      message: `You have read a terminal file ${state.terminalPollCount} times while the command is still running. Use the await tool (AwaitShell) to wait until it finishes, then read the output once. Further polls of a running command will be blocked.`,
    });
  }

  return { level: "ok", detector: "terminal_polling", message: "" };
}

function clearFileReads(state: SessionState, filePath: string): void {
  state.fileSignatures = state.fileSignatures || {};
  state.fileReadAt = state.fileReadAt || {};
  for (const key of Object.keys(state.filesRead)) {
    if (key === filePath || key.startsWith(`${filePath}#`)) {
      delete state.filesRead[key];
      delete state.fileReadAt[key];
    }
  }
  delete state.fileSignatures[filePath];
  delete state.fileReadAt[filePath];
}

export function noteFileModified(state: SessionState, filePath: string): void {
  if (!filePath || filePath.endsWith("/")) return;
  clearFileReads(state, filePath);
  if (isStructuralSource(filePath)) state.structuralEdits = true;
}

function asLineNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

function pickLine(input: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = asLineNumber(input[key]);
    if (value != null) return value;
  }
  return null;
}

/**
 * Full-file reads keep the path as the key. A line range is part of the key,
 * so two different chunks of the same file are not the same read.
 */
export function readRangeKey(filePath: string, toolInput?: Record<string, unknown>): string {
  const ti = toolInput || {};
  let start = pickLine(ti, [
    "offset",
    "start_line",
    "startLine",
    "start_line_one_indexed",
    "start_line_one_indexed_inclusive",
    "line",
  ]);
  let end = pickLine(ti, [
    "end_line",
    "endLine",
    "end_line_one_indexed_inclusive",
    "end_line_one_indexed",
  ]);
  const limit = pickLine(ti, ["limit"]);
  if (end == null && start != null && limit != null) end = start + Math.max(limit, 1) - 1;
  if (start == null && limit != null) {
    start = 1;
    end = limit;
  }
  if (start == null && end == null && ti.lines != null) {
    if (typeof ti.lines === "string") {
      const span = ti.lines.match(/(\d+)\s*[-:]\s*(\d+)/);
      if (span) {
        start = Number(span[1]);
        end = Number(span[2]);
      }
    } else if (Array.isArray(ti.lines) && ti.lines.length >= 2) {
      start = asLineNumber(ti.lines[0]);
      end = asLineNumber(ti.lines[1]);
    } else if (ti.lines && typeof ti.lines === "object") {
      const range = ti.lines as Record<string, unknown>;
      start = pickLine(range, [
        "start",
        "startLine",
        "start_line_one_indexed",
        "start_line_one_indexed_inclusive",
        "offset",
      ]);
      end = pickLine(range, [
        "end",
        "endLine",
        "end_line_one_indexed_inclusive",
        "end_line_one_indexed",
      ]);
    }
  }
  if (start == null && end == null) return filePath;
  return `${filePath}#${start ?? ""}-${end ?? ""}`;
}

function fileSignature(filePath: string): string {
  try {
    const stat = fs.statSync(filePath);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return "missing";
  }
}

function noteUnchangedRead(
  config: GuardConfig,
  state: SessionState,
  filePath: string,
  rangeKey: string,
): GuardResult {
  state.fileSignatures = state.fileSignatures || {};
  state.fileReadAt = state.fileReadAt || {};
  const signature = fileSignature(filePath);
  if (state.fileSignatures[filePath] && state.fileSignatures[filePath] !== signature) {
    clearFileReads(state, filePath);
  }
  state.fileSignatures[filePath] = signature;
  const seen = state.filesRead[rangeKey] || 0;
  const warnAt = config.explorationBudget.warnRepeatedFileReads ?? 3;
  const blockRaw = config.explorationBudget.blockRepeatedFileReads;
  const blockAt = typeof blockRaw === "number" && blockRaw > 0 ? blockRaw : null;
  const when = state.fileReadAt[rangeKey] || "earlier in this conversation";
  const label = rangeKey === filePath ? filePath : rangeKey.replace("#", " ");
  if (blockAt != null && seen + 1 >= blockAt) {
    state.blocks.push(`unchanged-reread:${rangeKey}`);
    return {
      level: "block",
      detector: "exploration_budget",
      reason: "repeated-file-read",
      message: `BLOCKED: ${label} was already read ${seen} times and has not changed since ${when}. Reuse the content you already have.`,
    };
  }
  state.filesRead[rangeKey] = seen + 1;
  state.fileReadAt[rangeKey] = new Date().toISOString();
  if (seen + 1 >= warnAt) {
    return warnOnce(state, `repeated-file-read:${rangeKey}`, {
      level: "warn",
      detector: "exploration_budget",
      reason: "repeated-file-read",
      message: `WARNING: ${label} was already read ${seen} times and has not changed since ${when}. Reuse the content you already have.`,
    });
  }
  return { level: "ok", detector: "exploration_budget", message: "" };
}

function toolFilePath(ti: Record<string, unknown> | undefined): string {
  if (!ti) return "";
  const value = ti.path || ti.file_path || ti.target_file;
  return typeof value === "string" ? value : "";
}

export function checkExplorationBudget(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.explorationBudget?.enabled)
    return { level: "ok", detector: "exploration_budget", message: "" };

  const toolName = ((input.tool_name as string) || "").toLowerCase();
  if (!READ_GREP_TOOLS.has(toolName))
    return { level: "ok", detector: "exploration_budget", message: "" };

  const ti = input.tool_input as Record<string, unknown> | undefined;
  const filePath = toolFilePath(ti);

  if (isTerminalPollPath(filePath))
    return { level: "ok", detector: "exploration_budget", message: "" };

  if (toolName === "grep") {
    state.grepCount = (state.grepCount || 0) + 1;
    const grepLimit = config.explorationBudget.warnAtGreps ?? 10;
    if (state.grepCount >= grepLimit) {
      state.readGrepCount++;
      return warnOnce(state, "grep-budget", {
        level: "warn",
        detector: "exploration_budget",
        reason: "grep-budget",
        message: `You have used Grep ${state.grepCount} times. Use the symbol index from the context bundle (file and line) instead of searching again.`,
      });
    }
  }

  const isFileRead =
    (toolName === "read" || toolName === "read_file") &&
    !!filePath &&
    !filePath.endsWith("/") &&
    filePath.includes(".");
  if (isFileRead) {
    const reread = noteUnchangedRead(config, state, filePath, readRangeKey(filePath, ti));
    if (reread.level !== "ok") return reread;
  }

  if (filePath && state.bundleFiles.length > 0) {
    const isBundleFile = state.bundleFiles.some(
      (bf) => filePath.endsWith(bf) || filePath.includes(bf),
    );
    if (isBundleFile) return { level: "ok", detector: "exploration_budget", message: "" };
  }

  state.readGrepCount++;

  if (state.bundleServed) {
    const threshold = config.explorationBudget.warnAtReads;
    if (state.readGrepCount >= threshold && state.readGrepCount < threshold + 5) {
      return warnOnce(state, `exploration:${threshold}`, {
        level: "warn",
        detector: "exploration_budget",
        message: `${state.readGrepCount} Read/Grep calls after receiving a context bundle. Focus on the files identified by the bundle.`,
      });
    }
    if (state.readGrepCount >= threshold * 2) {
      return warnOnce(state, `exploration:${threshold * 2}`, {
        level: "warn",
        detector: "exploration_budget",
        message: `${state.readGrepCount} Read/Grep calls — well beyond the bundle scope. Consider starting a new chat with a focused task.`,
      });
    }
  }

  return { level: "ok", detector: "exploration_budget", message: "" };
}

export function checkShellFailure(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.repeatedShellFailures.enabled)
    return { level: "ok", detector: "shell_failures", message: "" };

  const toolName = (input.tool_name as string) || "";
  if (toolName !== "Shell") {
    return { level: "ok", detector: "shell_failures", message: "" };
  }

  state.shellFailureCount++;
  state.consecutiveShellFailures++;

  if (state.consecutiveShellFailures >= config.repeatedShellFailures.blockAfter) {
    const errMsg = (input.error_message as string) || "unknown error";
    const msg = `BLOCKED: ${state.consecutiveShellFailures} consecutive shell failures. Last error: "${errMsg.slice(0, 100)}". Stop retrying the same failing command. Analyze the error, change your approach, or ask the user for help.`;
    state.blocks.push(`shell_failures:${state.consecutiveShellFailures}`);
    return { level: "block", detector: "shell_failures", message: msg };
  }
  if (state.consecutiveShellFailures >= config.repeatedShellFailures.warnAfter) {
    const msg = `WARNING: ${state.consecutiveShellFailures} consecutive shell failures. The command keeps failing. Try a different approach rather than retrying the same command.`;
    const result = warnOnce(state, "shell_failures", {
      level: "warn",
      detector: "shell_failures",
      message: msg,
    });
    if (result.level === "warn")
      state.warnings.push(`shell_failures:${state.consecutiveShellFailures}`);
    return result;
  }
  return { level: "ok", detector: "shell_failures", message: "" };
}

export function checkLargeOutput(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.largeToolOutput.enabled)
    return { level: "ok", detector: "large_output", message: "" };

  const output = (input.tool_output as string) || "";
  const len = output.length;

  if (len >= config.largeToolOutput.blockAtChars) {
    const msg = `WARNING: Very large tool output (${Math.round(len / 1000)}K chars). This fills context fast. Use targeted queries or filter output.`;
    const result = warnOnce(state, "large_output:high", {
      level: "warn",
      detector: "large_output",
      message: msg,
    });
    if (result.level === "warn") state.warnings.push(`large_output:${len}`);
    return result;
  }
  if (len >= config.largeToolOutput.warnAtChars) {
    const msg = `NOTE: Large tool output (${Math.round(len / 1000)}K chars). Consider using more targeted queries to reduce context consumption.`;
    const result = warnOnce(state, "large_output", {
      level: "warn",
      detector: "large_output",
      message: msg,
    });
    if (result.level === "warn") state.warnings.push(`large_output:${len}`);
    return result;
  }
  return { level: "ok", detector: "large_output", message: "" };
}

export function checkContextGrowth(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.contextGrowth.enabled)
    return { level: "ok", detector: "context_growth", message: "" };

  const pct = input.context_usage_percent as number | undefined;
  const tokens = input.context_tokens as number | undefined;
  const isFirstCompaction = input.is_first_compaction as boolean | undefined;

  if (!isFirstCompaction) state.compactionCount++;
  if (pct && pct > state.maxContextPercent) state.maxContextPercent = pct;
  if (tokens && tokens > state.maxContextTokens) state.maxContextTokens = tokens;

  if (state.compactionCount > config.contextGrowth.maxCompactions) {
    const msg = `WARNING: Context has been compacted ${state.compactionCount} times. This session is very long. Consider starting a new chat with a focused task description and using build_context_bundle.`;
    const result = warnOnce(state, "context_growth:compactions", {
      level: "warn",
      detector: "context_growth",
      message: msg,
    });
    if (result.level === "warn")
      state.warnings.push(`context_growth:compactions:${state.compactionCount}`);
    return result;
  }

  if (pct !== undefined) {
    if (pct >= config.contextGrowth.blockAtPercent) {
      const msg = `WARNING: Context is ${pct}% full (${tokens?.toLocaleString()} tokens). Compaction imminent. Start a new chat or switch to a cheaper/larger-context model.`;
      const result = warnOnce(state, "context_growth:high", {
        level: "warn",
        detector: "context_growth",
        message: msg,
      });
      if (result.level === "warn") state.warnings.push(`context_growth:${pct}%`);
      return result;
    }
    if (pct >= config.contextGrowth.warnAtPercent) {
      const msg = `NOTE: Context is ${pct}% full. Use targeted tool calls to slow context growth.`;
      const result = warnOnce(state, "context_growth", {
        level: "warn",
        detector: "context_growth",
        message: msg,
      });
      if (result.level === "warn") state.warnings.push(`context_growth:${pct}%`);
      return result;
    }
  }

  return { level: "ok", detector: "context_growth", message: "" };
}

function logGuardEvent(
  conversationId: string,
  model: string,
  result: GuardResult,
  projectRoot?: string,
): void {
  const jsonlPath = projectRoot
    ? tokenUsagePath(projectRoot)
    : path.join(process.cwd(), ".context-kit", "token-usage.jsonl");
  fs.mkdirSync(path.dirname(jsonlPath), { recursive: true });
  const record = {
    timestamp: new Date().toISOString(),
    event: "guard",
    conversationId,
    model,
    guardEvent: result.level,
    guardLevel: result.level,
    guardDetector: result.detector,
    guardReason: result.reason || result.detector,
    guardMessage: result.message.slice(0, 200),
  };
  fs.appendFileSync(jsonlPath, JSON.stringify(record) + "\n");
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    const chunks: string[] = [];
    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk: string) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(chunks.join("")));
    process.stdin.resume();
  });
}

export function handlePreToolUse(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
): Record<string, unknown> {
  const toolName = ((input.tool_name as string) || "").toLowerCase();
  if (WRITE_TOOLS.has(toolName)) {
    const ti = input.tool_input as Record<string, unknown> | undefined;
    const edited = toolFilePath(ti);
    if (edited) noteFileModified(state, edited);
  }

  const results: GuardResult[] = [];
  results.push(checkTerminalPolling(config, state, input));
  results.push(checkBundleFirst(config, state, input, projectRoot));
  results.push(checkExplorationBudget(config, state, input));
  results.push(checkRepeatedToolCalls(config, state, input));
  results.push(checkSessionBudget(config, state));

  const worst = results.reduce(
    (a, b) => (b.level === "block" ? b : b.level === "warn" && a.level !== "block" ? b : a),
    results[0],
  );

  if (worst.level === "block") {
    logGuardEvent(state.conversationId, (input.model as string) || "", worst, projectRoot);
    return { permission: "deny", user_message: worst.message, agent_message: worst.message };
  }
  if (worst.level === "warn") {
    logGuardEvent(state.conversationId, (input.model as string) || "", worst, projectRoot);
    return { permission: "allow", agent_message: worst.message };
  }
  return {};
}

export function handlePostToolUse(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
): Record<string, unknown> {
  const toolName = ((input.tool_name as string) || "").toLowerCase();
  if (WRITE_TOOLS.has(toolName)) {
    const edited = toolFilePath(input.tool_input as Record<string, unknown> | undefined);
    if (edited) noteFileModified(state, edited);
  }
  if ((input.tool_name as string) === "Shell") state.consecutiveShellFailures = 0;
  const postMcp = extractMcpToolIdentity(input);
  if (postMcp.isBundleCall) state.bundleServed = true;
  recordCallOutcome(config, state, input);
  const result = checkLargeOutput(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result, projectRoot);
    return { additional_context: result.message };
  }
  return {};
}

export function handlePostToolUseFailure(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
): Record<string, unknown> {
  recordCallOutcome(config, state, input);
  const result = checkShellFailure(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result, projectRoot);
    return { additional_context: result.message };
  }
  return {};
}

export function handleAfterShellExecution(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  recordShellOutcome(config, state, input);
  return {};
}

export function handlePreCompact(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
): Record<string, unknown> {
  const result = checkContextGrowth(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result, projectRoot);
    return { user_message: result.message };
  }
  return {};
}

export function handleStop(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
  projectRoot?: string,
  spawnImpl?: MapRefreshSpawn,
): Record<string, unknown> {
  const status = (input.status as string) || "unknown";
  logGuardEvent(
    state.conversationId,
    (input.model as string) || "",
    {
      level: "ok",
      detector: "session_end",
      message: `Session ended: ${status}, ${state.toolCallCount} tool calls, ${state.compactionCount} compactions, ${state.warnings.length} warnings, ${state.blocks.length} blocks`,
    },
    projectRoot,
  );
  if (projectRoot && config.autoRefreshMapOnStop === true && state.structuralEdits) {
    try {
      requestMapRefresh(projectRoot, spawnImpl);
    } catch {
      /* The stop hook returns immediately. A failed spawn is not a session error. */
    }
  }
  return {};
}

export function resolveProjectFromHookPayload(input: Record<string, unknown>): string | null {
  return resolveProjectRoot({
    workspaceRoots: input.workspace_roots as string[] | undefined,
    cwd: (input.cwd as string) || undefined,
    paths: extractPathsFromPayload(input),
    conversationId: (input.conversation_id as string) || undefined,
  });
}

export async function runGuard(): Promise<void> {
  const raw = await readStdin();
  let input: Record<string, unknown> = {};
  try {
    input = JSON.parse(raw);
  } catch {
    process.stdout.write("{}\n");
    return;
  }

  const projectRoot = resolveProjectFromHookPayload(input) || undefined;
  const configPath = projectRoot ? guardConfigPath(projectRoot) : undefined;
  const config = loadConfig(configPath);
  if (!config.enabled) {
    process.stdout.write("{}\n");
    return;
  }

  debugLog(config, projectRoot || null, "hook_event", {
    event: input.hook_event_name,
    projectRoot,
    keys: Object.keys(input).sort(),
    tool_name: input.tool_name,
    tool_use_id: (input.tool_use_id as string) || "",
    command: ((input.command as string) || "").slice(0, 80),
    output_len: ((input.output as string) || "").length,
    tool_output_len: ((input.tool_output as string) || "").length,
    error_message_len: ((input.error_message as string) || "").length,
  });

  const conversationId = (input.conversation_id as string) || "unknown";
  const event = (input.hook_event_name as string) || "";
  const state = loadState(conversationId, projectRoot);

  let response: Record<string, unknown> = {};

  switch (event) {
    case "preToolUse":
      response = handlePreToolUse(config, state, input, projectRoot);
      break;
    case "postToolUse":
      response = handlePostToolUse(config, state, input, projectRoot);
      break;
    case "postToolUseFailure":
      response = handlePostToolUseFailure(config, state, input, projectRoot);
      break;
    case "afterShellExecution":
      response = handleAfterShellExecution(config, state, input);
      break;
    case "beforeMCPExecution":
    case "afterMCPExecution": {
      const mcpId = extractMcpToolIdentity(input);
      if (mcpId.isBundleCall) state.bundleServed = true;
      break;
    }
    case "preCompact":
      response = handlePreCompact(config, state, input, projectRoot);
      break;
    case "stop":
      response = handleStop(config, state, input, projectRoot);
      break;
    default:
      debugLog(config, projectRoot || null, "unhandled_event", event);
      break;
  }

  saveState(state, projectRoot);
  process.stdout.write(JSON.stringify(response) + "\n");
}

if (require.main === module) void runGuard();
