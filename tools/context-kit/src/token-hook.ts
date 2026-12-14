#!/usr/bin/env node
/**
 * Cursor hook script — logs per-event data to a JSONL file.
 *
 * Registered on multiple hook events in .cursor/hooks.json.
 * Reads JSON payload from stdin (Cursor hooks protocol).
 *
 * Supported events and what they capture:
 *   - preCompact:  context_tokens, context_window_size, context_usage_percent
 *   - stop:        status, loop_count (session-end marker)
 *   - postToolUse: tool_name, duration (tool-level telemetry)
 *
 * All events also carry common fields:
 *   conversation_id, model, model_id, generation_id
 *
 * Appends one JSON line per event to tools/context-kit/output/token-usage.jsonl.
 */

import * as fs from "fs";
import * as path from "path";

const OUT_DIR = path.join(__dirname, "..", "output");
const JSONL_PATH = path.join(OUT_DIR, "token-usage.jsonl");

export interface HookCommonFields {
  conversation_id?: string;
  generation_id?: string;
  model?: string;
  model_id?: string;
  hook_event_name?: string;
  cursor_version?: string;
}

export interface PreCompactInput extends HookCommonFields {
  trigger?: "auto" | "manual";
  context_usage_percent?: number;
  context_tokens?: number;
  context_window_size?: number;
  message_count?: number;
  messages_to_compact?: number;
  is_first_compaction?: boolean;
}

export interface StopInput extends HookCommonFields {
  status?: "completed" | "aborted" | "error";
  loop_count?: number;
}

export interface PostToolUseInput extends HookCommonFields {
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: string;
  tool_use_id?: string;
  duration?: number;
}

export interface TokenRecord {
  timestamp: string;
  event: string;
  conversationId: string;
  model: string;
  contextTokens: number | null;
  contextWindowSize: number | null;
  contextUsagePercent: number | null;
  status: string | null;
  toolName: string | null;
  toolDuration: number | null;
  messageCount: number | null;
  loopCount: number | null;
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

export function buildRecord(input: Record<string, unknown>): TokenRecord {
  return {
    timestamp: new Date().toISOString(),
    event: (input.hook_event_name as string) || "unknown",
    conversationId: (input.conversation_id as string) || "unknown",
    model: (input.model as string) || (input.model_id as string) || "unknown",
    contextTokens: typeof input.context_tokens === "number" ? input.context_tokens : null,
    contextWindowSize:
      typeof input.context_window_size === "number" ? input.context_window_size : null,
    contextUsagePercent:
      typeof input.context_usage_percent === "number" ? input.context_usage_percent : null,
    status: typeof input.status === "string" ? input.status : null,
    toolName: typeof input.tool_name === "string" ? input.tool_name : null,
    toolDuration: typeof input.duration === "number" ? input.duration : null,
    messageCount: typeof input.message_count === "number" ? input.message_count : null,
    loopCount: typeof input.loop_count === "number" ? input.loop_count : null,
  };
}

export function appendRecord(record: TokenRecord, filePath: string = JSONL_PATH): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(filePath, JSON.stringify(record) + "\n");
}

async function main() {
  const raw = await readStdin();
  let input: Record<string, unknown> = {};
  try {
    input = JSON.parse(raw);
  } catch {
    input = { hook_event_name: "parse_error", _raw: raw.slice(0, 200) };
  }

  const record = buildRecord(input);
  appendRecord(record);

  process.stdout.write("{}\n");
}

main();
