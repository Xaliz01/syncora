#!/usr/bin/env node
/**
 * Cursor hook script — appends per-turn token usage to a JSONL file.
 *
 * Designed for .cursor/hooks.json (afterResponse / onStop).
 * Reads token data from environment variables provided by Cursor hooks:
 *   CURSOR_INPUT_TOKENS, CURSOR_OUTPUT_TOKENS,
 *   CURSOR_CACHE_READ_TOKENS, CURSOR_CACHE_WRITE_TOKENS,
 *   CURSOR_MODEL, CURSOR_CONVERSATION_ID
 *
 * Falls back gracefully if any field is absent.
 * Appends one JSON line to tools/context-kit/output/token-usage.jsonl.
 */

import * as fs from "fs";
import * as path from "path";

const OUT_DIR = path.join(__dirname, "..", "output");
const JSONL_PATH = path.join(OUT_DIR, "token-usage.jsonl");

interface TokenRecord {
  timestamp: string;
  conversationId: string;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
}

function envInt(key: string): number | null {
  const v = process.env[key];
  if (v === undefined || v === "") return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function main() {
  const record: TokenRecord = {
    timestamp: new Date().toISOString(),
    conversationId: process.env.CURSOR_CONVERSATION_ID || process.env.CURSOR_THREAD_ID || "unknown",
    model: process.env.CURSOR_MODEL || process.env.CURSOR_LLM_MODEL || "unknown",
    inputTokens: envInt("CURSOR_INPUT_TOKENS") ?? envInt("CURSOR_PROMPT_TOKENS"),
    outputTokens: envInt("CURSOR_OUTPUT_TOKENS") ?? envInt("CURSOR_COMPLETION_TOKENS"),
    cacheReadTokens:
      envInt("CURSOR_CACHE_READ_TOKENS") ?? envInt("CURSOR_CACHE_CREATION_INPUT_TOKENS"),
    cacheWriteTokens: envInt("CURSOR_CACHE_WRITE_TOKENS"),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.appendFileSync(JSONL_PATH, JSON.stringify(record) + "\n");
}

main();
