import { formatConversationDetail, prepareUsageRecords, summarize } from "../token-report";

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
});
