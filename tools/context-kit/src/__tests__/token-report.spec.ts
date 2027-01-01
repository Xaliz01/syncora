import * as fs from "fs";
import * as path from "path";
import {
  editPairedReads,
  formatConversationDetail,
  mcpBundleConfigured,
  prepareUsageRecords,
  summarize,
} from "../token-report";
import { makeTestDir } from "./tmp-dir";

describe("MCP report dedupe and attribution", () => {
  it("merges a server event with the hook event and keeps the conversation", () => {
    const records = [
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c330b920",
        toolName: "Read",
      },
      {
        timestamp: "2026-12-16T10:00:05.000Z",
        event: "postToolUse",
        conversationId: "c330b920",
        toolName: "MCP:get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:05.400Z",
        event: "mcp",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:20.000Z",
        event: "mcp",
        toolName: "build_context_bundle",
        fileCount: 12,
        tokenEstimate: 100,
        files: ["a.ts"],
      },
      {
        timestamp: "2026-12-16T10:00:40.000Z",
        event: "stop",
        conversationId: "c330b920",
      },
    ];

    const prepared = prepareUsageRecords(records);
    const names = prepared.map((record) => record.toolName).filter(Boolean);
    expect(names.filter((name) => name === "get_dto")).toHaveLength(1);
    expect(names.some((name) => name?.startsWith("MCP:"))).toBe(false);
    expect(
      prepared.find((record) => record.toolName === "build_context_bundle")?.conversationId,
    ).toBe("c330b920");
    expect(prepared.some((record) => (record.conversationId || "unknown") === "unknown")).toBe(
      false,
    );

    const summary = summarize(records);
    expect(summary.byConversation.has("unknown")).toBe(false);
    const conv = summary.byConversation.get("c330b920");
    expect(conv?.toolBreakdown["get_dto"]).toBe(1);
    expect(conv?.toolBreakdown["MCP:get_dto"]).toBeUndefined();
    expect(conv?.toolBreakdown["build_context_bundle"]).toBe(1);
    expect(conv?.bundleUsed).toBe(true);
    expect(conv?.bundleFileCount).toBe(12);
  });

  it("keeps distinct calls of the same tool that are not in the same window", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:05:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "get_dto",
      },
    ]);
    expect(summary.byConversation.get("c1")?.toolBreakdown["get_dto"]).toBe(2);
  });

  it("attributes a server event that falls just before the conversation span", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "mcp",
        toolName: "build_context_bundle",
        fileCount: 4,
        files: ["a.ts"],
        tokenEstimate: 20,
      },
      {
        timestamp: "2026-12-16T10:00:30.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
      },
      {
        timestamp: "2026-12-16T10:01:00.000Z",
        event: "stop",
        conversationId: "c1",
      },
    ]);
    expect(summary.byConversation.get("c1")?.bundleUsed).toBe(true);
    expect(summary.byConversation.get("c1")?.bundleFileCount).toBe(4);
    expect(summary.byConversation.has("unknown")).toBe(false);
  });

  it("flags unchanged re-reads and reads that miss the bundle", () => {
    const reads = Array.from({ length: 3 }, (_, index) => ({
      timestamp: `2026-12-16T10:00:${String(index).padStart(2, "0")}.000Z`,
      event: "postToolUse",
      conversationId: "c1",
      toolName: "Read",
      filePath: "domain/widgets/widgets.service.ts",
    }));
    const outside = Array.from({ length: 8 }, (_, index) => ({
      timestamp: `2026-12-16T10:01:${String(index).padStart(2, "0")}.000Z`,
      event: "postToolUse",
      conversationId: "c1",
      toolName: "Read",
      filePath: `notes/other-${index}.ts`,
    }));
    const summary = summarize([
      {
        timestamp: "2026-12-16T09:59:00.000Z",
        event: "mcp",
        conversationId: "c1",
        toolName: "build_context_bundle",
        fileCount: 2,
        tokenEstimate: 100,
        files: ["domain/widgets/widgets.service.ts", "packages/shared/src/widget.ts"],
      },
      ...reads,
      ...outside,
    ]);
    expect(summary.warnings.some((warning) => warning.includes("re-read unchanged"))).toBe(true);
    expect(summary.warnings.some((warning) => warning.includes("outside the bundle"))).toBe(true);
  });

  it("does not flag a file that was written before the third read", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "a.ts",
      },
      {
        timestamp: "2026-12-16T10:00:01.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath: "a.ts",
      },
      {
        timestamp: "2026-12-16T10:00:02.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "a.ts",
      },
      {
        timestamp: "2026-12-16T10:00:03.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "a.ts",
      },
    ]);
    expect(summary.warnings.some((warning) => warning.includes("re-read unchanged"))).toBe(false);
  });

  it("flags a file written more than twice", () => {
    const writes = [0, 1, 2].map((index) => ({
      timestamp: `2026-12-16T10:02:0${index}.000Z`,
      event: "postToolUse",
      conversationId: "c1",
      toolName: "StrReplace",
      filePath: "domain/widgets/widgets.service.ts",
    }));
    const flagged = summarize(writes);
    expect(
      flagged.warnings.some((warning) => warning.includes("rewrote files more than twice")),
    ).toBe(true);
    const twice = summarize(writes.slice(0, 2));
    expect(twice.warnings.some((warning) => warning.includes("rewrote files"))).toBe(false);
  });

  it("counts guard block and warning reasons", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "guard",
        conversationId: "c1",
        guardLevel: "block",
        guardReason: "repeated-file-read",
      },
      {
        timestamp: "2026-12-16T10:00:01.000Z",
        event: "guard",
        conversationId: "c1",
        guardLevel: "block",
        guardReason: "repeated-file-read",
      },
      {
        timestamp: "2026-12-16T10:00:02.000Z",
        event: "guard",
        conversationId: "c1",
        guardLevel: "block",
        guardDetector: "terminal_polling",
      },
      {
        timestamp: "2026-12-16T10:00:03.000Z",
        event: "guard",
        conversationId: "c1",
        guardLevel: "warn",
        guardReason: "grep-budget",
      },
      {
        timestamp: "2026-12-16T10:00:04.000Z",
        event: "guard",
        conversationId: "c1",
        guardLevel: "ok",
        guardReason: "session_end",
      },
    ]);
    const conv = summary.byConversation.get("c1");
    expect(conv?.guardBlocks).toBe(3);
    expect(conv?.guardWarns).toBe(1);
    expect(conv?.guardBlockReasons["repeated-file-read"]).toBe(2);
    expect(conv?.guardBlockReasons["terminal_polling"]).toBe(1);
    expect(summary.guardWarnReasons["grep-budget"]).toBe(1);
    expect(summary.guardBlockReasons["session_end"]).toBeUndefined();
  });

  it("counts an MCP hook pair once and spaces the read summary", () => {
    const records = [
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "afterMCPExecution",
        conversationId: "c1",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:00.400Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "MCP:get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:01.000Z",
        event: "mcp",
        conversationId: "c1",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:20.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "domain/widgets/widgets.service.ts",
      },
      {
        timestamp: "2026-12-16T10:00:21.000Z",
        event: "mcp",
        conversationId: "c1",
        toolName: "build_context_bundle",
        fileCount: 12,
        tokenEstimate: 6829,
        files: ["domain/widgets/widgets.service.ts"],
      },
    ];
    const summary = summarize(records);
    const conv = summary.byConversation.get("c1");
    expect(conv?.toolBreakdown["get_dto"]).toBe(1);
    expect(conv?.toolBreakdown["MCP:get_dto"]).toBeUndefined();
    expect(summary.totalToolCalls).toBe(3);
    expect(formatConversationDetail(conv!)).toContain("tok)  Reads:");
    expect(formatConversationDetail(conv!)).not.toContain("tok)Reads:");
  });

  it("keeps two plain calls of the same tool a few seconds apart", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:04.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "get_dto",
      },
    ]);
    expect(summary.byConversation.get("c1")?.toolBreakdown["get_dto"]).toBe(2);
  });

  it("attributes untagged server events to the nearest active conversation", () => {
    const reads = Array.from({ length: 11 }, (_, index) => ({
      timestamp: `2026-12-16T10:01:${String(index).padStart(2, "0")}.000Z`,
      event: "postToolUse",
      conversationId: "14be3a28",
      toolName: "Read",
      filePath: index === 0 ? "src/item.ts" : `src/other-${index}.ts`,
    }));
    const records = [
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "earlier",
        toolName: "Read",
        filePath: "src/old.ts",
      },
      {
        timestamp: "2026-12-16T10:00:20.000Z",
        event: "stop",
        conversationId: "earlier",
      },
      {
        timestamp: "2026-12-16T10:00:45.000Z",
        event: "mcp",
        conversationId: "unknown",
        toolName: "build_context_bundle",
        fileCount: 6,
        tokenEstimate: 900,
        files: ["src/item.ts"],
      },
      {
        timestamp: "2026-12-16T10:00:46.000Z",
        event: "mcp",
        toolName: "get_dto",
      },
      {
        timestamp: "2026-12-16T10:00:47.000Z",
        event: "mcp",
        toolName: "get_provider",
      },
      {
        timestamp: "2026-12-16T10:00:48.000Z",
        event: "mcp",
        toolName: "get_route",
      },
      {
        timestamp: "2026-12-16T10:00:50.000Z",
        event: "postToolUse",
        conversationId: "14be3a28",
        toolName: "Read",
        filePath: "src/item.ts",
      },
      ...reads,
      {
        timestamp: "2026-12-16T10:02:00.000Z",
        event: "stop",
        conversationId: "14be3a28",
      },
    ];

    const prepared = prepareUsageRecords(records);
    const serverEvents = prepared.filter((record) => record.event === "mcp");
    expect(serverEvents.every((record) => record.conversationId === "14be3a28")).toBe(true);
    expect(prepared.some((record) => (record.conversationId || "unknown") === "unknown")).toBe(
      false,
    );

    const summary = summarize(records);
    const conv = summary.byConversation.get("14be3a28");
    expect(summary.byConversation.has("unknown")).toBe(false);
    expect(conv?.bundleUsed).toBe(true);
    expect(conv?.bundleFileCount).toBe(6);
    expect(conv?.bundleTokenEstimate).toBe(900);
    expect(conv?.bundleFiles.has("src/item.ts")).toBe(true);
    expect(conv?.readsInBundle).toBeGreaterThan(0);
    expect(formatConversationDetail(conv!)).toContain("Bundle: YES (6 files, ~900tok)");
    expect(formatConversationDetail(conv!)).toContain("Reads:");
    expect(
      summary.warnings.some(
        (warning) => warning.includes("14be3a28") && warning.includes("did NOT use"),
      ),
    ).toBe(false);
  });

  it("keeps one count when an untagged server event matches a hook", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "other",
        toolName: "Read",
        filePath: "src/other.ts",
      },
      {
        timestamp: "2026-12-16T10:00:30.000Z",
        event: "beforeMCPExecution",
        conversationId: "14be3a28",
        toolName: "build_context_bundle",
      },
      {
        timestamp: "2026-12-16T10:00:30.200Z",
        event: "afterMCPExecution",
        conversationId: "14be3a28",
        toolName: "build_context_bundle",
      },
      {
        timestamp: "2026-12-16T10:00:30.400Z",
        event: "postToolUse",
        conversationId: "14be3a28",
        toolName: "MCP:build_context_bundle",
      },
      {
        timestamp: "2026-12-16T10:00:30.600Z",
        event: "mcp",
        toolName: "build_context_bundle",
        fileCount: 3,
        tokenEstimate: 400,
        files: ["src/item.ts"],
      },
      {
        timestamp: "2026-12-16T10:00:40.000Z",
        event: "postToolUse",
        conversationId: "14be3a28",
        toolName: "Read",
        filePath: "src/item.ts",
      },
    ]);
    const conv = summary.byConversation.get("14be3a28");
    expect(conv?.toolBreakdown["build_context_bundle"]).toBe(1);
    expect(conv?.toolBreakdown["MCP:build_context_bundle"]).toBeUndefined();
    expect(conv?.bundleFileCount).toBe(3);
    expect(conv?.bundleTokenEstimate).toBe(400);
    expect(summary.byConversation.get("other")?.bundleUsed).toBe(false);
    expect(summary.totalToolCalls).toBe(3);
  });

  it("leaves a server event unknown when no conversation is close", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "src/item.ts",
      },
      {
        timestamp: "2026-12-16T10:00:10.000Z",
        event: "stop",
        conversationId: "c1",
      },
      {
        timestamp: "2026-12-16T10:05:00.000Z",
        event: "mcp",
        toolName: "build_context_bundle",
        fileCount: 1,
        tokenEstimate: 10,
        files: ["src/item.ts"],
      },
    ]);
    expect(summary.byConversation.get("unknown")?.bundleUsed).toBe(true);
    expect(summary.byConversation.get("c1")?.bundleUsed).toBeFalsy();
  });

  it("drops a Read that Cursor emits just before a Write on the same file", () => {
    const filePath = "domain/widgets/widgets.service.ts";
    const records = [
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "mcp",
        conversationId: "c1",
        toolName: "build_context_bundle",
        fileCount: 1,
        tokenEstimate: 100,
        files: [filePath],
      },
      {
        timestamp: "2026-12-16T10:00:01.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:01.120Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:02.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "domain/widgets/other.ts",
      },
      {
        timestamp: "2026-12-16T10:00:03.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:03.800Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:05.000Z",
        event: "postToolUse",
        conversationId: "other",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:05.100Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
    ];
    expect(editPairedReads(records).size).toBe(2);
    const summary = summarize(records);
    const conv = summary.byConversation.get("c1")!;
    expect(conv.toolBreakdown["Read"]).toBe(1);
    expect(conv.toolBreakdown["Write"]).toBe(3);
    expect(conv.fileReadCounts[filePath]).toBeUndefined();
    expect(conv.readsInBundle).toBe(0);
    expect(conv.readsOutBundle).toBe(1);
    expect(conv.maxUnchangedReads[filePath] || 0).toBeLessThan(3);
    expect(summary.warnings.some((warning) => warning.includes("re-read unchanged"))).toBe(false);
    const detail = formatConversationDetail(conv);
    expect(detail).toContain("Reads: 0in/1out");
  });

  it("pairs a Read and Write up to 3s unless another tool touches that file", () => {
    const filePath = "src/item.ts";
    const slow = editPairedReads([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:01.600Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Grep",
        filePath: "src/other.ts",
      },
      {
        timestamp: "2026-12-16T10:00:01.700Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
    ]);
    expect(slow.size).toBe(1);
    const blocked = editPairedReads([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:00.400Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Grep",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:00.800Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
    ]);
    expect(blocked.size).toBe(0);
    const late = editPairedReads([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath,
      },
      {
        timestamp: "2026-12-16T10:00:03.100Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Write",
        filePath,
      },
    ]);
    expect(late.size).toBe(0);
  });
});

describe("stop token totals and bundle waste flag", () => {
  it("sums tokens across stop events and ignores other events", () => {
    const summary = summarize([
      {
        timestamp: "2026-12-16T10:00:00.000Z",
        event: "stop",
        conversationId: "c1",
        status: "completed",
        inputTokens: 1000,
        outputTokens: 100,
        cacheReadTokens: 400,
      },
      {
        timestamp: "2026-12-16T10:05:00.000Z",
        event: "postToolUse",
        conversationId: "c1",
        toolName: "Read",
        filePath: "src/item.ts",
        inputTokens: 9000,
        outputTokens: 900,
        cacheReadTokens: 900,
      },
      {
        timestamp: "2026-12-16T10:10:00.000Z",
        event: "stop",
        conversationId: "c1",
        status: "completed",
        inputTokens: 500,
        outputTokens: 50,
        cacheReadTokens: 200,
      },
    ]);
    const conv = summary.byConversation.get("c1")!;
    expect(conv.inputTokens).toBe(1500);
    expect(conv.outputTokens).toBe(150);
    expect(conv.cacheReadTokens).toBe(600);
    expect(summary.totalInputTokens).toBe(1500);
    expect(summary.totalOutputTokens).toBe(150);
    expect(summary.totalCacheReadTokens).toBe(600);
  });

  it("warns about a missing bundle only when the repo configures that MCP server", () => {
    const reads = Array.from({ length: 11 }, (_, index) => ({
      timestamp: `2026-12-16T10:00:${String(index).padStart(2, "0")}.000Z`,
      event: "postToolUse",
      conversationId: "c1",
      toolName: "Read",
      filePath: `src/file-${index}.ts`,
    }));
    const quiet = summarize(reads);
    expect(quiet.warnings.some((warning) => warning.includes("did NOT use"))).toBe(false);
    const loud = summarize(reads, { bundleExpected: true });
    expect(loud.warnings.some((warning) => warning.includes("did NOT use"))).toBe(true);

    const root = makeTestDir("ck-mcp-flag-");
    expect(mcpBundleConfigured(root)).toBe(false);
    fs.mkdirSync(path.join(root, ".cursor"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".cursor", "mcp.json"),
      JSON.stringify({
        mcpServers: { other: { command: "npx", args: ["-y", "some-other-server"] } },
      }),
    );
    expect(mcpBundleConfigured(root)).toBe(false);
    fs.writeFileSync(
      path.join(root, ".cursor", "mcp.json"),
      JSON.stringify({
        mcpServers: { kit: { command: "npx", args: ["-y", "@example/context-kit", "mcp"] } },
      }),
    );
    expect(mcpBundleConfigured(root)).toBe(true);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
