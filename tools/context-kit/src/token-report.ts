#!/usr/bin/env node
/**
 * Token usage report generator.
 *
 * Reads tools/context-kit/output/token-usage.jsonl and prints a summary:
 *   - Per conversation totals
 *   - Per day totals
 *   - Input/output ratio, cache-read share
 *   - Waste flags: very high I/O ratio, low cache reuse, long conversations
 *
 * Optionally imports a Cursor Usage CSV export via --csv <file>.
 * Use --sample to generate and report on sample data (for testing).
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

function parseJsonl(filePath: string): TokenRecord[] {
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
    .filter(Boolean) as TokenRecord[];
}

function parseCsv(filePath: string): TokenRecord[] {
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

  const records: TokenRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    records.push({
      timestamp: iTs >= 0 ? cols[iTs]?.trim() || "" : "",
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

function generateSampleData(): TokenRecord[] {
  const records: TokenRecord[] = [];
  const models = ["claude-sonnet-4-20250514", "gpt-4o", "claude-sonnet-4-20250514"];
  const convIds = ["conv-abc123", "conv-def456", "conv-ghi789"];
  const baseDate = new Date("2026-12-10T09:00:00Z");

  for (let c = 0; c < convIds.length; c++) {
    const turns = 5 + Math.floor(Math.random() * 15);
    for (let t = 0; t < turns; t++) {
      const ts = new Date(baseDate.getTime() + c * 86400000 + t * 180000);
      const input = 2000 + Math.floor(Math.random() * 18000);
      const output = 500 + Math.floor(Math.random() * 3000);
      const cacheRead = Math.random() > 0.4 ? Math.floor(input * (0.3 + Math.random() * 0.5)) : 0;
      records.push({
        timestamp: ts.toISOString(),
        conversationId: convIds[c],
        model: models[c % models.length],
        inputTokens: input,
        outputTokens: output,
        cacheReadTokens: cacheRead || null,
        cacheWriteTokens: Math.random() > 0.6 ? Math.floor(Math.random() * 2000) : null,
      });
    }
  }
  return records;
}

interface Summary {
  totalRecords: number;
  totalInput: number;
  totalOutput: number;
  totalCacheRead: number;
  totalCacheWrite: number;
  ioRatio: number;
  cacheReadShare: number;
  byConversation: Map<
    string,
    { turns: number; input: number; output: number; cacheRead: number; models: Set<string> }
  >;
  byDay: Map<string, { turns: number; input: number; output: number; cacheRead: number }>;
  warnings: string[];
}

function summarize(records: TokenRecord[]): Summary {
  const s: Summary = {
    totalRecords: records.length,
    totalInput: 0,
    totalOutput: 0,
    totalCacheRead: 0,
    totalCacheWrite: 0,
    ioRatio: 0,
    cacheReadShare: 0,
    byConversation: new Map(),
    byDay: new Map(),
    warnings: [],
  };

  for (const r of records) {
    const inp = r.inputTokens || 0;
    const out = r.outputTokens || 0;
    const cr = r.cacheReadTokens || 0;
    const cw = r.cacheWriteTokens || 0;

    s.totalInput += inp;
    s.totalOutput += out;
    s.totalCacheRead += cr;
    s.totalCacheWrite += cw;

    const conv = r.conversationId;
    if (!s.byConversation.has(conv))
      s.byConversation.set(conv, {
        turns: 0,
        input: 0,
        output: 0,
        cacheRead: 0,
        models: new Set(),
      });
    const ce = s.byConversation.get(conv)!;
    ce.turns++;
    ce.input += inp;
    ce.output += out;
    ce.cacheRead += cr;
    ce.models.add(r.model);

    const day = r.timestamp.slice(0, 10);
    if (!s.byDay.has(day)) s.byDay.set(day, { turns: 0, input: 0, output: 0, cacheRead: 0 });
    const de = s.byDay.get(day)!;
    de.turns++;
    de.input += inp;
    de.output += out;
    de.cacheRead += cr;
  }

  s.ioRatio = s.totalOutput > 0 ? s.totalInput / s.totalOutput : 0;
  s.cacheReadShare = s.totalInput > 0 ? s.totalCacheRead / s.totalInput : 0;

  if (s.ioRatio > 10)
    s.warnings.push(
      `⚠ High input/output ratio (${s.ioRatio.toFixed(1)}x) — context may be bloated.`,
    );
  if (s.totalInput > 10000 && s.cacheReadShare < 0.2)
    s.warnings.push(
      `⚠ Low cache-read share (${(s.cacheReadShare * 100).toFixed(1)}%) — consider a stable system prompt to improve caching.`,
    );

  for (const [convId, ce] of s.byConversation) {
    if (ce.turns > 30)
      s.warnings.push(
        `⚠ Long conversation "${convId}" (${ce.turns} turns) — consider splitting into focused tasks.`,
      );
    const convIoRatio = ce.output > 0 ? ce.input / ce.output : 0;
    if (convIoRatio > 15)
      s.warnings.push(
        `⚠ Conversation "${convId}" has very high I/O ratio (${convIoRatio.toFixed(1)}x).`,
      );
  }

  return s;
}

function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}

function printReport(s: Summary) {
  console.log("\n═══════════════════════════════════════");
  console.log("  Token Usage Report");
  console.log("═══════════════════════════════════════\n");

  console.log(`Total turns:        ${formatNumber(s.totalRecords)}`);
  console.log(`Total input tokens: ${formatNumber(s.totalInput)}`);
  console.log(`Total output tokens:${formatNumber(s.totalOutput)}`);
  console.log(`Cache read tokens:  ${formatNumber(s.totalCacheRead)}`);
  console.log(`Cache write tokens: ${formatNumber(s.totalCacheWrite)}`);
  console.log(`I/O ratio:          ${s.ioRatio.toFixed(2)}x`);
  console.log(`Cache-read share:   ${(s.cacheReadShare * 100).toFixed(1)}%`);

  console.log("\n── Per Conversation ──\n");
  console.log("  Conversation            Turns    Input     Output   Cache-R  I/O    Models");
  console.log("  ───────────────────────────────────────────────────────────────────────────");
  for (const [convId, ce] of s.byConversation) {
    const ratio = ce.output > 0 ? (ce.input / ce.output).toFixed(1) : "-";
    const id = convId.length > 20 ? convId.slice(0, 17) + "…" : convId.padEnd(20);
    console.log(
      `  ${id}  ${String(ce.turns).padStart(5)}  ${formatNumber(ce.input).padStart(8)}  ${formatNumber(ce.output).padStart(8)}  ${formatNumber(ce.cacheRead).padStart(7)}  ${String(ratio).padStart(5)}x  ${Array.from(ce.models).join(", ")}`,
    );
  }

  console.log("\n── Per Day ──\n");
  console.log("  Date          Turns    Input     Output   Cache-R");
  console.log("  ─────────────────────────────────────────────────");
  for (const [day, de] of s.byDay) {
    console.log(
      `  ${day}    ${String(de.turns).padStart(5)}  ${formatNumber(de.input).padStart(8)}  ${formatNumber(de.output).padStart(8)}  ${formatNumber(de.cacheRead).padStart(7)}`,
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

function main() {
  const args = process.argv.slice(2);
  let records: TokenRecord[] = [];

  if (args.includes("--sample")) {
    records = generateSampleData();
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const samplePath = path.join(OUT_DIR, "token-usage.jsonl");
    fs.writeFileSync(samplePath, records.map((r) => JSON.stringify(r)).join("\n") + "\n");
    console.log(
      `Sample data written to ${path.relative(process.cwd(), samplePath)} (${records.length} records)`,
    );
  } else {
    records = parseJsonl(JSONL_PATH);

    const csvIdx = args.indexOf("--csv");
    if (csvIdx >= 0 && args[csvIdx + 1]) {
      const csvRecords = parseCsv(args[csvIdx + 1]);
      console.log(`Imported ${csvRecords.length} records from CSV`);
      records.push(...csvRecords);
    }

    if (records.length === 0) {
      console.log("No token usage data found.");
      console.log(`Expected JSONL at: ${JSONL_PATH}`);
      console.log(
        "Run with --sample to generate sample data, or --csv <file> to import Cursor usage export.",
      );
      process.exit(0);
    }
  }

  const summary = summarize(records);
  printReport(summary);
}

main();
