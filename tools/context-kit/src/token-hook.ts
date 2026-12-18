#!/usr/bin/env node
/**
 * Cursor hook script — logs per-event data to a JSONL file.
 *
 * Reads JSON payload from stdin (Cursor hooks protocol).
 * Resolves project root from workspace_roots/cwd in the payload.
 * Writes to <projectRoot>/.context-kit/token-usage.jsonl.
 */

import * as fs from "fs";
import * as path from "path";
import {
  resolveProjectRoot,
  extractPathsFromPayload,
  extractMcpToolIdentity,
  tokenUsagePath,
  ensureDataDir,
} from "./project";

export interface TokenRecord {
  timestamp: string;
  event: string;
  conversationId: string;
  model: string;
  contextTokens: number | null;
  contextWindowSize: number | null;
  contextUsagePercent: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  status: string | null;
  toolName: string | null;
  toolDuration: number | null;
  messageCount: number | null;
  loopCount: number | null;
  filePath: string | null;
  mcpServerName: string | null;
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

function extractFilePath(input: Record<string, unknown>): string | null {
  const ti = input.tool_input as Record<string, unknown> | undefined;
  if (ti) {
    if (typeof ti.path === "string") return ti.path;
    if (typeof ti.file_path === "string") return ti.file_path;
  }
  if (typeof input.file_path === "string") return input.file_path;
  return null;
}

export function buildRecord(input: Record<string, unknown>): TokenRecord {
  const mcp = extractMcpToolIdentity(input);
  const rawToolName = (input.tool_name as string) || null;
  const resolvedToolName =
    mcp.toolName && mcp.toolName !== rawToolName?.toLowerCase() ? mcp.toolName : rawToolName;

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
    inputTokens: typeof input.input_tokens === "number" ? input.input_tokens : null,
    outputTokens: typeof input.output_tokens === "number" ? input.output_tokens : null,
    cacheReadTokens: typeof input.cache_read_tokens === "number" ? input.cache_read_tokens : null,
    status: typeof input.status === "string" ? input.status : null,
    toolName: resolvedToolName,
    toolDuration: typeof input.duration === "number" ? input.duration : null,
    messageCount: typeof input.message_count === "number" ? input.message_count : null,
    loopCount: typeof input.loop_count === "number" ? input.loop_count : null,
    filePath: extractFilePath(input),
    mcpServerName:
      mcp.serverName || (typeof input.mcp_server_name === "string" ? input.mcp_server_name : null),
  };
}

export function appendRecord(record: TokenRecord, filePath: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.appendFileSync(filePath, JSON.stringify(record) + "\n");
}

export async function runTokenHook(): Promise<void> {
  const raw = await readStdin();
  let input: Record<string, unknown> = {};
  try {
    input = JSON.parse(raw);
  } catch {
    input = { hook_event_name: "parse_error" };
  }

  const projectRoot = resolveProjectRoot({
    workspaceRoots: input.workspace_roots as string[] | undefined,
    cwd: (input.cwd as string) || undefined,
    paths: extractPathsFromPayload(input),
    conversationId: (input.conversation_id as string) || undefined,
  });

  const record = buildRecord(input);

  if (projectRoot) {
    ensureDataDir(projectRoot);
    appendRecord(record, tokenUsagePath(projectRoot));
  }

  process.stdout.write("{}\n");
}

if (require.main === module) void runTokenHook();
