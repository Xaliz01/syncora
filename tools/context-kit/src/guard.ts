#!/usr/bin/env node
/**
 * Session guardrail for Cursor agents.
 *
 * A single script registered on multiple hook events. Detects drifting
 * sessions and responds with warnings or blocks before tokens are burned.
 *
 * Hook events handled:
 *   preToolUse        — repeated identical tool calls, session budget
 *   postToolUse       — large tool outputs
 *   postToolUseFailure — repeated shell failures
 *   preCompact        — context growing too large
 *   stop              — session summary, cleanup
 *
 * Response mechanisms (per Cursor hooks spec):
 *   preToolUse:  { permission: "deny", user_message, agent_message }
 *   postToolUse: { additional_context }
 *   preCompact:  { user_message }
 *   stop:        { followup_message } (only on error, within loop_limit)
 *
 * Per-session state is stored in output/guard-state/<conversation_id>.json.
 * Guard events are appended to the token-usage JSONL for the report.
 */

import * as fs from "fs";
import * as path from "path";

const KIT_ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(KIT_ROOT, "output");
const STATE_DIR = path.join(OUT_DIR, "guard-state");
const JSONL_PATH = path.join(OUT_DIR, "token-usage.jsonl");
const CONFIG_PATH = path.join(KIT_ROOT, "guard-config.json");

export interface GuardConfig {
  enabled: boolean;
  repeatedToolCalls: {
    enabled: boolean;
    windowSize: number;
    warnAfter: number;
    blockAfter: number;
  };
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
}

export interface SessionState {
  conversationId: string;
  startedAt: string;
  toolCallCount: number;
  recentToolFingerprints: string[];
  shellFailureCount: number;
  consecutiveShellFailures: number;
  compactionCount: number;
  maxContextPercent: number;
  maxContextTokens: number;
  warnings: string[];
  blocks: string[];
}

export interface GuardResult {
  level: "ok" | "warn" | "block";
  detector: string;
  message: string;
}

export function loadConfig(configPath: string = CONFIG_PATH): GuardConfig {
  if (!fs.existsSync(configPath)) {
    return {
      enabled: true,
      repeatedToolCalls: { enabled: true, windowSize: 8, warnAfter: 3, blockAfter: 5 },
      repeatedShellFailures: { enabled: true, warnAfter: 3, blockAfter: 6 },
      contextGrowth: { enabled: true, warnAtPercent: 75, blockAtPercent: 92, maxCompactions: 4 },
      largeToolOutput: { enabled: true, warnAtChars: 50000, blockAtChars: 200000 },
      sessionBudget: { enabled: true, warnAtToolCalls: 80, blockAtToolCalls: 150 },
    };
  }
  return JSON.parse(fs.readFileSync(configPath, "utf-8"));
}

export function loadState(conversationId: string): SessionState {
  const statePath = path.join(STATE_DIR, `${sanitizeId(conversationId)}.json`);
  if (fs.existsSync(statePath)) {
    try {
      return JSON.parse(fs.readFileSync(statePath, "utf-8"));
    } catch {
      /* corrupt state, start fresh */
    }
  }
  return {
    conversationId,
    startedAt: new Date().toISOString(),
    toolCallCount: 0,
    recentToolFingerprints: [],
    shellFailureCount: 0,
    consecutiveShellFailures: 0,
    compactionCount: 0,
    maxContextPercent: 0,
    maxContextTokens: 0,
    warnings: [],
    blocks: [],
  };
}

export function saveState(state: SessionState): void {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const statePath = path.join(STATE_DIR, `${sanitizeId(state.conversationId)}.json`);
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
}

function toolFingerprint(input: Record<string, unknown>): string {
  const name = (input.tool_name as string) || "";
  const toolInput = input.tool_input;
  let sig = name;
  if (toolInput && typeof toolInput === "object") {
    const ti = toolInput as Record<string, unknown>;
    if (ti.command) sig += `:${ti.command}`;
    else if (ti.path) sig += `:${ti.path}`;
    else if (ti.pattern) sig += `:${ti.pattern}`;
    else sig += `:${JSON.stringify(ti).slice(0, 120)}`;
  }
  return sig;
}

export function checkRepeatedToolCalls(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): GuardResult {
  if (!config.repeatedToolCalls.enabled)
    return { level: "ok", detector: "repeated_tool_calls", message: "" };

  const fp = toolFingerprint(input);
  state.recentToolFingerprints.push(fp);

  const window = config.repeatedToolCalls.windowSize;
  if (state.recentToolFingerprints.length > window * 2) {
    state.recentToolFingerprints = state.recentToolFingerprints.slice(-window * 2);
  }

  const recent = state.recentToolFingerprints.slice(-window);
  const counts = new Map<string, number>();
  for (const f of recent) counts.set(f, (counts.get(f) || 0) + 1);
  const maxRepeat = Math.max(...counts.values(), 0);

  if (maxRepeat >= config.repeatedToolCalls.blockAfter) {
    const msg = `BLOCKED: Repeated identical tool call detected (${maxRepeat}x in last ${window} calls). You are looping. Start a new chat or change your approach.`;
    state.blocks.push(`repeated_tool_calls:${fp.slice(0, 60)}`);
    return { level: "block", detector: "repeated_tool_calls", message: msg };
  }
  if (maxRepeat >= config.repeatedToolCalls.warnAfter) {
    const msg = `WARNING: You've made the same tool call ${maxRepeat} times recently. You may be looping. Try a different approach or use build_context_bundle to narrow scope.`;
    state.warnings.push(`repeated_tool_calls:${fp.slice(0, 60)}`);
    return { level: "warn", detector: "repeated_tool_calls", message: msg };
  }
  return { level: "ok", detector: "repeated_tool_calls", message: "" };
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
    state.warnings.push(`session_budget:${state.toolCallCount}`);
    return { level: "warn", detector: "session_budget", message: msg };
  }
  return { level: "ok", detector: "session_budget", message: "" };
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
    state.warnings.push(`shell_failures:${state.consecutiveShellFailures}`);
    return { level: "warn", detector: "shell_failures", message: msg };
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
    state.warnings.push(`large_output:${len}`);
    return { level: "warn", detector: "large_output", message: msg };
  }
  if (len >= config.largeToolOutput.warnAtChars) {
    const msg = `NOTE: Large tool output (${Math.round(len / 1000)}K chars). Consider using more targeted queries to reduce context consumption.`;
    state.warnings.push(`large_output:${len}`);
    return { level: "warn", detector: "large_output", message: msg };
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
    state.warnings.push(`context_growth:compactions:${state.compactionCount}`);
    return { level: "warn", detector: "context_growth", message: msg };
  }

  if (pct !== undefined) {
    if (pct >= config.contextGrowth.blockAtPercent) {
      const msg = `WARNING: Context is ${pct}% full (${tokens?.toLocaleString()} tokens). Compaction imminent. Start a new chat or switch to a cheaper/larger-context model.`;
      state.warnings.push(`context_growth:${pct}%`);
      return { level: "warn", detector: "context_growth", message: msg };
    }
    if (pct >= config.contextGrowth.warnAtPercent) {
      const msg = `NOTE: Context is ${pct}% full. Use targeted tool calls to slow context growth.`;
      state.warnings.push(`context_growth:${pct}%`);
      return { level: "warn", detector: "context_growth", message: msg };
    }
  }

  return { level: "ok", detector: "context_growth", message: "" };
}

function logGuardEvent(conversationId: string, model: string, result: GuardResult): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const record = {
    timestamp: new Date().toISOString(),
    event: "guard",
    conversationId,
    model,
    guardEvent: result.level,
    guardLevel: result.level,
    guardDetector: result.detector,
    guardMessage: result.message.slice(0, 200),
  };
  fs.appendFileSync(JSONL_PATH, JSON.stringify(record) + "\n");
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk: string) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    setTimeout(() => resolve(data), 2000);
  });
}

export function handlePreToolUse(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const results: GuardResult[] = [];
  results.push(checkRepeatedToolCalls(config, state, input));
  results.push(checkSessionBudget(config, state));

  const worst = results.reduce(
    (a, b) => (b.level === "block" ? b : b.level === "warn" && a.level !== "block" ? b : a),
    results[0],
  );

  if (worst.level === "block") {
    logGuardEvent(state.conversationId, (input.model as string) || "", worst);
    return {
      permission: "deny",
      user_message: worst.message,
      agent_message: worst.message,
    };
  }
  if (worst.level === "warn") {
    logGuardEvent(state.conversationId, (input.model as string) || "", worst);
    return {
      permission: "allow",
      agent_message: worst.message,
    };
  }
  return {};
}

export function handlePostToolUse(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  if ((input.tool_name as string) === "Shell") state.consecutiveShellFailures = 0;

  const result = checkLargeOutput(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result);
    return { additional_context: result.message };
  }
  return {};
}

export function handlePostToolUseFailure(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const result = checkShellFailure(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result);
    return { additional_context: result.message };
  }
  return {};
}

export function handlePreCompact(
  config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const result = checkContextGrowth(config, state, input);
  if (result.level !== "ok") {
    logGuardEvent(state.conversationId, (input.model as string) || "", result);
    return { user_message: result.message };
  }
  return {};
}

export function handleStop(
  _config: GuardConfig,
  state: SessionState,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const status = (input.status as string) || "unknown";

  logGuardEvent(state.conversationId, (input.model as string) || "", {
    level: "ok",
    detector: "session_end",
    message: `Session ended: ${status}, ${state.toolCallCount} tool calls, ${state.compactionCount} compactions, ${state.warnings.length} warnings, ${state.blocks.length} blocks`,
  });

  return {};
}

async function main() {
  const raw = await readStdin();
  let input: Record<string, unknown> = {};
  try {
    input = JSON.parse(raw);
  } catch {
    process.stdout.write("{}\n");
    return;
  }

  const config = loadConfig();
  if (!config.enabled) {
    process.stdout.write("{}\n");
    return;
  }

  const conversationId = (input.conversation_id as string) || "unknown";
  const event = (input.hook_event_name as string) || "";
  const state = loadState(conversationId);

  let response: Record<string, unknown> = {};

  switch (event) {
    case "preToolUse":
      response = handlePreToolUse(config, state, input);
      break;
    case "postToolUse":
      response = handlePostToolUse(config, state, input);
      break;
    case "postToolUseFailure":
      response = handlePostToolUseFailure(config, state, input);
      break;
    case "preCompact":
      response = handlePreCompact(config, state, input);
      break;
    case "stop":
      response = handleStop(config, state, input);
      break;
    default:
      break;
  }

  saveState(state);
  process.stdout.write(JSON.stringify(response) + "\n");
}

main();
