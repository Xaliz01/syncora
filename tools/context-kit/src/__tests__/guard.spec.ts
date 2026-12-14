import {
  loadConfig,
  type GuardConfig,
  type SessionState,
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
} from "../guard";
import * as fs from "fs";
import * as path from "path";

function freshState(overrides?: Partial<SessionState>): SessionState {
  return {
    conversationId: "test-conv-001",
    startedAt: new Date().toISOString(),
    toolCallCount: 0,
    recentToolFingerprints: [],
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
    repeatedToolCalls: { enabled: true, windowSize: 8, warnAfter: 3, blockAfter: 5 },
    repeatedShellFailures: { enabled: true, warnAfter: 3, blockAfter: 6 },
    contextGrowth: { enabled: true, warnAtPercent: 75, blockAtPercent: 92, maxCompactions: 4 },
    largeToolOutput: { enabled: true, warnAtChars: 50000, blockAtChars: 200000 },
    sessionBudget: { enabled: true, warnAtToolCalls: 80, blockAtToolCalls: 150 },
    ...overrides,
  };
}

describe("loadConfig", () => {
  it("returns defaults for missing file", () => {
    const cfg = loadConfig("/nonexistent/guard-config.json");
    expect(cfg.enabled).toBe(true);
    expect(cfg.repeatedToolCalls.warnAfter).toBe(3);
  });

  it("loads the actual config file", () => {
    const cfgPath = path.join(__dirname, "..", "..", "guard-config.json");
    if (fs.existsSync(cfgPath)) {
      const cfg = loadConfig(cfgPath);
      expect(cfg.enabled).toBe(true);
      expect(cfg.repeatedToolCalls.windowSize).toBe(8);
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

  it("warns after warnAfter identical calls", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };

    for (let i = 0; i < 2; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("warn");
    expect(result.detector).toBe("repeated_tool_calls");
  });

  it("blocks after blockAfter identical calls", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const input = { tool_name: "Read", tool_input: { path: "/same/file.ts" } };

    for (let i = 0; i < 4; i++) checkRepeatedToolCalls(cfg, state, input);
    const result = checkRepeatedToolCalls(cfg, state, input);
    expect(result.level).toBe("block");
  });

  it("distinguishes different tool calls", () => {
    const cfg = defaultConfig();
    const state = freshState();

    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "ls" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Shell", tool_input: { command: "pwd" } });
    checkRepeatedToolCalls(cfg, state, { tool_name: "Read", tool_input: { path: "/a.ts" } });
    const result = checkRepeatedToolCalls(cfg, state, {
      tool_name: "Shell",
      tool_input: { command: "cat x" },
    });
    expect(result.level).toBe("ok");
  });

  it("respects disabled flag", () => {
    const cfg = defaultConfig({
      repeatedToolCalls: { enabled: false, windowSize: 8, warnAfter: 1, blockAfter: 2 },
    });
    const state = freshState();
    const input = { tool_name: "Shell", tool_input: { command: "npm test" } };
    for (let i = 0; i < 10; i++) checkRepeatedToolCalls(cfg, state, input);
    expect(checkRepeatedToolCalls(cfg, state, input).level).toBe("ok");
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
    const bigOutput = "x".repeat(60000);
    const result = checkLargeOutput(cfg, state, { tool_output: bigOutput });
    expect(result.level).toBe("warn");
  });

  it("warns (not blocks) even for very large output via postToolUse", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const hugeOutput = "x".repeat(250000);
    const result = checkLargeOutput(cfg, state, { tool_output: hugeOutput });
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

  it("warns at blockAtPercent", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const result = checkContextGrowth(cfg, state, {
      context_usage_percent: 95,
      context_tokens: 121600,
      is_first_compaction: false,
    });
    expect(result.level).toBe("warn");
    expect(result.message).toContain("95%");
  });

  it("warns after too many compactions", () => {
    const cfg = defaultConfig();
    const state = freshState({ compactionCount: 4 });
    const result = checkContextGrowth(cfg, state, {
      context_usage_percent: 50,
      is_first_compaction: false,
    });
    expect(result.level).toBe("warn");
    expect(result.detector).toBe("context_growth");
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

  it("denies when blocked", () => {
    const cfg = defaultConfig();
    const state = freshState({ toolCallCount: 149 });

    const jsonlPath = path.join(__dirname, "..", "..", "output", "token-usage.jsonl");
    const existed = fs.existsSync(jsonlPath);
    const beforeSize = existed ? fs.statSync(jsonlPath).size : 0;

    const response = handlePreToolUse(cfg, state, {
      hook_event_name: "preToolUse",
      tool_name: "Shell",
      tool_input: { command: "npm test" },
      conversation_id: "test-conv-001",
      model: "test-model",
    });

    expect(response.permission).toBe("deny");
    expect(response.user_message).toBeTruthy();
    expect(response.agent_message).toBeTruthy();

    if (fs.existsSync(jsonlPath)) {
      const afterSize = fs.statSync(jsonlPath).size;
      expect(afterSize).toBeGreaterThan(beforeSize);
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

  it("returns additional_context for large output", () => {
    const cfg = defaultConfig();
    const state = freshState();
    const response = handlePostToolUse(cfg, state, {
      hook_event_name: "postToolUse",
      tool_name: "Shell",
      tool_output: "x".repeat(60000),
      conversation_id: "test-conv",
    });
    expect(response.additional_context).toBeTruthy();
  });
});

describe("handlePostToolUseFailure", () => {
  it("returns additional_context after repeated shell failures", () => {
    const cfg = defaultConfig();
    const state = freshState({ consecutiveShellFailures: 2 });
    const response = handlePostToolUseFailure(cfg, state, {
      hook_event_name: "postToolUseFailure",
      tool_name: "Shell",
      error_message: "command not found",
      conversation_id: "test-conv",
    });
    expect(response.additional_context).toBeTruthy();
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
