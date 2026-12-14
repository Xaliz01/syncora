# Context Kit

A self-contained toolkit that gives Cursor agents targeted structural knowledge of a NestJS repo, reducing input tokens and improving accuracy. Includes a real-time session guardrail that detects and stops drifting agent sessions.

## What's inside

| Component              | Description                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Repo map generator** | ts-morph script that extracts modules, controllers, routes, schemas, providers, and shared types into `output/repo-map.json` + `output/repo-map.md`. |
| **MCP server**         | Stdio-based MCP server (JSON-RPC 2.0) exposing lookup tools on the generated map.                                                                    |
| **Session guardrail**  | Real-time guard that detects loops, repeated failures, context bloat, and budget overruns. Warns then blocks.                                        |
| **Token hook**         | Cursor hook logging per-event telemetry (tool calls, context tokens, session end) to JSONL.                                                          |
| **Token report**       | Summarises telemetry, flags waste patterns, includes guard events.                                                                                   |
| **Cursor rules**       | Always-on service sheet (`.cursor/rules/context-kit.mdc`) pointing agents to the MCP tools.                                                          |
| **Decisions log**      | ADR template and Cursor rule at `docs/decisions/`.                                                                                                   |

## Quick start

```bash
npm install
npm run build -w @planwise/context-kit
npm run generate-map -w @planwise/context-kit
# MCP server + guard + hooks auto-register via .cursor/{mcp,hooks}.json
```

## MCP tools

| Tool                   | Description                                                 |
| ---------------------- | ----------------------------------------------------------- |
| `list_modules`         | All NestJS modules with counts.                             |
| `get_module`           | Module details: imports, controllers, providers.            |
| `list_routes`          | All HTTP routes. Filter by method or path.                  |
| `get_route`            | Single route details by handler or path.                    |
| `get_schema`           | Mongoose schema (entity) with all fields.                   |
| `get_dto`              | Shared type/interface from `@planwise/shared`.              |
| `get_provider`         | Service, port, mapper, guard info.                          |
| `build_context_bundle` | Minimal files, schemas, routes for a task + token estimate. |

## Session guardrail

### What it detects

| Detector                          | Hook                 | Warn           | Block         | Corrective suggestion                       |
| --------------------------------- | -------------------- | -------------- | ------------- | ------------------------------------------- |
| **Repeated identical tool calls** | `preToolUse`         | 3x in last 8   | 5x in last 8  | Change approach, use `build_context_bundle` |
| **Repeated shell failures**       | `postToolUseFailure` | 3 consecutive  | 6 consecutive | Analyze error, change approach              |
| **Context growing too large**     | `preCompact`         | 75% full       | 92% full      | Start new chat, switch model                |
| **Too many compactions**          | `preCompact`         | >4 compactions | —             | Start new chat                              |
| **Very large tool outputs**       | `postToolUse`        | >50K chars     | >200K chars   | Use targeted queries                        |
| **Session tool budget**           | `preToolUse`         | 80 calls       | 150 calls     | Finish up or new chat                       |

### How it responds

The guard uses documented Cursor hook outputs to steer the agent:

- **`preToolUse` warn**: `permission: "allow"` + `agent_message` (agent sees the warning, continues)
- **`preToolUse` block**: `permission: "deny"` + `user_message` + `agent_message` (tool call rejected)
- **`postToolUse` / `postToolUseFailure`**: `additional_context` (injected into conversation)
- **`preCompact`**: `user_message` (shown to user when compaction occurs)
- **`stop`**: logs session summary to JSONL

### Configuration

Edit `tools/context-kit/guard-config.json`:

```json
{
  "enabled": true,
  "repeatedToolCalls": {
    "enabled": true,
    "windowSize": 8,
    "warnAfter": 3,
    "blockAfter": 5
  },
  "repeatedShellFailures": { "enabled": true, "warnAfter": 3, "blockAfter": 6 },
  "contextGrowth": {
    "enabled": true,
    "warnAtPercent": 75,
    "blockAtPercent": 92,
    "maxCompactions": 4
  },
  "largeToolOutput": { "enabled": true, "warnAtChars": 50000, "blockAtChars": 200000 },
  "sessionBudget": { "enabled": true, "warnAtToolCalls": 80, "blockAtToolCalls": 150 }
}
```

### Bypass / reset

- **Disable entirely**: set `"enabled": false` in `guard-config.json`.
- **Disable one detector**: set its `"enabled": false`.
- **Reset a session**: delete `output/guard-state/<conversation_id>.json`.
- **Reset all sessions**: `rm -rf tools/context-kit/output/guard-state/`.
- **Raise thresholds**: edit the config (changes take effect on the next hook call).

### Testing manually in Cursor

The guard is best tested in a live Cursor session, but you can verify the scripts work locally:

```bash
# Build first
npm run build -w @planwise/context-kit

# 1. Simulate a normal tool call (should return {})
echo '{"hook_event_name":"preToolUse","conversation_id":"test","model":"claude-sonnet-4","tool_name":"Shell","tool_input":{"command":"ls"}}' \
  | node tools/context-kit/dist/guard.js

# 2. Simulate repeated calls (run 5x — will warn at 3, block at 5)
for i in $(seq 1 5); do
  echo '{"hook_event_name":"preToolUse","conversation_id":"test-loop","model":"claude-sonnet-4","tool_name":"Shell","tool_input":{"command":"npm test"}}' \
    | node tools/context-kit/dist/guard.js
done

# 3. Simulate context warning (preCompact at 85%)
echo '{"hook_event_name":"preCompact","conversation_id":"test","model":"claude-sonnet-4","context_usage_percent":85,"context_tokens":108800,"context_window_size":128000,"is_first_compaction":false}' \
  | node tools/context-kit/dist/guard.js

# 4. Simulate shell failure (postToolUseFailure)
echo '{"hook_event_name":"postToolUseFailure","conversation_id":"test","model":"claude-sonnet-4","tool_name":"Shell","error_message":"command not found"}' \
  | node tools/context-kit/dist/guard.js

# 5. Reset test state
rm -rf tools/context-kit/output/guard-state/
```

In a live Cursor session:

1. Open a project with this kit installed.
2. Start an agent chat and give it a task that might loop.
3. Watch for guard warnings in the agent's context and blocks in the UI.
4. Check `output/token-usage.jsonl` for guard events.
5. Run the report to see guard stats: `npm run token-report -w @planwise/context-kit`.

## Token usage tracking

### How it works

The `.cursor/hooks.json` registers hooks on `postToolUse`, `preCompact`, and `stop`. Each hook event sends a JSON payload on stdin containing fields like `conversation_id`, `model`, `context_tokens`, `tool_name`, and `duration`. The token hook script parses this and appends one JSON line per event to `output/token-usage.jsonl`.

**Available data per event** (from documented Cursor hooks API):

| Event         | Data captured                                                             |
| ------------- | ------------------------------------------------------------------------- |
| `postToolUse` | tool_name, duration, conversation_id, model                               |
| `preCompact`  | context_tokens, context_window_size, context_usage_percent, message_count |
| `stop`        | status (completed/aborted/error), loop_count                              |

Note: Cursor hooks do not expose per-turn input/output token counts. The closest metric is `context_tokens` from `preCompact`, which shows context window fill level. For billed token totals, import Cursor's Usage CSV via `--csv`.

### Running the report

```bash
npm run token-report -w @planwise/context-kit
npm run token-report:sample -w @planwise/context-kit
npm run token-report -w @planwise/context-kit -- --csv path/to/usage-export.csv
```

### Waste flags

- **Too many compactions** (>=5): context is filling fast, session is too long.
- **High context usage** (>=90%): compaction imminent.
- **Too many tool calls** (>100): agent may be looping.
- **Guard blocks**: the guardrail had to stop the agent.

## Installing in another NestJS repo

1. Copy `tools/context-kit/` into the target repo.
2. Add `"tools/*"` to `workspaces` in root `package.json`.
3. `npm install && npm run build -w @planwise/context-kit`.
4. Merge entries from `.cursor/mcp.json` and `.cursor/hooks.json`.
5. Copy and edit `.cursor/rules/context-kit.mdc` for the new repo's layout.
6. Copy `docs/decisions/000-template.md` and `.cursor/rules/decisions.mdc`.
7. Run `npm run generate-map -w @planwise/context-kit`.
8. Add to `.gitignore`:
   ```
   tools/context-kit/output/token-usage.jsonl
   tools/context-kit/output/guard-state/
   ```

## Before/after measurement protocol

1. Pick a representative task.
2. **Without the kit**: remove MCP server + rules, clear JSONL, run the task, run report.
3. **With the kit**: restore everything, clear JSONL, run the same task, run report.
4. Compare: tool call count, compaction count, guard events, time to completion.

## Architecture

```
tools/context-kit/
├── src/
│   ├── generate-map.ts       # ts-morph repo scanner
│   ├── mcp-server.ts         # MCP stdio server
│   ├── guard.ts              # Session guardrail (multi-event)
│   ├── token-hook.ts         # Token/telemetry logger
│   ├── token-report.ts       # Usage report generator
│   └── __tests__/
│       ├── guard.spec.ts     # 24 tests
│       └── token-hook.spec.ts # 5 tests
├── guard-config.json         # Guardrail thresholds
├── output/
│   ├── repo-map.json         # (tracked) generated map
│   ├── repo-map.md           # (tracked) generated map
│   ├── token-usage.jsonl     # (gitignored) telemetry + guard events
│   └── guard-state/          # (gitignored) per-session state
├── package.json
├── tsconfig.json
└── README.md

.cursor/
├── mcp.json                  # MCP server registration
├── hooks.json                # Guard + telemetry hooks (version: 1 format)
└── rules/
    ├── context-kit.mdc       # Always-on service sheet
    └── decisions.mdc         # ADR guidance
```
