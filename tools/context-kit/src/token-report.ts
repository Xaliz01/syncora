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
  guardReason?: string;
  filePath?: string | null;
  mcpServerName?: string | null;
  toolNameMcp?: string;
  fileCount?: number;
  tokenEstimate?: number;
  files?: string[];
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
  cacheReadTokens: number;
  lastContextTokens: number;
  terminalPollReads: number;
  toolBreakdown: Record<string, number>;
  fileReadCounts: Record<string, number>;
  bundleUsed: boolean;
  bundleFileCount: number;
  bundleTokenEstimate: number;
  readsInBundle: number;
  readsOutBundle: number;
  bundleFiles: Set<string>;
  readStreak: Record<string, number>;
  maxUnchangedReads: Record<string, number>;
  writeCounts: Record<string, number>;
  guardBlockReasons: Record<string, number>;
  guardWarnReasons: Record<string, number>;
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
  totalToolBreakdown: Record<string, number>;
  totalContextTokens: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheReadTokens: number;
  guardBlockReasons: Record<string, number>;
  guardWarnReasons: Record<string, number>;
  byConversation: Map<string, ConvSummary>;
  byDay: Map<string, DaySummary>;
  warnings: string[];
}

export function conversationIdOf(record: AnyRecord): string {
  return record.conversationId || record.conversation_id || "unknown";
}

export function normalizeToolName(name: string | null | undefined): string {
  if (!name) return "";
  return name.replace(/^MCP:/i, "");
}

const MCP_SERVER_HOOK_WINDOW_MS = 10_000;
const MCP_ATTR_WINDOW_MS = 60_000;

type PreparedRecord = AnyRecord & { mcpPrefixed?: boolean };
type McpChannel = "server" | "after" | "prefixed" | "before" | "plain";

function mcpChannel(record: PreparedRecord): McpChannel | null {
  if (record.event === "mcp") return "server";
  if (record.event === "afterMCPExecution") return "after";
  if (record.event === "beforeMCPExecution") return "before";
  if (record.mcpPrefixed) return "prefixed";
  if (record.event === "postToolUse" && record.toolName) return "plain";
  return null;
}

function channelRank(channel: McpChannel): number {
  if (channel === "server") return 4;
  if (channel === "after") return 3;
  if (channel === "prefixed") return 2;
  if (channel === "before") return 1;
  return 0;
}

function sameConversation(left: PreparedRecord, right: PreparedRecord): boolean {
  const a = conversationIdOf(left);
  const b = conversationIdOf(right);
  return a === b || a === "unknown" || b === "unknown";
}

function isMcpHookRecord(record: PreparedRecord): boolean {
  return (
    record.event === "beforeMCPExecution" ||
    record.event === "afterMCPExecution" ||
    !!record.mcpPrefixed
  );
}

function eventTime(record: PreparedRecord): number {
  const at = Date.parse(record.timestamp || "");
  return Number.isNaN(at) ? NaN : at;
}

/**
 * Server traces have no conversation id. Attach each one to the conversation
 * whose events bracket that timestamp, or to the nearest real conversation
 * within a minute. A matching MCP hook or a nearby tool call wins over a
 * looser span. Leave the event unknown only when nothing is that close.
 */
function attributeServerEvents(records: PreparedRecord[]): void {
  const byConversation = new Map<string, PreparedRecord[]>();
  for (const record of records) {
    const id = conversationIdOf(record);
    if (id === "unknown") continue;
    const group = byConversation.get(id) || [];
    group.push(record);
    byConversation.set(id, group);
  }

  for (const record of records) {
    if (record.event !== "mcp" || conversationIdOf(record) !== "unknown") continue;
    const at = eventTime(record);
    if (Number.isNaN(at)) continue;
    const toolName = normalizeToolName(record.toolName);
    let bestId: string | null = null;
    let bestScore = Infinity;

    for (const [id, events] of byConversation) {
      const times = events.map(eventTime).filter((time) => !Number.isNaN(time));
      if (times.length === 0) continue;
      const nearest = Math.min(...times.map((time) => Math.abs(time - at)));
      const brackets = times.some((time) => time <= at) && times.some((time) => time >= at);
      let sameToolHook = false;
      let anyHook = false;
      let nearbyTools = 0;
      for (const event of events) {
        const dt = Math.abs(eventTime(event) - at);
        if (Number.isNaN(dt) || dt > MCP_ATTR_WINDOW_MS) continue;
        if (isMcpHookRecord(event)) {
          anyHook = true;
          if (toolName && normalizeToolName(event.toolName) === toolName) sameToolHook = true;
        }
        if (event.event === "postToolUse" || event.toolName) nearbyTools++;
      }
      if (!brackets && nearest > MCP_ATTR_WINDOW_MS) continue;
      const rank = sameToolHook
        ? 0
        : brackets && (anyHook || nearbyTools > 0)
          ? 1
          : brackets
            ? 2
            : anyHook
              ? 3
              : nearbyTools > 0
                ? 4
                : 5;
      const score = rank * 1e15 + nearest * 1e3 - nearbyTools;
      if (score < bestScore) {
        bestScore = score;
        bestId = id;
      }
    }
    if (bestId) record.conversationId = bestId;
  }
}

function copyBundleMetadata(target: PreparedRecord, source: PreparedRecord): void {
  if (target.fileCount == null && source.fileCount != null) target.fileCount = source.fileCount;
  if (target.tokenEstimate == null && source.tokenEstimate != null)
    target.tokenEstimate = source.tokenEstimate;
  if (target.files == null && source.files != null) target.files = source.files;
}

/**
 * Normalize MCP tool names, attach server traces that have no conversation id
 * to the active conversation, then collapse a server trace and the matching
 * hook event inside a short window so the call is counted once.
 */
export function prepareUsageRecords(records: AnyRecord[]): AnyRecord[] {
  const copy: PreparedRecord[] = records.map((record) => ({
    ...record,
    toolName: record.toolName ? normalizeToolName(record.toolName) : record.toolName,
    mcpPrefixed: !!(record.toolName && /^MCP:/i.test(record.toolName)),
  }));
  attributeServerEvents(copy);
  const suppressed = new Set<number>();

  for (let i = 0; i < copy.length; i++) {
    const left = mcpChannel(copy[i]);
    if (!left || suppressed.has(i) || !copy[i].toolName) continue;
    const at = Date.parse(copy[i].timestamp || "");
    if (Number.isNaN(at)) continue;
    for (let j = i + 1; j < copy.length; j++) {
      if (suppressed.has(j)) continue;
      const right = mcpChannel(copy[j]);
      if (!right || right === left) continue;
      if (normalizeToolName(copy[j].toolName) !== normalizeToolName(copy[i].toolName)) continue;
      if (!sameConversation(copy[i], copy[j])) continue;
      const dt = Math.abs(Date.parse(copy[j].timestamp || "") - at);
      if (Number.isNaN(dt) || dt > MCP_SERVER_HOOK_WINDOW_MS) continue;
      const drop = channelRank(left) >= channelRank(right) ? j : i;
      const keep = drop === i ? j : i;
      if (
        conversationIdOf(copy[keep]) === "unknown" &&
        conversationIdOf(copy[drop]) !== "unknown"
      ) {
        copy[keep].conversationId = conversationIdOf(copy[drop]);
      }
      copyBundleMetadata(copy[keep], copy[drop]);
      suppressed.add(drop);
      if (drop === i) break;
    }
  }

  return copy
    .filter((_, index) => !suppressed.has(index))
    .map((record) => {
      const cleaned = { ...record };
      delete cleaned.mcpPrefixed;
      return cleaned;
    });
}

function isReadTool(name: string | null | undefined): boolean {
  const tool = (name || "").toLowerCase();
  return tool === "read" || tool === "read_file";
}

/**
 * Cursor's edit tool emits a Read, then a Write on the same file.
 * Hooks launched with npx can take about 800ms each, so the gap is often 1.5–2s.
 */
export const EDIT_PAIR_WINDOW_MS = 3000;

function isEditTool(name: string | null | undefined): boolean {
  const tool = (name || "").toLowerCase();
  return tool === "read" || tool === "read_file" || tool === "write";
}

function conversationKey(record: AnyRecord): string {
  return record.conversationId || record.conversation_id || "unknown";
}

export function editPairedReads(records: AnyRecord[]): Set<AnyRecord> {
  const paired = new Set<AnyRecord>();
  const ordered = records
    .map((record, index) => ({ record, index, at: Date.parse(record.timestamp || "") }))
    .filter((item) => !Number.isNaN(item.at))
    .sort((a, b) => a.at - b.at || a.index - b.index);

  for (let i = 0; i < ordered.length; i++) {
    const read = ordered[i].record;
    if (!isReadTool(read.toolName) || !read.filePath) continue;
    const conv = conversationKey(read);
    for (let j = i + 1; j < ordered.length; j++) {
      const delta = ordered[j].at - ordered[i].at;
      if (delta > EDIT_PAIR_WINDOW_MS) break;
      const next = ordered[j].record;
      if (next.filePath !== read.filePath || conversationKey(next) !== conv) continue;
      if ((next.toolName || "").toLowerCase() === "write") {
        paired.add(read);
        break;
      }
      if (!isEditTool(next.toolName)) break;
    }
  }
  return paired;
}

function isWriteTool(name: string | null | undefined): boolean {
  const tool = (name || "").toLowerCase();
  return (
    tool === "write" ||
    tool === "strreplace" ||
    tool === "edit" ||
    tool === "editnotebook" ||
    tool === "delete" ||
    tool === "search_replace"
  );
}

/** True when this project's MCP config can serve the context bundle. */
export function mcpBundleConfigured(projectRoot: string): boolean {
  const mcpPath = path.join(projectRoot, ".cursor", "mcp.json");
  let parsed: { mcpServers?: Record<string, { command?: unknown; args?: unknown }> };
  try {
    parsed = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
  } catch {
    return false;
  }
  const servers = parsed?.mcpServers;
  if (!servers || typeof servers !== "object") return false;
  return Object.values(servers).some((server) => {
    const args = Array.isArray(server?.args) ? server.args : [];
    const parts = [server?.command, ...args].filter((part) => typeof part === "string");
    return parts.join(" ").includes("context-kit");
  });
}

export function summarize(records: AnyRecord[], options?: { bundleExpected?: boolean }): Summary {
  records = prepareUsageRecords(records);
  const pairedReads = editPairedReads(records);
  const bundleFilesByConv = new Map<string, Set<string>>();
  for (const record of records) {
    if (record.event !== "mcp" || !record.toolName?.includes("build_context_bundle")) continue;
    const conv = conversationIdOf(record);
    const files = bundleFilesByConv.get(conv) || new Set<string>();
    for (const file of record.files || []) files.add(file);
    bundleFilesByConv.set(conv, files);
  }
  const s: Summary = {
    totalEvents: records.length,
    totalToolCalls: 0,
    totalCompactions: 0,
    totalGuardWarns: 0,
    totalGuardBlocks: 0,
    totalToolBreakdown: {},
    totalContextTokens: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCacheReadTokens: 0,
    guardBlockReasons: {},
    guardWarnReasons: {},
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
        cacheReadTokens: 0,
        lastContextTokens: 0,
        terminalPollReads: 0,
        toolBreakdown: {},
        fileReadCounts: {},
        bundleUsed: false,
        bundleFileCount: 0,
        bundleTokenEstimate: 0,
        readsInBundle: 0,
        readsOutBundle: 0,
        bundleFiles: new Set(),
        readStreak: {},
        maxUnchangedReads: {},
        writeCounts: {},
        guardBlockReasons: {},
        guardWarnReasons: {},
      });
    }
    const ce = s.byConversation.get(conv)!;
    ce.events++;
    if (r.model) ce.models.add(r.model);

    const day = r.timestamp?.slice(0, 10) || "unknown";
    if (!s.byDay.has(day))
      s.byDay.set(day, { events: 0, toolCalls: 0, compactions: 0, guardWarns: 0, guardBlocks: 0 });
    const de = s.byDay.get(day)!;
    de.events++;

    if ((event === "postToolUse" || r.toolName) && !pairedReads.has(r)) {
      s.totalToolCalls++;
      ce.toolCalls++;
      de.toolCalls++;
      const tn = r.toolName || "unknown";
      s.totalToolBreakdown[tn] = (s.totalToolBreakdown[tn] || 0) + 1;
      ce.toolBreakdown[tn] = (ce.toolBreakdown[tn] || 0) + 1;
      if (r.filePath && isWriteTool(tn)) {
        ce.writeCounts[r.filePath] = (ce.writeCounts[r.filePath] || 0) + 1;
        ce.readStreak[r.filePath] = 0;
      }
      if (r.filePath && isReadTool(tn)) {
        const isTermPoll = /[/\\]\.cursor[/\\]projects[/\\][^/\\]+[/\\]terminals[/\\]/.test(
          r.filePath,
        );
        if (isTermPoll) {
          ce.terminalPollReads++;
        } else {
          ce.fileReadCounts[r.filePath] = (ce.fileReadCounts[r.filePath] || 0) + 1;
          ce.readStreak[r.filePath] = (ce.readStreak[r.filePath] || 0) + 1;
          ce.maxUnchangedReads[r.filePath] = Math.max(
            ce.maxUnchangedReads[r.filePath] || 0,
            ce.readStreak[r.filePath],
          );
          const knownBundle = bundleFilesByConv.get(conv);
          if (knownBundle && knownBundle.size > 0) {
            for (const file of knownBundle) ce.bundleFiles.add(file);
            if (
              knownBundle.has(r.filePath) ||
              Array.from(knownBundle).some((file) => r.filePath!.endsWith(file))
            )
              ce.readsInBundle++;
            else ce.readsOutBundle++;
          }
        }
      }
      if (
        tn.includes("build_context_bundle") ||
        r.mcpServerName?.includes("context-kit") ||
        tn.includes("context-kit")
      )
        ce.bundleUsed = true;
    }

    if (event === "preCompact") {
      s.totalCompactions++;
      ce.compactions++;
      de.compactions++;
      if (r.contextTokens && r.contextTokens > ce.maxContextTokens)
        ce.maxContextTokens = r.contextTokens;
      if (r.contextUsagePercent && r.contextUsagePercent > ce.maxContextPercent)
        ce.maxContextPercent = r.contextUsagePercent;
      if (r.contextTokens) {
        ce.lastContextTokens = r.contextTokens;
        s.totalContextTokens = Math.max(s.totalContextTokens, r.contextTokens);
      }
    }

    if (event === "stop" && r.status) ce.status = r.status;

    if (event === "mcp") {
      const mcpTool = (r as any).toolName || "";
      if (mcpTool.includes("build_context_bundle")) {
        ce.bundleUsed = true;
        ce.bundleFileCount = (r as any).fileCount || 0;
        ce.bundleTokenEstimate = (r as any).tokenEstimate || 0;
        const files: string[] = (r as any).files || [];
        for (const f of files) ce.bundleFiles.add(f);
      }
    }

    if (event === "guard" || r.guardEvent) {
      const level = r.guardLevel || r.guardEvent || "";
      const reason = r.guardReason || r.guardDetector || "unspecified";
      if (level === "warn") {
        s.totalGuardWarns++;
        ce.guardWarns++;
        de.guardWarns++;
        ce.guardWarnReasons[reason] = (ce.guardWarnReasons[reason] || 0) + 1;
        s.guardWarnReasons[reason] = (s.guardWarnReasons[reason] || 0) + 1;
      }
      if (level === "block") {
        s.totalGuardBlocks++;
        ce.guardBlocks++;
        de.guardBlocks++;
        ce.guardBlockReasons[reason] = (ce.guardBlockReasons[reason] || 0) + 1;
        s.guardBlockReasons[reason] = (s.guardBlockReasons[reason] || 0) + 1;
      }
    }

    // Each stop is one turn. A follow-up in the same conversation emits another stop
    // with that turn's tokens, so the totals are the sum, not the last stop.
    if (r.event === "stop" || r.event === "csv-import") {
      if (r.inputTokens) {
        ce.inputTokens += r.inputTokens;
        s.totalInputTokens += r.inputTokens;
      }
      if (r.outputTokens) {
        ce.outputTokens += r.outputTokens;
        s.totalOutputTokens += r.outputTokens;
      }
      if (r.cacheReadTokens) {
        ce.cacheReadTokens += r.cacheReadTokens;
        s.totalCacheReadTokens += r.cacheReadTokens;
      }
    }
  }

  for (const [convId, ce] of s.byConversation) {
    if (ce.compactions >= 5) s.warnings.push(`⚠ "${convId}" had ${ce.compactions} compactions.`);
    if (ce.maxContextPercent >= 90)
      s.warnings.push(`⚠ "${convId}" reached ${ce.maxContextPercent}% context.`);
    if (ce.toolCalls > 150) s.warnings.push(`⚠ "${convId}" made ${ce.toolCalls} tool calls.`);
    if (ce.guardBlocks > 0)
      s.warnings.push(`⚠ "${convId}" was blocked ${ce.guardBlocks}x by guard.`);
    if (options?.bundleExpected && !ce.bundleUsed && ce.toolCalls > 10)
      s.warnings.push(`⚠ "${convId}" did NOT use build_context_bundle.`);
    const unchanged = Object.entries(ce.maxUnchangedReads)
      .filter(([, count]) => count >= 3)
      .sort((a, b) => b[1] - a[1]);
    if (unchanged.length > 0) {
      const listed = unchanged
        .slice(0, 5)
        .map(([file, count]) => `${file.split("/").pop()}(${count}x)`)
        .join(", ");
      s.warnings.push(`⚠ "${convId}" re-read unchanged files: ${listed}.`);
    }
    const extraReads = Object.values(ce.maxUnchangedReads).reduce(
      (sum, count) => sum + Math.max(0, count - 1),
      0,
    );
    if (unchanged.length === 0 && extraReads >= 8)
      s.warnings.push(`⚠ "${convId}" re-read files ${extraReads} extra times.`);
    if (ce.bundleUsed && ce.readsOutBundle >= 8 && ce.readsOutBundle > ce.readsInBundle * 2) {
      s.warnings.push(
        `⚠ "${convId}" read mostly outside the bundle (${ce.readsInBundle} in / ${ce.readsOutBundle} out).`,
      );
    }
    const rewritten = Object.entries(ce.writeCounts)
      .filter(([, count]) => count > 2)
      .sort((a, b) => b[1] - a[1]);
    if (rewritten.length > 0) {
      const listed = rewritten
        .slice(0, 5)
        .map(([file, count]) => `${file.split("/").pop()}(${count}x)`)
        .join(", ");
      s.warnings.push(`⚠ "${convId}" rewrote files more than twice: ${listed}.`);
    }
  }

  return s;
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

function formatReasons(counts: Record<string, number>): string {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => `${reason}:${count}`)
    .join("  ");
}

export function formatConversationDetail(ce: ConvSummary): string {
  const inTok = ce.inputTokens > 0 ? fmt(ce.inputTokens) : "-";
  const outTok = ce.outputTokens > 0 ? fmt(ce.outputTokens) : "-";
  const cacheTok = ce.cacheReadTokens > 0 ? fmt(ce.cacheReadTokens) : "-";
  const termPoll = ce.terminalPollReads > 0 ? `TermPoll: ${ce.terminalPollReads}  ` : "";
  const guards = ce.guardWarns + ce.guardBlocks > 0 ? `${ce.guardWarns}w/${ce.guardBlocks}b` : "-";
  const bundle =
    ce.bundleUsed && ce.bundleFileCount > 0
      ? `YES (${ce.bundleFileCount} files, ~${ce.bundleTokenEstimate}tok)`
      : ce.bundleUsed
        ? "YES"
        : "NO";
  const readShare =
    ce.readsInBundle + ce.readsOutBundle > 0
      ? `  Reads: ${ce.readsInBundle}in/${ce.readsOutBundle}out`
      : "";
  return `Tools: ${ce.toolCalls}  In: ${inTok}  Out: ${outTok}  Cache: ${cacheTok}  ${termPoll}Guards: ${guards}  Bundle: ${bundle}${readShare}  Status: ${ce.status || "-"}`;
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
  const blockReasons = formatReasons(s.guardBlockReasons);
  const warnReasons = formatReasons(s.guardWarnReasons);
  if (blockReasons) console.log(`Block reasons:      ${blockReasons}`);
  if (warnReasons) console.log(`Warning reasons:    ${warnReasons}`);
  if (s.totalInputTokens > 0) {
    console.log(`Input tokens:       ${fmt(s.totalInputTokens)}`);
    console.log(`Output tokens:      ${fmt(s.totalOutputTokens)}`);
    if (s.totalCacheReadTokens > 0) {
      const cacheShare = ((s.totalCacheReadTokens / s.totalInputTokens) * 100).toFixed(1);
      console.log(`Cache read tokens:  ${fmt(s.totalCacheReadTokens)} (${cacheShare}% of input)`);
    }
  }
  if (s.totalContextTokens > 0) console.log(`Peak context tokens:${fmt(s.totalContextTokens)}`);

  if (Object.keys(s.totalToolBreakdown).length > 0) {
    console.log("\n── Tool Breakdown ──\n");
    const sorted = Object.entries(s.totalToolBreakdown).sort((a, b) => b[1] - a[1]);
    for (const [tool, count] of sorted) console.log(`  ${tool.padEnd(25)} ${fmt(count)}`);
  }

  console.log("\n── Per Conversation ──\n");
  for (const [convId, ce] of s.byConversation) {
    const id = convId.length > 30 ? convId.slice(0, 27) + "…" : convId;
    console.log(`  ${id}`);
    console.log(`    ${formatConversationDetail(ce)}`);
    if (Object.keys(ce.toolBreakdown).length > 0) {
      const tb = Object.entries(ce.toolBreakdown)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8);
      console.log(`    Tools: ${tb.map(([t, c]) => `${t}:${c}`).join("  ")}`);
    }
    const reReads = Object.entries(ce.fileReadCounts)
      .filter(([f, c]) => c >= 2 && f.includes(".") && !f.endsWith("/"))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    if (reReads.length > 0) {
      console.log(
        `    Re-read files: ${reReads.map(([f, c]) => `${f.split("/").pop()}(${c}x)`).join("  ")}`,
      );
    }
    const convBlocks = formatReasons(ce.guardBlockReasons);
    const convWarns = formatReasons(ce.guardWarnReasons);
    if (convBlocks) console.log(`    Block reasons: ${convBlocks}`);
    if (convWarns) console.log(`    Warning reasons: ${convWarns}`);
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

  const root = resolveProjectRoot({ explicit: rootArg }) || process.cwd();
  const summary = summarize(records, { bundleExpected: mcpBundleConfigured(root) });
  printReport(summary);
}

if (require.main === module) runTokenReport();
