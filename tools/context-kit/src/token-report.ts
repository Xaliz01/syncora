#!/usr/bin/env node
/**
 * Token usage report generator.
 *
 * Reads tools/context-kit/output/token-usage.jsonl and prints a summary:
 *   - Per conversation totals (context tokens, tool calls, compactions)
 *   - Per day totals
 *   - Context usage patterns, guard events
 *   - Waste flags
 *
 * Optionally imports a Cursor Usage CSV export via --csv <file>.
 * Use --sample to generate and report on sample data (for testing).
 */

import * as fs from "fs";
import * as path from "path";
import { resolveProjectRoot, tokenUsagePath, ensureDataDir } from "./project";

function getJsonlPath(rootArg?: string): string {
  const root = resolveProjectRoot({ explicit: rootArg });
  if (root) return tokenUsagePath(root);
  return path.join(process.cwd(), ".context-kit", "token-usage.jsonl");
}

interface AnyRecord {
  timestamp: string;
  event?: string;
  conversationId?: string;
  conversation_id?: string;
  model?: string;
  contextTokens?: number | null;
  contextWindowSize?: number | null;
  contextUsagePercent?: number | null;
  status?: string | null;
  toolName?: string | null;
  toolDuration?: number | null;
  messageCount?: number | null;
  loopCount?: number | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  cacheReadTokens?: number | null;
  cacheWriteTokens?: number | null;
  guardEvent?: string;
  guardLevel?: string;
  guardDetector?: string;
}

function parseJsonl(filePath: string): AnyRecord[] {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf-8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean) as AnyRecord[];
}

function parseCsv(filePath: string): AnyRecord[] {
  const content = fs.readFileSync(filePath, "utf-8");
  const lines = content.split("\n").filter((l) => l.trim());
  if (lines.length < 2) return [];

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const findCol = (needles: string[]) =>
    header.findIndex((h) => needles.some((n) => h.includes(n)));

  const iTs = findCol(["timestamp", "date", "time"]);
  const iConv = findCol(["conversation", "thread", "chat"]);
  const iModel = findCol(["model"]);
  const iInput = findCol(["input", "prompt"]);
  const iOutput = findCol(["output", "completion"]);
  const iCacheRead = findCol(["cache_read", "cacheread", "cache read"]);
  const iCacheWrite = findCol(["cache_write", "cachewrite", "cache write"]);

  const records: AnyRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    records.push({
      timestamp: iTs >= 0 ? cols[iTs]?.trim() || "" : "",
      event: "csv-import",
      conversationId: iConv >= 0 ? cols[iConv]?.trim() || "csv-import" : "csv-import",
      model: iModel >= 0 ? cols[iModel]?.trim() || "unknown" : "unknown",
      inputTokens: iInput >= 0 ? parseInt(cols[iInput], 10) || null : null,
      outputTokens: iOutput >= 0 ? parseInt(cols[iOutput], 10) || null : null,
      cacheReadTokens: iCacheRead >= 0 ? parseInt(cols[iCacheRead], 10) || null : null,
      cacheWriteTokens: iCacheWrite >= 0 ? parseInt(cols[iCacheWrite], 10) || null : null,
    });
  }
  return records;
}

function generateSampleData(): AnyRecord[] {
  const records: AnyRecord[] = [];
  const models = ["claude-sonnet-4-20250514", "gpt-4o", "claude-sonnet-4-20250514"];
  const convIds = ["conv-abc123", "conv-def456", "conv-ghi789"];
  const baseDate = new Date("2026-12-10T09:00:00Z");

  for (let c = 0; c < convIds.length; c++) {
    const turns = 5 + Math.floor(Math.random() * 15);
    for (let t = 0; t < turns; t++) {
      const ts = new Date(baseDate.getTime() + c * 86400000 + t * 180000);
      const ctxTokens = 20000 + Math.floor(Math.random() * 100000);
      const ctxWindow = 128000;

      records.push({
        timestamp: ts.toISOString(),
        event: "postToolUse",
        conversationId: convIds[c],
        model: models[c % models.length],
        toolName: ["Shell", "Read", "Write", "Grep"][Math.floor(Math.random() * 4)],
        toolDuration: 100 + Math.floor(Math.random() * 5000),
      });

      if (t % 3 === 0) {
        records.push({
          timestamp: new Date(ts.getTime() + 1000).toISOString(),
          event: "preCompact",
          conversationId: convIds[c],
          model: models[c % models.length],
          contextTokens: ctxTokens,
          contextWindowSize: ctxWindow,
          contextUsagePercent: Math.round((ctxTokens / ctxWindow) * 100),
          messageCount: 10 + t * 2,
        });
      }
    }

    records.push({
      timestamp: new Date(baseDate.getTime() + c * 86400000 + turns * 180000).toISOString(),
      event: "stop",
      conversationId: convIds[c],
      model: models[c % models.length],
      status: "completed",
      loopCount: 0,
    });

    if (c === 1) {
      records.push({
        timestamp: new Date(baseDate.getTime() + c * 86400000 + (turns - 2) * 180000).toISOString(),
        event: "guard",
        conversationId: convIds[c],
        guardEvent: "warn",
        guardLevel: "warn",
        guardDetector: "repeated_tool_calls",
      });
    }
  }
  return records;
}

interface ConvSummary {
  events: number;
  toolCalls: number;
  compactions: number;
  maxContextTokens: number;
  maxContextPercent: number;
  models: Set<string>;
  status: string;
  guardWarns: number;
  guardBlocks: number;
  inputTokens: number;
  outputTokens: number;
}

interface DaySummary {
  events: number;
  toolCalls: number;
  compactions: number;
  guardWarns: number;
  guardBlocks: number;
}

interface Summary {
  totalEvents: number;
  totalToolCalls: number;
  totalCompactions: number;
  totalGuardWarns: number;
  totalGuardBlocks: number;
  byConversation: Map<string, ConvSummary>;
  byDay: Map<string, DaySummary>;
  warnings: string[];
}

function summarize(records: AnyRecord[]): Summary {
  const s: Summary = {
    totalEvents: records.length,
    totalToolCalls: 0,
    totalCompactions: 0,
    totalGuardWarns: 0,
    totalGuardBlocks: 0,
    byConversation: new Map(),
    byDay: new Map(),
    warnings: [],
  };

  for (const r of records) {
    const conv = r.conversationId || r.conversation_id || "unknown";
    const event = r.event || "unknown";

    if (!s.byConversation.has(conv)) {
      s.byConversation.set(conv, {
        events: 0,
        toolCalls: 0,
        compactions: 0,
        maxContextTokens: 0,
        maxContextPercent: 0,
        models: new Set(),
        status: "",
        guardWarns: 0,
        guardBlocks: 0,
        inputTokens: 0,
        outputTokens: 0,
      });
    }
    const ce = s.byConversation.get(conv)!;
    ce.events++;
    if (r.model) ce.models.add(r.model);

    const day = r.timestamp?.slice(0, 10) || "unknown";
    if (!s.byDay.has(day))
      s.byDay.set(day, {
        events: 0,
        toolCalls: 0,
        compactions: 0,
        guardWarns: 0,
        guardBlocks: 0,
      });
    const de = s.byDay.get(day)!;
    de.events++;

    if (event === "postToolUse" || r.toolName) {
      s.totalToolCalls++;
      ce.toolCalls++;
      de.toolCalls++;
    }

    if (event === "preCompact") {
      s.totalCompactions++;
      ce.compactions++;
      de.compactions++;
      if (r.contextTokens && r.contextTokens > ce.maxContextTokens)
        ce.maxContextTokens = r.contextTokens;
      if (r.contextUsagePercent && r.contextUsagePercent > ce.maxContextPercent)
        ce.maxContextPercent = r.contextUsagePercent;
    }

    if (event === "stop" && r.status) ce.status = r.status;

    if (event === "guard" || r.guardEvent) {
      const level = r.guardLevel || r.guardEvent || "";
      if (level === "warn") {
        s.totalGuardWarns++;
        ce.guardWarns++;
        de.guardWarns++;
      }
      if (level === "block") {
        s.totalGuardBlocks++;
        ce.guardBlocks++;
        de.guardBlocks++;
      }
    }

    if (r.inputTokens) ce.inputTokens += r.inputTokens;
    if (r.outputTokens) ce.outputTokens += r.outputTokens;
  }

  for (const [convId, ce] of s.byConversation) {
    if (ce.compactions >= 5)
      s.warnings.push(
        `⚠ Conversation "${convId}" had ${ce.compactions} compactions — context is filling up fast.`,
      );
    if (ce.maxContextPercent >= 90)
      s.warnings.push(`⚠ Conversation "${convId}" reached ${ce.maxContextPercent}% context usage.`);
    if (ce.toolCalls > 100)
      s.warnings.push(
        `⚠ Conversation "${convId}" made ${ce.toolCalls} tool calls — may be looping.`,
      );
    if (ce.guardBlocks > 0)
      s.warnings.push(
        `⚠ Conversation "${convId}" was blocked ${ce.guardBlocks} time(s) by the guard.`,
      );
  }

  return s;
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

function printReport(s: Summary) {
  console.log("\n═══════════════════════════════════════");
  console.log("  Token Usage Report");
  console.log("═══════════════════════════════════════\n");

  console.log(`Total events:       ${fmt(s.totalEvents)}`);
  console.log(`Total tool calls:   ${fmt(s.totalToolCalls)}`);
  console.log(`Total compactions:  ${fmt(s.totalCompactions)}`);
  console.log(`Guard warnings:     ${fmt(s.totalGuardWarns)}`);
  console.log(`Guard blocks:       ${fmt(s.totalGuardBlocks)}`);

  console.log("\n── Per Conversation ──\n");
  console.log(
    "  Conversation            Events  Tools  Compacts  MaxCtx%  Status     Guards  Models",
  );
  console.log(
    "  ──────────────────────────────────────────────────────────────────────────────────────",
  );
  for (const [convId, ce] of s.byConversation) {
    const id = convId.length > 20 ? convId.slice(0, 17) + "…" : convId.padEnd(20);
    const guards =
      ce.guardWarns + ce.guardBlocks > 0 ? `${ce.guardWarns}w/${ce.guardBlocks}b` : "-";
    console.log(
      `  ${id}  ${String(ce.events).padStart(6)}  ${String(ce.toolCalls).padStart(5)}  ${String(ce.compactions).padStart(8)}  ${String(
        ce.maxContextPercent || "-",
      )
        .toString()
        .padStart(
          7,
        )}  ${(ce.status || "-").padEnd(9)}  ${guards.padStart(6)}  ${Array.from(ce.models).join(", ")}`,
    );
  }

  console.log("\n── Per Day ──\n");
  console.log("  Date          Events  Tools  Compacts  Guards");
  console.log("  ─────────────────────────────────────────────");
  for (const [day, de] of s.byDay) {
    const guards =
      de.guardWarns + de.guardBlocks > 0 ? `${de.guardWarns}w/${de.guardBlocks}b` : "-";
    console.log(
      `  ${day}    ${String(de.events).padStart(6)}  ${String(de.toolCalls).padStart(5)}  ${String(de.compactions).padStart(8)}  ${guards.padStart(6)}`,
    );
  }

  if (s.warnings.length > 0) {
    console.log("\n── Waste Flags ──\n");
    for (const w of s.warnings) console.log(`  ${w}`);
  } else {
    console.log("\n  ✓ No waste flags detected.");
  }

  console.log("");
}

export function runTokenReport(rootArg?: string): void {
  const args = process.argv.slice(2);
  let records: AnyRecord[] = [];
  const jsonlPath = getJsonlPath(rootArg);

  if (args.includes("--sample")) {
    records = generateSampleData();
    const root = resolveProjectRoot({ explicit: rootArg }) || process.cwd();
    ensureDataDir(root);
    const samplePath = tokenUsagePath(root);
    fs.writeFileSync(samplePath, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
    console.log(
      `Sample data written to ${path.relative(process.cwd(), samplePath)} (${records.length} records)`,
    );
  } else {
    records = parseJsonl(jsonlPath);

    const csvIdx = args.indexOf("--csv");
    if (csvIdx >= 0 && args[csvIdx + 1]) {
      const csvRecords = parseCsv(args[csvIdx + 1]);
      console.log(`Imported ${csvRecords.length} records from CSV`);
      records.push(...csvRecords);
    }

    if (records.length === 0) {
      console.log("No token usage data found.");
      console.log(`Expected JSONL at: ${jsonlPath}`);
      console.log(
        "Run with --sample to generate sample data, or --csv <file> to import Cursor usage export.",
      );
      process.exit(0);
    }
  }

  const summary = summarize(records);
  printReport(summary);
}

runTokenReport();
