import {
  loadConfig,
  type GuardConfig,
  type SessionState,
  type RepeatedToolCallsConfig,
  checkRepeatedToolCalls,
  checkSessionBudget,
  checkShellFailure,
  checkLargeOutput,
  checkContextGrowth,
  handlePreToolUse,
  handlePostToolUse,
  handlePostToolUseFailure,
  handlePreCompact,
  handleStop,
  isReadOnlyTool,
  hashOutput,
  recordCallOutcome,
  countStaleRepeats,
} from "../guard";
import * as fs from "fs";
import * as path from "path";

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

function freshState(overrides?: Partial<SessionState>): SessionState {
  return {
    conversationId: "test-conv-001",
    startedAt: new Date().toISOString(),
    toolCallCount: 0,
    recentCalls: [],
    pendingToolUseIds: {},
    shellFailureCount: 0,
    consecutiveShellFailures: 0,
    compactionCount: 0,
    maxContextPercent: 0,
    maxContextTokens: 0,
    warnings: [],
    blocks: [],
    ...overrides,
  };
}

function defaultConfig(overrides?: Partial<GuardConfig>): GuardConfig {
  return {
    enabled: true,
    repeatedToolCalls: { ...DEFAULT_RTC },
    repeatedShellFailures: { enabled: true, warnAfter: 3, blockAfter: 6 },
    contextGrowth: { enabled: true, warnAtPercent: 75, blockAtPercent: 92, maxCompactions: 4 },
    largeToolOutput: { enabled: true, warnAtChars: 50000, blockAtChars: 200000 },
    sessionBudget: { enabled: true, warnAtToolCalls: 80, blockAtToolCalls: 150 },
    ...overrides,
  };
}

describe("isReadOnlyTool", () => {
  it("matches exact tool names case-insensitively", () => {
    expect(isReadOnlyTool("Read", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
    expect(isReadOnlyTool("read", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
    expect(isReadOnlyTool("Grep", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
    expect(
      isReadOnlyTool("AwaitShell", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(isReadOnlyTool("Glob", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      true,
    );
  });

  it("matches patterns case-insensitively", () => {
    expect(
      isReadOnlyTool("await_result", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("poll_status", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("sleep_ms", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("list_files", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("get_schema", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("check_status", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
    expect(
      isReadOnlyTool("ReadFile", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns),
    ).toBe(true);
  });

  it("does not match write tools", () => {
    expect(isReadOnlyTool("Shell", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
    expect(isReadOnlyTool("Write", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
    expect(isReadOnlyTool("Delete", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
    expect(isReadOnlyTool("Task", DEFAULT_RTC.ignoreTools, DEFAULT_RTC.ignoreToolPatterns)).toBe(
      false,
    );
  });
});

describe("hashOutput", () => {
  it("produces consistent hashes", () => {
    expect(hashOutput("hello")).toBe(hashOutput("hello"));
    expect(hashOutput("hello")).not.toBe(hashOutput("world"));
  });

  it("handles empty strings", () => {
    expect(hashOutput("")).toBe(hashOutput(""));
  });
});

describe("loadConfig", () => {
  it("returns defaults for missing file", () => {
    const cfg = loadConfig("/nonexistent/guard-config.json");
    expect(cfg.enabled).toBe(true);
    expect(cfg.repeatedToolCalls.warnAfter).toBe(3);
    expect(cfg.repeatedToolCalls.ignoreTools).toContain("Read");
    expect(cfg.repeatedToolCalls.ignoreToolPatterns).toContain("^await");
  });

  it("loads the actual config file", () => {
    const cfgPath = path.join(__dirname, "..", "..", "guard-config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = loadConfig(cfgPath);
      expect(cfg.enabled).toBe(true);
      expect(cfg.repeatedToolCalls.windowSize).toBe(8);
      expect(cfg.repeatedToolCalls.ignoreTools).toContain("Read");
    }
  });
});

describe("checkRepeatedToolCalls", () => {
  it("returns ok when no repeats", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "ls" },
    });
    expect(result.level).toBe("ok");
  });

  it("warns after warnAfter identical write-tool calls (no outcomes recorded)", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };

    for (let i = 0; i < 2; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("warn");
    expect(result.detector).toBe("repeated_tool_calls");
  });

  it("blocks after blockAfter identical write-tool calls (no outcomes recorded)", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };

    for (let i = 0; i < 4; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("block");
  });

  it("does NOT block read-only tools even after many repeats", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/same/file.ts" } };

    for (let i = 0; i < 10; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).not.toBe("block");
  });

  it("warns (but never blocks) for repeated read-only calls with no outcomes", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/same/file.ts" } };

    for (let i = 0; i < 7; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("warn");
  });

  it("polling the same command output 6 times does NOT block (AwaitShell is exempt)", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "AwaitShell", tool_input: { command: "npm test" } };

    for (let i = 0; i < 6; i++) {
      const r = checkRepeatedToolCalls(cfg, state, input);
      expect(r.level).not.toBe("block");
    }
  });

  it("reading the same file repeatedly does NOT block", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/project/src/main.ts" } };

    for (let i = 0; i < 8; i++) {
      const r = checkRepeatedToolCalls(cfg, state, input);
      expect(r.level).not.toBe("block");
    }
  });

  it("same failing shell command with same error 5 times DOES block", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm run broken" } };

    for (let i = 0; i < 4; i++) {
      checkRepeatedToolCalls(cfg, state, input);
      recordCallOutcome(state, {
        tool_name: "Shell",
        tool_input: { command: "npm run broken" },
        tool_output: "Error: script not found",
      });
    }
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("block");
  });

  it("same command with different outputs does NOT warn or block", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };

    for (let i = 0; i < 6; i++) {
      checkRepeatedToolCalls(cfg, state, input);
      recordCallOutcome(state, {
        tool_name: "Shell",
        tool_input: { command: "npm test" },
        tool_output: `Run ${i}: ${i % 2 === 0 ? "PASS" : "FAIL"} — ${Math.random()}`,
      });
    }
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("ok");
  });

  it("distinguishes different tool calls", () => {
    const cfg = defaultConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "ls" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "pwd" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "cat x" } });
    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "echo hi" },
    });
    expect(result.level).toBe("ok");
  });

  it("respects disabled flag", () => {
    const cfg = defaultConfig({
      repeatedToolCalls: { ...DEFAULT_RTC, enabled: false, warnAfter: 1, blockAfter: 2 },
    });
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };
    for (let i = 0; i < 10; i++) checkRepeatedToolCalls(cfg, state, input);
    expect(checkRepeatedToolCalls(cfg, state, input).level).toBe("ok");
  });

  it("matches ignoreToolPatterns case-insensitively", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "get_schema", tool_input: { name: "cases" } };

    for (let i = 0; i < 8; i++) {
      const r = checkRepeatedToolCalls(cfg, state, input);
      expect(r.level).not.toBe("block");
    }
  });

  it("custom ignoreTools list is respected", () => {
    const cfg = defaultConfig({
      repeatedToolCalls: { ...DEFAULT_RTC, ignoreTools: ["MyCustomTool"], ignoreToolPatterns: [] },
    });
    const state = freshState();
    const input = { tool_name: "MyCustomTool", tool_input: { x: 1 } };

    for (let i = 0; i < 8; i++) {
      const r = checkRepeatedToolCalls(cfg, state, input);
      expect(r.level).not.toBe("block");
    }
  });
});

describe("recordCallOutcome", () => {
  it("fills in the result hash on the most recent pending call", () => {
    const state = freshState();
    state.recentCalls.push(
      { fingerprint: "Shell:npm test", resultHash: null },
      { fingerprint: "Shell:npm test", resultHash: null },
    );
    recordCallOutcome(state, {
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      tool_output: "PASS",
    });
    expect(state.recentCalls[0].resultHash).toBeNull();
    expect(state.recentCalls[1].resultHash).not.toBeNull();
  });

  it("uses tool_use_id to match pending fingerprints", () => {
    const state = freshState();
    state.pendingToolUseIds["use-123"] = "Shell:npm test";
    state.recentCalls.push({ fingerprint: "Shell:npm test", resultHash: null });

    recordCallOutcome(state, {
      tool_use_id: "use-123",
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      tool_output: "ok",
    });

    expect(state.pendingToolUseIds["use-123"]).toBeUndefined();
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });
});

describe("countStaleRepeats", () => {
  it("counts consecutive identical-hash entries", () => {
    const h = hashOutput("same");
    const calls = [
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: h },
    ];
    expect(countStaleRepeats("A", calls, 8)).toBe(3);
  });

  it("resets count when a different hash appears", () => {
    const h1 = hashOutput("v1");
    const h2 = hashOutput("v2");
    const calls = [
      { fingerprint: "A", resultHash: h1 },
      { fingerprint: "A", resultHash: h1 },
      { fingerprint: "A", resultHash: h2 },
      { fingerprint: "A", resultHash: h2 },
    ];
    expect(countStaleRepeats("A", calls, 8)).toBe(2);
  });

  it("treats null hash as stale (conservative fallback)", () => {
    const h = hashOutput("x");
    const calls = [
      { fingerprint: "A", resultHash: h },
      { fingerprint: "A", resultHash: null },
    ];
    expect(countStaleRepeats("A", calls, 8)).toBe(2);
  });
});

describe("checkSessionBudget", () => {
  it("returns ok under budget", () => {
    const cfg = defaultConfig();
    const state = freshState();
    expect(checkSessionBudget(cfg, state).level).toBe("ok");
    expect(state.toolCallCount).toBe(1);
  });

  it("warns at warnAtToolCalls", () => {
    const cfg = defaultConfig();
    const state = freshState({ toolCallCount: 79 });
    const result = checkSessionBudget(cfg, state);
    expect(result.level).toBe("warn");
    expect(state.toolCallCount).toBe(80);
  });

  it("blocks at blockAtToolCalls", () => {
    const cfg = defaultConfig();
    const state = freshState({ toolCallCount: 149 });
    const result = checkSessionBudget(cfg, state);
    expect(result.level).toBe("block");
  });
});

describe("checkShellFailure", () => {
  it("returns ok for non-shell failures", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkShellFailure(cfg, state, {
      tool_name: "Read",
      error_message: "file not found",
    });
    expect(result.level).toBe("ok");
  });

  it("warns after warnAfter consecutive shell failures", () => {
    const cfg = defaultConfig();
    const state = freshState({ consecutiveShellFailures: 2 });
    const result = checkShellFailure(cfg, state, {
      tool_name: "Shell",
      error_message: "command not found",
    });
    expect(result.level).toBe("warn");
  });

  it("blocks after blockAfter consecutive shell failures", () => {
    const cfg = defaultConfig();
    const state = freshState({ consecutiveShellFailures: 5 });
    const result = checkShellFailure(cfg, state, {
      tool_name: "Shell",
      error_message: "permission denied",
    });
    expect(result.level).toBe("block");
  });
});

describe("checkLargeOutput", () => {
  it("returns ok for small output", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkLargeOutput(cfg, state, { tool_output: "small result" });
    expect(result.level).toBe("ok");
  });

  it("warns for large output", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkLargeOutput(cfg, state, { tool_output: "x".repeat(60000) });
    expect(result.level).toBe("warn");
  });
});

describe("checkContextGrowth", () => {
  it("returns ok when context is low", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkContextGrowth(cfg, state, {
      context_usage_percent: 40,
      context_tokens: 50000,
      context_window_size: 128000,
      is_first_compaction: true,
    });
    expect(result.level).toBe("ok");
  });

  it("warns at warnAtPercent", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkContextGrowth(cfg, state, {
      context_usage_percent: 80,
      context_tokens: 102400,
      is_first_compaction: false,
    });
    expect(result.level).toBe("warn");
  });

  it("warns after too many compactions", () => {
    const cfg = defaultConfig();
    const state = freshState({ compactionCount: 4 });
    const result = checkContextGrowth(cfg, state, {
      context_usage_percent: 50,
      is_first_compaction: false,
    });
    expect(result.level).toBe("warn");
  });
});

describe("handlePreToolUse", () => {
  it("returns empty for normal calls", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const response = handlePreToolUse(cfg, state, {
      hook_event_name: "preToolUse",
      tool_name: "Shell",
      tool_input: { command: "ls" },
      conversation_id: "conv-1",
    });
    expect(response.permission).toBeUndefined();
  });

  it("denies when budget is exceeded", () => {
    const cfg = defaultConfig();
    const state = freshState({ toolCallCount: 149 });

    const response = handlePreToolUse(cfg, state, {
      hook_event_name: "preToolUse",
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      conversation_id: "test-conv-001",
      model: "test-model",
    });

    expect(response.permission).toBe("deny");
    expect(response.user_message).toBeTruthy();
  });

  it("never denies a Read tool (read-only exempt from block)", () => {
    const cfg = defaultConfig();
    const state = freshState();

    for (let i = 0; i < 10; i++) {
      const response = handlePreToolUse(cfg, state, {
        hook_event_name: "preToolUse",
        tool_name: "Read",
        tool_input: { path: "/same/file.ts" },
        conversation_id: "test-conv",
        model: "test-model",
      });
      expect(response.permission).not.toBe("deny");
    }
  });
});

describe("handlePostToolUse", () => {
  it("resets consecutive shell failures on shell success", () => {
    const cfg = defaultConfig();
    const state = freshState({ consecutiveShellFailures: 3 });
    handlePostToolUse(cfg, state, {
      hook_event_name: "postToolUse",
      tool_name: "Shell",
      tool_output: "ok",
    });
    expect(state.consecutiveShellFailures).toBe(0);
  });

  it("records call outcome on matching pending entry", () => {
    const cfg = defaultConfig();
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:ls", resultHash: null });
    handlePostToolUse(cfg, state, {
      hook_event_name: "postToolUse",
      tool_name: "Shell",
      tool_input: { command: "ls" },
      tool_output: "file1.ts file2.ts",
    });
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });
});

describe("handlePostToolUseFailure", () => {
  it("records call outcome for failures", () => {
    const cfg = defaultConfig();
    const state = freshState();
    state.recentCalls.push({ fingerprint: "Shell:broken", resultHash: null });
    handlePostToolUseFailure(cfg, state, {
      hook_event_name: "postToolUseFailure",
      tool_name: "Shell",
      tool_input: { command: "broken" },
      error_message: "not found",
    });
    expect(state.recentCalls[0].resultHash).not.toBeNull();
  });
});

describe("handlePreCompact", () => {
  it("returns user_message when context is high", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const response = handlePreCompact(cfg, state, {
      hook_event_name: "preCompact",
      context_usage_percent: 85,
      context_tokens: 108800,
      is_first_compaction: false,
      conversation_id: "test-conv",
    });
    expect(response.user_message).toBeTruthy();
  });
});

describe("handleStop", () => {
  it("logs session end", () => {
    const cfg = defaultConfig();
    const state = freshState({ toolCallCount: 42, compactionCount: 2 });
    const response = handleStop(cfg, state, {
      hook_event_name: "stop",
      status: "completed",
      loop_count: 0,
      conversation_id: "test-conv",
      model: "test-model",
    });
    expect(response).toEqual({});
  });
});

describe("end-to-end: false positive prevention", () => {
  it("does not block when polling AwaitShell while npm test runs", () => {
    const cfg = defaultConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "npm test" },
    });

    for (let i = 0; i < 6; i++) {
      const result = checkRepeatedToolCalls(cfg, state, {
        tool_name: "AwaitShell",
        tool_input: { command: "npm test" },
      });
      expect(result.level).not.toBe("block");
    }
  });

  it("does not block Grep used to check test results repeatedly", () => {
    const cfg = defaultConfig();
    const state = freshState();

    for (let i = 0; i < 8; i++) {
      const result = checkRepeatedToolCalls(cfg, state, {
        tool_name: "Grep",
        tool_input: { pattern: "FAIL", path: "/project" },
      });
      expect(result.level).not.toBe("block");
    }
  });

  it("blocks Shell looping on the same command with the same failing output", () => {
    const cfg = defaultConfig();
    const state = freshState();

    for (let i = 0; i < 4; i++) {
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      });
      recordCallOutcome(state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
        tool_output: "ESLint: 47 errors",
      });
    }

    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "npm run lint" },
    });
    expect(result.level).toBe("block");
  });

  it("does NOT block Shell when output changes between runs", () => {
    const cfg = defaultConfig();
    const state = freshState();

    for (let i = 0; i < 6; i++) {
      checkRepeatedToolCalls(cfg, state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
      });
      recordCallOutcome(state, {
        tool_name: "Shell",
        tool_input: { command: "npm run lint" },
        tool_output: `ESLint: ${10 - i} errors`,
      });
    }

    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "npm run lint" },
    });
    expect(result.level).toBe("ok");
  });
});
