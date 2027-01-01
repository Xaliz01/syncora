# context-kit

Cursor context builder, session guard, and token-usage measurement. Works on any TypeScript/NestJS project. One command to install, no path issues in multi-root workspaces.

## Quick start

```bash
# Install in your project (creates .cursor/mcp.json, hooks.json, config, generates map)
npx @planwise/context-kit init

# Hooks and token report only (no MCP server, no always-on rule)
npx @planwise/context-kit init --guards-only

# Or install globally (writes to ~/.cursor/ instead of .cursor/)
npx @planwise/context-kit init --global
```

That's it. Restart Cursor to load the MCP server and hooks.

**Local development** (package restored in `tools/context-kit`, not published to npm): build with `npm run build -w @planwise/context-kit`, then run `node tools/context-kit/dist/cli.js`. Cursor MCP for the explorer benchmark is written by `node scripts/benchmark-arm.mjs B` or `C`.

## What it does

| Component         | Description                                                                           |
| ----------------- | ------------------------------------------------------------------------------------- |
| **MCP server**    | Lookup tools on a generated repo map (modules, routes, schemas, providers, DTOs)      |
| **Session guard** | Detects looping, repeated failures, context bloat, budget overruns; warns then blocks |
| **Token hook**    | Logs per-event telemetry to JSONL for analysis                                        |
| **Token report**  | Summarises telemetry, flags waste patterns                                            |

## MCP tools

Every tool accepts an optional `projectRoot` param (the absolute workspace path). The tool descriptions tell the agent to pass it. Fallbacks: MCP roots > `CONTEXT_KIT_PROJECT_ROOT` env > walk up from cwd.

The server registers `build_context_bundle` only. Start it with `--all-tools`, or set `CONTEXT_KIT_ALL_TOOLS=1`, to expose the lookup tools.

| Tool                   | Description                                                       |
| ---------------------- | ----------------------------------------------------------------- |
| `build_context_bundle` | Default. Capped file list, full content for top files             |
| `list_modules`         | Opt-in. NestJS modules with counts                                |
| `get_module`           | Opt-in. Module details: imports, controllers, providers           |
| `list_routes`          | Opt-in. HTTP routes, filterable by method/path                    |
| `get_route`            | Opt-in. Handler body and line range; one or many routes           |
| `get_dto`              | Opt-in. One type, or up to 20 via `names`                         |
| `get_provider`         | Opt-in. Source, file, and line range; one or up to 20             |
| `get_schema`           | Opt-in. Mongoose schema with fields                               |
| `search_symbols`       | Opt-in. Methods, handlers, and fields, with a `.ts` scan fallback |
| `find_references`      | Opt-in. File and line of an exact symbol                          |

## Multi-root workspaces

The MCP server and hooks use **absolute paths**, not relative ones. The MCP server is launched via `npx` (no `${workspaceFolder}` or relative path issues). One server instance can serve multiple projects concurrently.

The guard resolves the project root from `workspace_roots` in Cursor's hook payload. State and data are stored per-project under `<projectRoot>/.context-kit/`.

## Session guard

Detects drifting sessions using documented Cursor hook events:

| Detector                                                   | Warn           | Block              |
| ---------------------------------------------------------- | -------------- | ------------------ |
| Repeated identical tool calls (same call + same result)    | 3x             | 5x                 |
| Repeated shell failures                                    | 3 consecutive  | 6 consecutive      |
| Context too large                                          | 75% full       | 92% full           |
| Large tool outputs                                         | >50K chars     | >200K chars        |
| Session tool budget                                        | 120 calls      | 250 calls          |
| Terminal file polling (while the command is still running) | 10 reads, once | every read from 15 |

Warnings are emitted once per detector per conversation. A higher band (context nearly full, a much larger tool output) can warn again. Blocking decisions still apply on every call that crosses the block threshold.

Read-only tools (Read, Grep, AwaitShell, etc.) are not blocked for repeated calls. Reading a terminal file while its command is still running (no `exit_code` or finished `status`) is different: after one warning, further polls are denied. The message tells the agent to wait with the await tool (`AwaitShell`) and read the output once the command has finished. A finished terminal file can be read; a second read of that same finished output is only a warning.

`build_context_bundle` returns at most 8 files (`bundle.maxFiles` in the guard config; default 8) and stays within about 4000 tokens. Passing `maxFiles` or `tokenBudget` can only narrow those caps, not raise them. The highest-scoring files include their full content when it fits the token budget. Remaining paths are listed as "may also be relevant", with no snippet. Around the best-matching name, the bundle prefers the vertical slice: same-named schema, mapper, service, and port, the feature's shared type and API client, and the closest spec. Files that belong to this tool's own package are left out unless the task names the package. Reading the same unchanged range `explorationBudget.warnRepeatedFileReads` times (default 3) warns once and still allows the read. Set `blockRepeatedFileReads` to a positive number to deny those reads. A later read is allowed after the file changes. The read key includes Cursor's `target_file` and `start_line_one_indexed` range. Grep is warned once past `explorationBudget.warnAtGreps` (default 10) and points at the bundle symbol index. The bundle lists exported functions, classes, methods, and types with file and line, and stays within the token budget (about 4000 tokens). A file written more than twice in one conversation is a waste flag, as are sessions whose reads land mostly outside the bundle. Every MCP tool call is appended to the token log. The report merges a server-side event with the matching hook event in a short window, and assigns a server event with no conversation id to the conversation whose time span contains it.

### Debug mode

```bash
export CONTEXT_KIT_GUARD_DEBUG=1
# Or add "debug": true to .context-kit/guard-config.json
# Logs go to .context-kit/debug.log
```

## CLI reference

```bash
context-kit init [--root <path>] [--global] [--git-hooks] [--guards-only]
context-kit install-git-hooks [--root <path>]              # Map refresh on checkout and merge
context-kit generate-map [--root <path>]                   # Generate/update repo map
context-kit refresh-map [--root <path>]                    # Generate the map unless one is running
context-kit token-report [--root <path>]       # Print token usage report
context-kit mcp [--all-tools]                  # Start MCP server (stdio; one tool unless --all-tools)
context-kit guard                              # Guard hook entry (stdin)
context-kit token-hook                         # Token hook entry (stdin)
```

`context-kit init` turns on `autoRefreshMapOnStop`. After a session edits a structural TypeScript file, the stop hook refreshes the map in the background. A config that omits the flag stays off. `context-kit init --git-hooks` (or `context-kit install-git-hooks`) appends that same refresh to `post-merge` and `post-checkout` and leaves any existing hook commands in place.

## Data layout

```
<projectRoot>/
├── .context-kit/
│   ├── repo-map.json         # Generated map (can be committed)
│   ├── repo-map.md           # Human-readable map
│   ├── guard-config.json     # Guard thresholds (committed)
│   ├── token-usage.jsonl     # Telemetry (gitignored)
│   ├── guard-state/          # Per-session state (gitignored)
│   ├── .map-refresh.lock     # In-progress map refresh (gitignored)
│   └── debug.log             # Debug output (gitignored)
├── .cursor/
│   ├── mcp.json              # MCP server: npx @planwise/context-kit mcp
│   └── hooks.json            # Guard + telemetry hooks
```

## Troubleshooting

### MCP server not loading

Check Cursor's MCP Logs (Cmd+Shift+P > "MCP: Show Logs"). The server should appear as `context-kit`. If not:

1. Verify `.cursor/mcp.json` has `"command": "npx"` (not a file path).
2. Run `npx @planwise/context-kit mcp` in a terminal to test.
3. The shared MCP process resolves `${workspaceFolder}` to any open project — that's why we use `npx` instead.

### Guard false positives

Enable debug mode and check `.context-kit/debug.log`. The log shows each hook event's payload keys, output lengths, and computed hashes.

### Multi-root workspace

The guard reads `workspace_roots` from the Cursor hook payload. If you have multiple projects open, each project's state is stored independently under its own `.context-kit/` directory. The MCP server resolves the project from the `projectRoot` parameter on each tool call.

## Installing in another repo

```bash
cd /path/to/your/project
npx @planwise/context-kit init
```

This creates `.cursor/mcp.json`, `.cursor/hooks.json`, `.context-kit/guard-config.json`, updates `.gitignore`, and generates the repo map (if TypeScript). Merge-safe: existing entries in `.cursor/*.json` are preserved.
