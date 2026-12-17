/* eslint-disable @typescript-eslint/no-require-imports */
import {
  loadConfig,
  type GuardConfig,
  type SessionState,
  type RepeatedToolCallsConfig,
  type RecentCall,
  checkRepeatedToolCalls,
  checkSessionBudget,
  checkShellFailure,
  checkLargeOutput,
  checkContextGrowth,
  handlePreToolUse,
  handlePostToolUse,
  handleAfterShellExecution,
  handlePreCompact,
  handleStop,
  isReadOnlyTool,
  hashOutput,
  recordCallOutcome,
  recordShellOutcome,
  countStaleRepeats,
  unwrapShellToolOutput,
  extractOutput,
  resolveProjectFromHookPayload,
  checkBundleFirst,
  checkExplorationBudget,
  checkTerminalPolling,
  isTerminalPollPath,
  noteFileModified,
  terminalOutputFinished,
  readRangeKey,
  toolFingerprint,
} from "../guard";
import * as fs from "fs";
import * as path from "path";
import { makeTestDir } from "./tmp-dir";
import { tokenUsagePath } from "../project";

const DEFAULT_RTC: RepeatedToolCallsConfig = {
  enabled: true,
  windowSize: 8,
  warnAfter: 3,
  blockAfter: 5,
  ignoreTools: ["Read", "read_file", "Grep", "Glob", "AwaitShell", "GetDynamicTools"],
  ignoreToolPatterns: [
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
  ],
};

function freshConfig(): GuardConfig {
  return {
    enabled: true,
    repeatedToolCalls: { ...DEFAULT_RTC },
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
  };
}

function freshState(overrides?: Partial<SessionState>): SessionState {
  return {
    conversationId: "test-conv-001",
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
    ...overrides,
  };
}

describe("isReadOnlyTool", () => {
  it("matches exact tool names case-insensitively", () => {
    expect(isReadOnlyTool("Read", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
    expect(
      isReadOnlyTool("AwaitShell", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(isReadOnlyTool("Glob", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
  });

  it("matches patterns", () => {
    expect(
      isReadOnlyTool("get_schema", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("list_files", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
  });

  it("does not match write tools", () => {
    expect(isReadOnlyTool("Shell", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
    expect(isReadOnlyTool("Write", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
  });
});

describe("hashOutput", () => {
  it("produces consistent hashes", () => {
    expect(hashOutput("hello")).toBe(hashOutput("hello"));
    expect(hashOutput("hello")).not.toBe(hashOutput("world"));
  });
});

describe("unwrapShellToolOutput", () => {
  it("extracts output from Shell JSON wrapper", () => {
    const wrapped = JSON.stringify({ output: "test\n", exitCode: 0 });
    expect(unwrapShellToolOutput(wrapped)).toBe("test\n");
  });

  it("returns null for non-JSON strings", () => {
    expect(unwrapShellToolOutput("plain text")).toBeNull();
  });

  it("returns null for JSON without output field", () => {
    expect(unwrapShellToolOutput(JSON.stringify({ foo: "bar" }))).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(unwrapShellToolOutput("")).toBeNull();
  });
});

describe("extractOutput", () => {
  it("prefers raw output field (afterShellExecution)", () => {
    expect(extractOutput({ output: "raw", tool_output: '{"output":"wrapped"}' })).toBe("raw");
  });

  it("unwraps Shell tool_output JSON", () => {
    const r = extractOutput({ tool_output: '{"output":"test\\n","exitCode":0}' });
    expect(r).toBe("test\n");
  });

  it("falls back to raw tool_output if not Shell JSON", () => {
    expect(extractOutput({ tool_output: "plain result" })).toBe("plain result");
  });

  it("falls back to error_message", () => {
    expect(extractOutput({ error_message: "boom" })).toBe("boom");
  });
});

describe("hash consistency: afterShellExecution vs postToolUse", () => {
  it("produces the same hash for the same Shell output regardless of event", () => {
    const rawOutput = "test\n";
    const shellJson = JSON.stringify({ output: rawOutput, exitCode: 0 });

    const afterShellResult = extractOutput({ output: rawOutput });
    const postToolResult = extractOutput({ tool_output: shellJson });

    expect(afterShellResult).toBe(postToolResult);
    expect(hashOutput(afterShellResult)).toBe(hashOutput(postToolResult));
  });

  it("produces the same hash for different exitCodes with same output", () => {
    const rawOutput = "1797357759924510000\n";
    const json0 = JSON.stringify({ output: rawOutput, exitCode: 0 });
    const json1 = JSON.stringify({ output: rawOutput, exitCode: 1 });

    expect(hashOutput(extractOutput({ tool_output: json0 }))).toBe(
      hashOutput(extractOutput({ tool_output: json1 })),
    );
    expect(hashOutput(extractOutput({ output: rawOutput }))).toBe(
      hashOutput(extractOutput({ tool_output: json0 })),
    );
  });
});

describe("loadConfig", () => {
  it("returns defaults for missing file", () => {
    const cfg = loadConfig("/nonexistent/guard-config.json");
    expect(cfg.enabled).toBe(true);
    expect(cfg.repeatedToolCalls.ignoreTools).toContain("Read");
  });

  it("loads the actual config file", () => {
    const cfgPath = path.join(__dirname, "..", "..", "guard-config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = loadConfig(cfgPath);
      expect(cfg.enabled).toBe(true);
      expect(cfg.repeatedToolCalls.ignoreTools).toContain("Read");
    }
  });
});

describe("countStaleRepeats", () => {
  it("counts confirmed-identical-hash entries", () => {
    const h = hashOutput("same");
    const calls: RecentCall[] = [
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: h },
    ];
    const r = countStaleRepeats("A", calls, 8);
    expect(r.confirmedStale).toBe(3);
    expect(r.totalMatches).toBe(3);
  });

  it("resets count when a different hash appears", () => {
    const h1 = hashOutput("v1");
    const h2 = hashOutput("v2");
    const calls: RecentCall[] = [
      { fingerprint: "A", resultHash: h1 },
      { fingerprint: "A", resultHash: h1 },
      { fingerprint: "A", resultHash: h2 },
      { fingerprint: "A", resultHash: h2 },
    ];
    const r = countStaleRepeats("A", calls, 8);
    expect(r.confirmedStale).toBe(2);
  });

  it("does NOT count null-hash calls as confirmedStale when no resolved hash exists", () => {
    const calls: RecentCall[] = [
      { fingerprint: "A", resultHash: null },
      { fingerprint: "A", resultHash: null },
      { fingerprint: "A", resultHash: null },
      { fingerprint: "A", resultHash: null },
      { fingerprint: "A", resultHash: null },
    ];
    const r = countStaleRepeats("A", calls, 8);
    expect(r.confirmedStale).toBe(0);
    expect(r.totalMatches).toBe(5);
  });

  it("counts null-hash calls as confirmedStale when a resolved hash exists", () => {
    const h = hashOutput("x");
    const calls: RecentCall[] = [
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: null },
    ];
    const r = countStaleRepeats("A", calls, 8);
    expect(r.confirmedStale).toBe(2);
    expect(r.totalMatches).toBe(2);
  });
});

describe("checkRepeatedToolCalls", () => {
  it("returns ok when no repeats", () => {
    const cfg = freshConfig();
    const state = freshState();
    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "ls" },
    });
    expect(result.level).toBe("ok");
  });

  it("warns after warnAfter identical calls (no outcomes = totalMatches warning)", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };
    for (let i = 0; i < 2; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("warn");
  });

  it("warns only once for the same repeated call", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };
    let warned = 0;
    for (let i = 0; i < 4; i++) {
      if (checkRepeatedToolCalls(cfg, state, input).level === "warn") warned++;
    }
    expect(warned).toBe(1);
  });

  it("does NOT block when results are all null (unknown outcome)", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "date +%s%N" } };
    for (let i = 0; i < 6; i++) {
      const r = checkRepeatedToolCalls(cfg, state, input);
      if (i >= 4) expect(r.level).not.toBe("block");
    }
  });

  it("blocks when results are confirmed identical", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm run broken" } };

    for (let i = 0; i < 4; i++) {
      checkRepeatedToolCalls(cfg, state, input);
      recordCallOutcome(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run broken" },
        tool_output: "Error: script not found",
      });
    }
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("block");
  });

  it("does NOT block when results differ between runs", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "date +%s%N" } };

    for (let i = 0; i < 6; i++) {
      checkRepeatedToolCalls(cfg, state, input);
      recordCallOutcome(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "date +%s%N" },
        tool_output: `179735775${9000000 + i}`,
      });
    }
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("ok");
  });

  it("does NOT block read-only tools even after many repeats", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/same/file.ts" } };
    for (let i = 0; i < 10; i++) {
      expect(checkRepeatedToolCalls(cfg, state, input).level).not.toBe("block");
    }
  });

  it("polling AwaitShell 6x never blocks", () => {
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "AwaitShell", tool_input: { command: "npm test" } };
    for (let i = 0; i < 6; i++) {
      expect(checkRepeatedToolCalls(cfg, state, input).level).not.toBe("block");
    }
  });

  it("does not warn when sequential edits to one file differ", () => {
    const cfg = freshConfig();
    const state = freshState();
    const filePath = "/repo/domain/widgets/widgets.service.ts";
    for (let i = 0; i < 5; i++) {
      const result = checkRepeatedToolCalls(cfg, state, {
        tool_name: "StrReplace",
        tool_input: { path: filePath, old_string: `before-${i}`, new_string: `after-${i}` },
      });
      expect(result.level).toBe("ok");
    }
    const same = {
      tool_name: "StrReplace",
      tool_input: { path: filePath, old_string: "same", new_string: "same" },
    };
    expect(toolFingerprint(same)).toBe(toolFingerprint(same));
    expect(
      toolFingerprint({
        tool_name: "StrReplace",
        tool_input: { path: filePath, old_string: "same", new_string: "other" },
      }),
    ).not.toBe(toolFingerprint(same));
  });

  it("distinguishes different tool calls", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "ls" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "pwd" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "cat x" } });
    expect(
      checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "echo hi" } })
        .level,
    ).toBe("ok");
  });

  it("respects disabled flag", () => {
    const cfg = freshConfig();
    cfg.repeatedToolCalls = { ...DEFAULT_RTC, enabled: false, warnAfter: 1, blockAfter: 2 };
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };
    for (let i = 0; i < 10; i++) checkRepeatedToolCalls(cfg, state, input);
    expect(checkRepeatedToolCalls(cfg, state, input).level).toBe("ok");
  });
});

describe("recordCallOutcome", () => {
  it("fills in result hash on pending call", () => {
    const cfg = freshConfig();
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:ls", resultHash: null });
    recordCallOutcome(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "ls" },
      tool_output: "file1.ts",
    });
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });

  it("does not fill hash when output is empty", () => {
    const cfg = freshConfig();
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:ls", resultHash: null });
    recordCallOutcome(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "ls" },
      tool_output: "",
    });
    expect(state.recentCalls[0].resultHash).toBeNull();
  });

  it("uses tool_use_id to match pending fingerprints", () => {
    const cfg = freshConfig();
    const state = freshState();
    state.pendingToolUseIds["use-123"] = "Shell:npm test";
    state.recentCalls.push({ fingerprint: "Shell:npm test", resultHash: null });
    recordCallOutcome(cfg, state, {
      tool_use_id: "use-123",
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      tool_output: "ok",
    });
    expect(state.pendingToolUseIds["use-123"]).toBeUndefined();
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });
});

describe("recordShellOutcome", () => {
  it("fills hash using shell fingerprint from command field", () => {
    const cfg = freshConfig();
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:date +%s%N", resultHash: null });
    recordShellOutcome(cfg, state, {
      command: "date +%s%N",
      output: "1797357759924510000",
    });
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });

  it("different outputs produce different hashes", () => {
    const cfg = freshConfig();
    const state = freshState();
    state.recentCalls.push(
      { fingerprint: "Shell:date +%s%N", resultHash: null },
      { fingerprint: "Shell:date +%s%N", resultHash: null },
    );
    recordShellOutcome(cfg, state, { command: "date +%s%N", output: "1797357759924510000" });
    recordShellOutcome(cfg, state, { command: "date +%s%N", output: "1797357760020163000" });
    expect(state.recentCalls[0].resultHash).not.toBe(state.recentCalls[1].resultHash);
  });
});

describe("checkSessionBudget", () => {
  it("ok under budget", () => {
    expect(checkSessionBudget(freshConfig(), freshState()).level).toBe("ok");
  });
  it("warns at threshold", () => {
    expect(checkSessionBudget(freshConfig(), freshState({ toolCallCount: 119 })).level).toBe(
      "warn",
    );
  });
  it("blocks at threshold", () => {
    expect(checkSessionBudget(freshConfig(), freshState({ toolCallCount: 249 })).level).toBe(
      "block",
    );
  });
  it("warns once, and still blocks on every later call", () => {
    const cfg = freshConfig();
    const state = freshState({ toolCallCount: 119 });
    expect(checkSessionBudget(cfg, state).level).toBe("warn");
    expect(checkSessionBudget(cfg, state).level).toBe("ok");
    const blocked = freshState({ toolCallCount: 249 });
    expect(checkSessionBudget(cfg, blocked).level).toBe("block");
    expect(checkSessionBudget(cfg, blocked).level).toBe("block");
  });
});

describe("checkShellFailure", () => {
  it("ok for non-shell", () => {
    expect(checkShellFailure(freshConfig(), freshState(), { tool_name: "Read" }).level).toBe("ok");
  });
  it("warns after threshold", () => {
    expect(
      checkShellFailure(freshConfig(), freshState({ consecutiveShellFailures: 2 }), {
        tool_name: "Shell",
        error_message: "err",
      }).level,
    ).toBe("warn");
  });
  it("blocks after threshold", () => {
    expect(
      checkShellFailure(freshConfig(), freshState({ consecutiveShellFailures: 5 }), {
        tool_name: "Shell",
        error_message: "err",
      }).level,
    ).toBe("block");
  });
  it("warns once and keeps blocking after the block threshold", () => {
    const cfg = freshConfig();
    const state = freshState({ consecutiveShellFailures: 2 });
    const input = { tool_name: "Shell", error_message: "err" };
    expect(checkShellFailure(cfg, state, input).level).toBe("warn");
    expect(checkShellFailure(cfg, state, input).level).toBe("ok");
    const blocking = freshState({ consecutiveShellFailures: 5 });
    expect(checkShellFailure(cfg, blocking, input).level).toBe("block");
    expect(checkShellFailure(cfg, blocking, input).level).toBe("block");
  });
});

describe("checkLargeOutput", () => {
  it("ok for small", () => {
    expect(checkLargeOutput(freshConfig(), freshState(), { tool_output: "small" }).level).toBe(
      "ok",
    );
  });
  it("warns for large", () => {
    expect(
      checkLargeOutput(freshConfig(), freshState(), { tool_output: "x".repeat(60000) }).level,
    ).toBe("warn");
  });
  it("warns once per size band", () => {
    const cfg = freshConfig();
    const state = freshState();
    expect(checkLargeOutput(cfg, state, { tool_output: "x".repeat(60000) }).level).toBe("warn");
    expect(checkLargeOutput(cfg, state, { tool_output: "x".repeat(60000) }).level).toBe("ok");
    expect(checkLargeOutput(cfg, state, { tool_output: "x".repeat(200000) }).level).toBe("warn");
    expect(checkLargeOutput(cfg, state, { tool_output: "x".repeat(200000) }).level).toBe("ok");
  });
});

describe("checkContextGrowth", () => {
  it("ok when low", () => {
    expect(
      checkContextGrowth(freshConfig(), freshState(), {
        context_usage_percent: 40,
        is_first_compaction: true,
      }).level,
    ).toBe("ok");
  });
  it("warns at threshold", () => {
    expect(
      checkContextGrowth(freshConfig(), freshState(), {
        context_usage_percent: 80,
        is_first_compaction: false,
      }).level,
    ).toBe("warn");
  });
  it("warns once per threshold", () => {
    const cfg = freshConfig();
    const state = freshState();
    const atWarn = { context_usage_percent: 80, is_first_compaction: true };
    expect(checkContextGrowth(cfg, state, atWarn).level).toBe("warn");
    expect(checkContextGrowth(cfg, state, atWarn).level).toBe("ok");
    expect(
      checkContextGrowth(cfg, state, { context_usage_percent: 95, is_first_compaction: true })
        .level,
    ).toBe("warn");
  });
});

describe("handlePreToolUse", () => {
  it("returns empty for normal calls", () => {
    const r = handlePreToolUse(freshConfig(), freshState(), {
      tool_name: "Shell",
      tool_input: { command: "ls" },
    });
    expect(r.permission).toBeUndefined();
  });
  it("denies when budget exceeded", () => {
    const r = handlePreToolUse(freshConfig(), freshState({ toolCallCount: 249 }), {
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      conversation_id: "t",
      model: "m",
    });
    expect(r.permission).toBe("deny");
  });
  it("warns on a Read after the unchanged-file threshold", () => {
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/same.ts" } };
    expect(handlePreToolUse(freshConfig(), state, input).permission).toBeUndefined();
    expect(handlePreToolUse(freshConfig(), state, input).permission).toBeUndefined();
    expect(handlePreToolUse(freshConfig(), state, input).permission).toBe("allow");
  });
});

describe("handlePostToolUse", () => {
  it("resets consecutive shell failures", () => {
    const state = freshState({ consecutiveShellFailures: 3 });
    state.recentCalls.push({ fingerprint: "Shell:ls", resultHash: null });
    handlePostToolUse(freshConfig(), state, { tool_name: "Shell", tool_output: "ok" });
    expect(state.consecutiveShellFailures).toBe(0);
  });
});

describe("handleAfterShellExecution", () => {
  it("records shell outcome from output field", () => {
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:date +%s%N", resultHash: null });
    handleAfterShellExecution(freshConfig(), state, {
      hook_event_name: "afterShellExecution",
      command: "date +%s%N",
      output: "1797357759924510000",
      duration: 50,
      conversation_id: "test",
    });
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });
});

describe("handlePreCompact", () => {
  it("returns user_message when high", () => {
    const r = handlePreCompact(freshConfig(), freshState(), {
      context_usage_percent: 85,
      is_first_compaction: false,
      conversation_id: "t",
    });
    expect(r.user_message).toBeTruthy();
  });
});

describe("handleStop", () => {
  it("returns empty", () => {
    const r = handleStop(freshConfig(), freshState({ toolCallCount: 42 }), {
      status: "completed",
      conversation_id: "t",
      model: "m",
    });
    expect(r).toEqual({});
  });
});

describe("end-to-end: test 2 reproduction (date +%s%N 6x with different outputs)", () => {
  it("does not block when afterShellExecution records different outputs", () => {
    const cfg = freshConfig();
    const state = freshState();
    const timestamps = [
      "1797357759924510000",
      "1797357760020163000",
      "1797357760115816000",
      "1797357760211469000",
      "1797357760307122000",
      "1797357760402775000",
    ];
    for (let i = 0; i < 6; i++) {
      const preResult = checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "date +%s%N" },
        tool_use_id: `use-${i}`,
      });
      expect(preResult.level).not.toBe("block");
      recordShellOutcome(cfg, state, {
        command: "date +%s%N",
        output: timestamps[i],
      });
    }
  });

  it("does not block even when postToolUse has empty tool_output (null hash)", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 6; i++) {
      const preResult = checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "date +%s%N" },
      });
      expect(preResult.level).not.toBe("block");
      recordCallOutcome(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "date +%s%N" },
        tool_output: "",
      });
    }
  });

  it("blocks echo test 6x with identical output (confirmed stale)", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 6; i++) {
      const preResult = checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "echo test" },
      });
      recordShellOutcome(cfg, state, { command: "echo test", output: "test\n" });
      if (i >= 4) expect(preResult.level).toBe("block");
    }
  });
});

describe("hash consistency: mixed event ordering with real Cursor payloads", () => {
  it("afterShellExecution then postToolUse: second event does not clobber first hash", () => {
    const cfg = freshConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "6d7e4438-cbc3-426b-9fa3-abc123",
    });

    recordShellOutcome(cfg, state, {
      command: "echo test",
      output: "test\n",
    });

    const hashAfterShell = state.recentCalls[0].resultHash;
    expect(hashAfterShell).not.toBeNull();

    recordCallOutcome(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "6d7e4438-cbc3-426b-9fa3-abc123",
      tool_output: '{"output":"test\\n","exitCode":0}',
    });

    expect(state.recentCalls[0].resultHash).toBe(hashAfterShell);
  });

  it("postToolUse then afterShellExecution: hashes are consistent", () => {
    const cfg = freshConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "aaa-111",
    });

    recordCallOutcome(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "aaa-111",
      tool_output: '{"output":"test\\n","exitCode":0}',
    });

    const hashFromPostTool = state.recentCalls[0].resultHash;
    expect(hashFromPostTool).not.toBeNull();

    recordShellOutcome(cfg, state, {
      command: "echo test",
      output: "test\n",
    });

    expect(state.recentCalls[0].resultHash).toBe(hashFromPostTool);
    expect(hashFromPostTool).toBe(hashOutput("test\n"));
  });

  it("mixed ordering across calls: identical output produces identical hashes", () => {
    const cfg = freshConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "call-1",
    });
    recordShellOutcome(cfg, state, { command: "echo test", output: "test\n" });
    recordCallOutcome(cfg, state, {
      tool_use_id: "call-1",
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_output: '{"output":"test\\n","exitCode":0}',
    });

    checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_use_id: "call-2",
    });
    recordCallOutcome(cfg, state, {
      tool_use_id: "call-2",
      tool_name: "Shell",
      tool_input: { command: "echo test" },
      tool_output: '{"output":"test\\n","exitCode":0}',
    });
    recordShellOutcome(cfg, state, { command: "echo test", output: "test\n" });

    expect(state.recentCalls[0].resultHash).toBe(state.recentCalls[1].resultHash);
  });
});

describe("end-to-end: false positive prevention", () => {
  it("does not block when polling AwaitShell", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "npm test" } });
    for (let i = 0; i < 6; i++) {
      expect(
        checkRepeatedToolCalls(cfg, state, {
          tool_name: "AwaitShell",
          tool_input: { command: "npm test" },
        }).level,
      ).not.toBe("block");
    }
  });

  it("does not block Grep used repeatedly", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 8; i++) {
      expect(
        checkRepeatedToolCalls(cfg, state, { tool_name: "Grep", tool_input: { pattern: "FAIL" } })
          .level,
      ).not.toBe("block");
    }
  });

  it("blocks Shell looping with same failing output", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 4; i++) {
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      });
      recordShellOutcome(cfg, state, { command: "npm run lint", output: "ESLint: 47 errors" });
    }
    expect(
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      }).level,
    ).toBe("block");
  });

  it("does NOT block Shell when output changes", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 6; i++) {
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      });
      recordShellOutcome(cfg, state, {
        command: "npm run lint",
        output: `ESLint: ${10 - i} errors`,
      });
    }
    expect(
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      }).level,
    ).toBe("ok");
  });
});

describe("resolveProjectFromHookPayload", () => {
  it("resolves from workspace_roots", () => {
    const root = resolveProjectFromHookPayload({
      workspace_roots: ["/agent/repos/syncora"],
      hook_event_name: "preToolUse",
    });
    expect(root).toBe("/agent/repos/syncora");
  });

  it("resolves from cwd when workspace_roots is absent", () => {
    const root = resolveProjectFromHookPayload({
      cwd: "/agent/repos/syncora/services/api",
      hook_event_name: "preToolUse",
    });
    expect(root).toBeTruthy();
  });

  it("returns null or string for empty payload", () => {
    const root = resolveProjectFromHookPayload({});
    expect(root === null || typeof root === "string").toBe(true);
  });

  it("picks first valid workspace_root when multiple provided", () => {
    const root = resolveProjectFromHookPayload({
      workspace_roots: ["/nonexistent/path", "/agent/repos/syncora"],
    });
    expect(root).toBe("/agent/repos/syncora");
  });

  it("keeps an MCP event on the workspace that has context-kit", () => {
    const unrelated = makeTestDir("ck-guard-unrelated-");
    const installed = makeTestDir("ck-guard-installed-");
    const originalEnv = process.env.CONTEXT_KIT_PROJECT_ROOT;
    delete process.env.CONTEXT_KIT_PROJECT_ROOT;
    try {
      fs.mkdirSync(path.join(installed, ".context-kit"), { recursive: true });
      fs.writeFileSync(path.join(installed, ".context-kit", "codebase-map.json"), "{}");
      const root = resolveProjectFromHookPayload({
        workspace_roots: [unrelated, installed],
        cwd: unrelated,
        file_path: null,
        hook_event_name: "beforeMCPExecution",
        conversation_id: "conv-mcp-" + Date.now(),
      });
      expect(root).toBe(path.resolve(installed));
      expect(fs.existsSync(path.join(unrelated, ".context-kit"))).toBe(false);
    } finally {
      if (originalEnv === undefined) delete process.env.CONTEXT_KIT_PROJECT_ROOT;
      else process.env.CONTEXT_KIT_PROJECT_ROOT = originalEnv;
      fs.rmSync(unrelated, { recursive: true, force: true });
      fs.rmSync(installed, { recursive: true, force: true });
    }
  });
});

describe("project resolution: multi-project concurrency", () => {
  it("loadState isolates state per conversation", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadState: ls } = require("../guard");
    const s1 = ls("conv-project-a");
    const s2 = ls("conv-project-b");
    s1.toolCallCount = 42;
    s2.toolCallCount = 7;
    expect(s1.toolCallCount).not.toBe(s2.toolCallCount);
  });
});

describe("checkBundleFirst", () => {
  it("returns ok when bundle has been served", () => {
    const cfg = freshConfig();
    const state = freshState({ bundleServed: true });
    expect(checkBundleFirst(cfg, state, { tool_name: "Read" }).level).toBe("ok");
  });

  it("allows first few reads without a bundle", () => {
    const cfg = freshConfig();
    const state = freshState();
    expect(checkBundleFirst(cfg, state, { tool_name: "Read" }).level).toBe("ok");
  });

  it("warns on Read after several reads without a bundle", () => {
    const cfg = freshConfig();
    const state = freshState({ readGrepCount: 3 });
    const r = checkBundleFirst(cfg, state, { tool_name: "Read" });
    expect(r.level).toBe("warn");
    expect(r.message).toContain("build_context_bundle");
  });

  it("marks bundleServed when MCP bundle tool is called directly", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkBundleFirst(cfg, state, { tool_name: "MCP:build_context_bundle" });
    expect(state.bundleServed).toBe(true);
  });

  it("marks bundleServed when bundle called via CallDynamicTool", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkBundleFirst(cfg, state, {
      tool_name: "CallDynamicTool",
      tool_input: {
        namespace: "user-context-kit",
        toolName: "build_context_bundle",
        arguments: { task: "add field", projectRoot: "/project" },
      },
    });
    expect(state.bundleServed).toBe(true);
  });

  it("does not count context-kit MCP tools as exploration", () => {
    const cfg = freshConfig();
    const state = freshState({ readGrepCount: 5 });
    const r = checkBundleFirst(cfg, state, {
      tool_name: "CallDynamicTool",
      tool_input: { namespace: "context-kit", toolName: "get_schema" },
    });
    expect(r.level).toBe("ok");
  });

  it("does not warn on Shell or Write even without bundle", () => {
    const cfg = freshConfig();
    const state = freshState({ readGrepCount: 10 });
    expect(checkBundleFirst(cfg, state, { tool_name: "Shell" }).level).toBe("ok");
    expect(checkBundleFirst(cfg, state, { tool_name: "Write" }).level).toBe("ok");
  });

  it("warns only once (not on every Read)", () => {
    const cfg = freshConfig();
    const state = freshState({ readGrepCount: 3 });
    const r1 = checkBundleFirst(cfg, state, { tool_name: "Read" });
    expect(r1.level).toBe("warn");
    const r2 = checkBundleFirst(cfg, state, { tool_name: "Read" });
    expect(r2.level).toBe("ok");
  });

  it("reads bundle marker from disk when no hook detected the call", () => {
    const cfg = freshConfig();
    const state = freshState();
    const tmpDir = require("os").tmpdir();
    const testRoot = require("path").join(tmpDir, "ck-marker-test-" + Date.now());
    const markerDir = require("path").join(testRoot, ".context-kit", "guard-state");
    require("fs").mkdirSync(markerDir, { recursive: true });
    const markerPath = require("path").join(markerDir, "bundle-served.json");
    require("fs").writeFileSync(
      markerPath,
      JSON.stringify({
        timestamp: new Date().toISOString(),
        task: "add field",
        files: ["services/api/src/domain/cases/cases.service.ts", "packages/shared/src/case.ts"],
        tokenEstimate: 5000,
      }),
    );

    const r = checkBundleFirst(
      cfg,
      state,
      { tool_name: "Read", tool_input: { path: "/a.ts" } },
      testRoot,
    );
    expect(state.bundleServed).toBe(true);
    expect(state.bundleFiles).toContain("services/api/src/domain/cases/cases.service.ts");
    expect(r.level).toBe("ok");

    require("fs").rmSync(testRoot, { recursive: true, force: true });
  });

  it("reads of bundle files skip exploration budget", () => {
    const cfg = freshConfig();
    const state = freshState({
      bundleServed: true,
      bundleFiles: ["services/api/src/domain/cases/cases.service.ts"],
      readGrepCount: 50,
    });
    const r = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/project/services/api/src/domain/cases/cases.service.ts" },
    });
    expect(r.level).toBe("ok");
  });
});

describe("checkExplorationBudget", () => {
  it("tracks read/grep count", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkExplorationBudget(cfg, state, { tool_name: "Read", tool_input: { path: "/a.ts" } });
    expect(state.readGrepCount).toBe(1);
  });

  it("warns on a repeated read and still allows it", () => {
    const cfg = freshConfig();
    const state = freshState({
      filesRead: { "/a.ts": 2 },
      fileReadAt: { "/a.ts": "2026-12-16T12:00:00.000Z" },
    });
    const r = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(r.level).toBe("warn");
    expect(r.message).toContain("/a.ts");
    expect(r.message).toContain("was already read");
    expect(r.message).toContain("2026-12-16T12:00:00.000Z");
    const allowed = handlePreToolUse(
      cfg,
      freshState({
        filesRead: { "/a.ts": 2 },
        fileReadAt: { "/a.ts": "2026-12-16T12:00:00.000Z" },
      }),
      {
        tool_name: "Read",
        tool_input: { path: "/a.ts" },
      },
    );
    expect(allowed.permission).toBe("allow");
  });

  it("blocks a repeated read only when blocking is configured", () => {
    const cfg = freshConfig();
    cfg.explorationBudget.blockRepeatedFileReads = 3;
    const state = freshState({
      filesRead: { "/a.ts": 2 },
      fileReadAt: { "/a.ts": "2026-12-16T12:00:00.000Z" },
    });
    const r = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(r.level).toBe("block");
    const denied = handlePreToolUse(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(denied.permission).toBe("deny");
  });

  it("records the block reason in the token log", () => {
    const cfg = freshConfig();
    cfg.explorationBudget.blockRepeatedFileReads = 3;
    const state = freshState({
      filesRead: { "/a.ts": 2 },
      fileReadAt: { "/a.ts": "2026-12-16T12:00:00.000Z" },
    });
    const root = makeTestDir("ck-guard-log-");
    handlePreToolUse(
      cfg,
      state,
      { tool_name: "Read", tool_input: { path: "/a.ts" }, conversation_id: state.conversationId },
      root,
    );
    const line = fs.readFileSync(tokenUsagePath(root), "utf-8").trim();
    const record = JSON.parse(line);
    expect(record.guardLevel).toBe("block");
    expect(record.guardReason).toBe("repeated-file-read");
    expect(record.guardMessage).toContain("has not changed");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("warns after warnAtReads when bundle was served", () => {
    const cfg = freshConfig();
    const state = freshState({ bundleServed: true, readGrepCount: 30 });
    const r = checkExplorationBudget(cfg, state, {
      tool_name: "Grep",
      tool_input: { pattern: "x" },
    });
    expect(r.level).toBe("warn");
  });

  it("does not count Shell calls", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkExplorationBudget(cfg, state, { tool_name: "Shell", tool_input: { command: "ls" } });
    expect(state.readGrepCount).toBe(0);
  });

  it("blocks every further read until the file changes", () => {
    const cfg = freshConfig();
    cfg.explorationBudget.blockRepeatedFileReads = 3;
    const state = freshState({ filesRead: { "/a.ts": 2 } });
    const r1 = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(r1.level).toBe("block");
    const r2 = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(r2.level).toBe("block");
  });

  it("excludes directory paths from re-read tracking", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 5; i++)
      checkExplorationBudget(cfg, state, { tool_name: "Read", tool_input: { path: "/project/" } });
    expect(state.filesRead["/project/"]).toBeUndefined();
  });

  it("warns once on the third unchanged read, including a bundle file", () => {
    const cfg = freshConfig();
    const state = freshState({
      bundleServed: true,
      bundleFiles: ["domain/widgets/widgets.service.ts"],
    });
    const input = {
      tool_name: "Read",
      tool_input: { path: "/repo/domain/widgets/widgets.service.ts" },
    };
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    const warned = checkExplorationBudget(cfg, state, input);
    expect(warned.level).toBe("warn");
    expect(warned.message).toContain("has not changed");
    expect(warned.message).toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    expect(state.readGrepCount).toBe(0);
  });

  it("warns once when Grep passes the configured count", () => {
    const cfg = freshConfig();
    cfg.explorationBudget.warnAtGreps = 2;
    const state = freshState({ bundleServed: true });
    const input = { tool_name: "Grep", tool_input: { pattern: "Widget" } };
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    const warned = checkExplorationBudget(cfg, state, input);
    expect(warned.level).toBe("warn");
    expect(warned.message).toContain("symbol index");
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
  });

  it("does not treat a different line range as the same read", () => {
    const cfg = freshConfig();
    const state = freshState();
    const filePath = "/repo/domain/widgets/widgets.service.ts";
    const read = (offset: number) =>
      checkExplorationBudget(cfg, state, {
        tool_name: "Read",
        tool_input: { path: filePath, offset, limit: 40 },
      });
    expect(read(1).level).toBe("ok");
    expect(read(41).level).toBe("ok");
    expect(read(81).level).toBe("ok");
    expect(read(121).level).toBe("ok");
    expect(read(161).level).toBe("ok");
    expect(readRangeKey(filePath, { offset: 1, limit: 40 })).toBe(`${filePath}#1-40`);
    expect(readRangeKey(filePath, { start_line: 1, end_line: 40 })).toBe(`${filePath}#1-40`);
    expect(
      readRangeKey(filePath, {
        start_line_one_indexed: 10,
        end_line_one_indexed_inclusive: 40,
      }),
    ).toBe(`${filePath}#10-40`);
    expect(read(1).level).toBe("ok");
    expect(read(1).level).toBe("warn");
    expect(read(41).level).toBe("ok");
    const cursor = checkExplorationBudget(cfg, state, {
      tool_name: "Read",
      tool_input: {
        target_file: "/repo/domain/widgets/other.ts",
        start_line_one_indexed: 3,
        end_line_one_indexed_inclusive: 9,
      },
    });
    expect(cursor.level).toBe("ok");
    expect(state.filesRead["/repo/domain/widgets/other.ts#3-9"]).toBe(1);
  });

  it("allows a re-read after the file is written", () => {
    const cfg = freshConfig();
    const state = freshState();
    const filePath = "/repo/domain/widgets/widgets.service.ts";
    const input = { tool_name: "Read", tool_input: { path: filePath } };
    checkExplorationBudget(cfg, state, input);
    checkExplorationBudget(cfg, state, input);
    noteFileModified(state, filePath);
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    expect(state.filesRead[filePath]).toBe(1);
  });

  it("resets the unchanged count when the file content changes", () => {
    const dir = makeTestDir("ck-reread-");
    const filePath = path.join(dir, "widget.ts");
    fs.writeFileSync(filePath, "export const value = 1;\n");
    const cfg = freshConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: filePath } };
    checkExplorationBudget(cfg, state, input);
    checkExplorationBudget(cfg, state, input);
    fs.writeFileSync(filePath, "export const value = 2;\n");
    const bumped = fs.statSync(filePath);
    fs.utimesSync(filePath, bumped.atime, new Date(Date.now() + 2000));
    expect(checkExplorationBudget(cfg, state, input).level).toBe("ok");
    expect(state.filesRead[filePath]).toBe(1);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("excludes terminal poll files from exploration count", () => {
    const cfg = freshConfig();
    const state = freshState();
    for (let i = 0; i < 20; i++)
      checkExplorationBudget(cfg, state, {
        tool_name: "Read",
        tool_input: { path: "/Users/me/.cursor/projects/proj/terminals/12345.txt" },
      });
    expect(state.readGrepCount).toBe(0);
  });
});

describe("isTerminalPollPath", () => {
  it("matches Cursor terminal file paths", () => {
    expect(isTerminalPollPath("/Users/me/.cursor/projects/syncora/terminals/885537.txt")).toBe(
      true,
    );
    expect(isTerminalPollPath("/home/user/.cursor/projects/p/terminals/1.txt")).toBe(true);
  });

  it("does not match regular files", () => {
    expect(isTerminalPollPath("/project/src/main.ts")).toBe(false);
    expect(isTerminalPollPath("/Users/me/.cursor/hooks.json")).toBe(false);
  });
});

describe("checkTerminalPolling", () => {
  it("returns ok for non-terminal reads", () => {
    const cfg = freshConfig();
    const state = freshState();
    expect(
      checkTerminalPolling(cfg, state, { tool_name: "Read", tool_input: { path: "/src/main.ts" } })
        .level,
    ).toBe("ok");
    expect(state.terminalPollCount).toBe(0);
  });

  it("counts terminal file reads", () => {
    const cfg = freshConfig();
    const state = freshState();
    checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: "/Users/me/.cursor/projects/p/terminals/1.txt" },
    });
    expect(state.terminalPollCount).toBe(1);
  });

  it("warns once after 10 polls", () => {
    const cfg = freshConfig();
    const state = freshState();
    const termPath = "/Users/me/.cursor/projects/p/terminals/885537.txt";
    for (let i = 0; i < 9; i++)
      checkTerminalPolling(cfg, state, { tool_name: "Read", tool_input: { path: termPath } });
    expect(state.terminalPollCount).toBe(9);

    const r = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(r.level).toBe("warn");
    expect(r.message).toContain("terminal");

    const r2 = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(r2.level).toBe("ok");
  });

  it("blocks every terminal read after the block threshold", () => {
    const cfg = freshConfig();
    const state = freshState();
    const termPath = "/Users/me/.cursor/projects/p/terminals/885537.txt";
    for (let i = 0; i < 14; i++)
      checkTerminalPolling(cfg, state, { tool_name: "Read", tool_input: { path: termPath } });
    const blocked = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(blocked.level).toBe("block");
    expect(blocked.message).toContain("AwaitShell");
    const again = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(again.level).toBe("block");
    const denied = handlePreToolUse(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(denied.permission).toBe("deny");
    expect(denied.agent_message).toContain("AwaitShell");
  });

  it("allows one read after the command has finished, even past the block threshold", () => {
    const cfg = freshConfig();
    const state = freshState();
    const dir = makeTestDir("ck-term-");
    const termPath = path.join(dir, ".cursor", "projects", "p", "terminals", "1.txt");
    fs.mkdirSync(path.dirname(termPath), { recursive: true });
    const running = [
      "---",
      "pid: 1",
      "cwd: /repo",
      "command: npm test",
      "status: running",
      "---",
      "still downloading",
      "",
    ].join("\n");
    fs.writeFileSync(termPath, running);
    for (let i = 0; i < 15; i++) {
      checkTerminalPolling(cfg, state, { tool_name: "Read", tool_input: { path: termPath } });
    }
    const blocked = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(blocked.level).toBe("block");
    expect(blocked.message).toContain("still running");
    expect(blocked.message).toContain("AwaitShell");

    fs.writeFileSync(
      termPath,
      running +
        "\nfailed\n---\nexit_code: 1\nelapsed_ms: 10\nended_at: 2026-12-16T00:00:00.000Z\n---\n",
    );
    const finished = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(finished.level).toBe("ok");
    const again = checkTerminalPolling(cfg, state, {
      tool_name: "Read",
      tool_input: { path: termPath },
    });
    expect(again.level).toBe("warn");
    expect(again.message).toContain("already read");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("treats exit_code and a finished status as completion", () => {
    expect(terminalOutputFinished("status: running\n")).toBe(false);
    expect(terminalOutputFinished("---\nstatus: succeeded\n---\n")).toBe(true);
    expect(terminalOutputFinished("log\n---\nexit_code: 1\n---\n")).toBe(true);
    expect(terminalOutputFinished("last_exit_code: 0\n")).toBe(true);
  });

  it("ignores Shell and Grep tools", () => {
    const cfg = freshConfig();
    const state = freshState();
    expect(checkTerminalPolling(cfg, state, { tool_name: "Shell" }).level).toBe("ok");
    expect(checkTerminalPolling(cfg, state, { tool_name: "Grep" }).level).toBe("ok");
    expect(state.terminalPollCount).toBe(0);
  });
});
