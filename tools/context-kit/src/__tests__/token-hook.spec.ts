import { buildRecord } from "../token-hook";

describe("token-hook buildRecord", () => {
  it("extracts preCompact fields correctly", () => {
    const input = {
      hook_event_name: "preCompact",
      conversation_id: "conv-123",
      model: "claude-sonnet-4-20250514",
      model_id: "claude-sonnet-4",
      context_tokens: 95000,
      context_window_size: 128000,
      context_usage_percent: 74,
      message_count: 32,
      messages_to_compact: 20,
      is_first_compaction: false,
    };
    const record = buildRecord(input);

    expect(record.event).toBe("preCompact");
    expect(record.conversationId).toBe("conv-123");
    expect(record.model).toBe("claude-sonnet-4-20250514");
    expect(record.contextTokens).toBe(95000);
    expect(record.contextWindowSize).toBe(128000);
    expect(record.contextUsagePercent).toBe(74);
    expect(record.messageCount).toBe(32);
    expect(record.timestamp).toBeTruthy();
  });

  it("extracts stop fields correctly", () => {
    const input = {
      hook_event_name: "stop",
      conversation_id: "conv-456",
      model: "gpt-4o",
      status: "completed",
      loop_count: 2,
    };
    const record = buildRecord(input);

    expect(record.event).toBe("stop");
    expect(record.status).toBe("completed");
    expect(record.loopCount).toBe(2);
  });

  it("extracts input_tokens, output_tokens, cache_read_tokens from stop payload", () => {
    const input = {
      hook_event_name: "stop",
      conversation_id: "conv-real",
      model: "claude-sonnet-4-20250514",
      status: "completed",
      loop_count: 0,
      input_tokens: 924961,
      output_tokens: 45230,
      cache_read_tokens: 712000,
    };
    const record = buildRecord(input);

    expect(record.inputTokens).toBe(924961);
    expect(record.outputTokens).toBe(45230);
    expect(record.cacheReadTokens).toBe(712000);
  });

  it("handles stop payload without token fields", () => {
    const record = buildRecord({
      hook_event_name: "stop",
      conversation_id: "conv-no-tokens",
      status: "completed",
    });
    expect(record.inputTokens).toBeNull();
    expect(record.outputTokens).toBeNull();
    expect(record.cacheReadTokens).toBeNull();
  });

  it("extracts postToolUse fields correctly", () => {
    const input = {
      hook_event_name: "postToolUse",
      conversation_id: "conv-789",
      model: "claude-opus-4-7-thinking-max",
      tool_name: "Shell",
      duration: 3456,
    };
    const record = buildRecord(input);

    expect(record.event).toBe("postToolUse");
    expect(record.toolName).toBe("Shell");
    expect(record.toolDuration).toBe(3456);
  });

  it("handles missing fields gracefully", () => {
    const record = buildRecord({});

    expect(record.event).toBe("unknown");
    expect(record.conversationId).toBe("unknown");
    expect(record.model).toBe("unknown");
    expect(record.contextTokens).toBeNull();
    expect(record.contextWindowSize).toBeNull();
    expect(record.status).toBeNull();
    expect(record.toolName).toBeNull();
  });

  it("falls back to model_id when model is absent", () => {
    const record = buildRecord({ model_id: "claude-sonnet-4" });
    expect(record.model).toBe("claude-sonnet-4");
  });

  it("resolves real tool name from CallDynamicTool wrapper", () => {
    const record = buildRecord({
      hook_event_name: "postToolUse",
      conversation_id: "conv-mcp",
      tool_name: "CallDynamicTool",
      tool_input: {
        namespace: "user-context-kit",
        toolName: "build_context_bundle",
        arguments: { task: "add field" },
      },
      duration: 200,
    });
    expect(record.toolName).toBe("build_context_bundle");
    expect(record.mcpServerName).toBe("user-context-kit");
  });

  it("keeps original tool name when not a wrapper", () => {
    const record = buildRecord({
      tool_name: "Read",
      tool_input: { path: "/a.ts" },
    });
    expect(record.toolName).toBe("Read");
  });
});
