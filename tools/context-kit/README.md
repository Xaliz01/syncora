# Context Kit

A self-contained toolkit that gives Cursor agents targeted structural knowledge of a NestJS repo, reducing input tokens and improving accuracy.

## What's inside

| Component              | Description                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Repo map generator** | ts-morph script that extracts modules, controllers, routes, schemas, providers, and shared types into `output/repo-map.json` + `output/repo-map.md`. |
| **MCP server**         | Stdio-based MCP server (JSON-RPC 2.0) exposing lookup tools on the generated map.                                                                    |
| **Token hook**         | Script triggered by Cursor hooks to log per-turn token usage to a local JSONL file.                                                                  |
| **Token report**       | Script that summarises token usage, flags waste patterns (high I/O ratio, low cache reuse, long conversations).                                      |
| **Cursor rules**       | Always-on service sheet (`.cursor/rules/context-kit.mdc`) pointing agents to the MCP tools.                                                          |
| **Decisions log**      | ADR template and Cursor rule at `docs/decisions/`.                                                                                                   |

## Quick start

```bash
# Install dependencies (from repo root)
npm install

# Build the kit
npm run build -w @planwise/context-kit

# Generate the repo map
npm run generate-map -w @planwise/context-kit

# The MCP server is auto-registered in .cursor/mcp.json — Cursor will start it.
```

## MCP tools

| Tool                   | Description                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| `list_modules`         | All NestJS modules with counts.                                                           |
| `get_module`           | Module details: imports, controllers, providers.                                          |
| `list_routes`          | All HTTP routes. Filter by method or path.                                                |
| `get_route`            | Single route details by handler or path.                                                  |
| `get_schema`           | Mongoose schema (entity) with all fields.                                                 |
| `get_dto`              | Shared type/interface from `@planwise/shared`.                                            |
| `get_provider`         | Service, port, mapper, guard info.                                                        |
| `build_context_bundle` | For a task description: returns the minimal files, schemas, routes, and a token estimate. |

## Token usage tracking

### How it works

1. `.cursor/hooks.json` registers `onAgentResponse` hook.
2. The hook script reads Cursor-provided env vars (`CURSOR_INPUT_TOKENS`, `CURSOR_OUTPUT_TOKENS`, `CURSOR_CACHE_READ_TOKENS`, etc.) and appends a JSON line to `output/token-usage.jsonl`.
3. The report script reads the JSONL and prints summaries.

### Running the report

```bash
# On real data
npm run token-report -w @planwise/context-kit

# On sample data (for testing)
npm run token-report:sample -w @planwise/context-kit

# Import Cursor's Usage CSV export
npm run token-report -w @planwise/context-kit -- --csv path/to/usage.csv
```

### Waste flags

The report flags:

- **High I/O ratio** (>10x): context may be bloated; the agent reads far more than it writes.
- **Low cache-read share** (<20%): system prompt or rule text changes too often for Cursor to cache it.
- **Long conversations** (>30 turns): consider splitting into focused tasks.

## Installing in another NestJS repo

1. Copy the `tools/context-kit/` folder into the target repo.
2. Add `"tools/*"` to the `workspaces` array in the root `package.json`.
3. Run `npm install && npm run build -w @planwise/context-kit`.
4. Copy `.cursor/mcp.json` (or merge the `planwise-context-kit` entry into existing config).
5. Copy `.cursor/rules/context-kit.mdc` and edit the service sheet to match the new repo's layout.
6. Copy `.cursor/hooks.json` (or merge the hook entry).
7. Copy `docs/decisions/000-template.md` and `.cursor/rules/decisions.mdc`.
8. Run `npm run generate-map -w @planwise/context-kit`.
9. Add `tools/context-kit/output/token-usage.jsonl` to `.gitignore`.

## Before/after measurement protocol

To measure the impact of the context kit:

### Setup

1. Pick a representative task (e.g. "add a field to the customer schema and expose it in the list API").
2. Ensure the token hook is active and `output/token-usage.jsonl` exists.

### Without the kit

1. Temporarily remove the MCP server from `.cursor/mcp.json` and the service sheet rule.
2. Clear the JSONL: `> tools/context-kit/output/token-usage.jsonl`.
3. Run the task in Cursor. Let the agent complete fully.
4. Run the report: `npm run token-report -w @planwise/context-kit`.
5. Record total input, output, I/O ratio, turn count.

### With the kit

1. Restore the MCP server and service sheet.
2. Clear the JSONL.
3. Run the same task in Cursor.
4. Run the report and compare.

### What to look for

- Lower input tokens (the agent doesn't scan as many files).
- Fewer turns to completion.
- Higher cache-read share (the stable service sheet helps caching).
- Lower I/O ratio (agent reads less, writes proportionally more).

## Architecture

```
tools/context-kit/
├── src/
│   ├── generate-map.ts   # ts-morph repo scanner → output/repo-map.{json,md}
│   ├── mcp-server.ts     # MCP stdio server on top of repo-map.json
│   ├── token-hook.ts     # Cursor hook → append JSONL
│   └── token-report.ts   # JSONL → summary report
├── output/               # Generated files (repo-map tracked, JSONL gitignored)
├── package.json
├── tsconfig.json
└── README.md

.cursor/
├── mcp.json              # MCP server registration
├── hooks.json            # Token tracking hook
└── rules/
    ├── context-kit.mdc   # Always-on service sheet
    └── decisions.mdc     # ADR guidance

docs/decisions/
├── 000-template.md
└── 001-context-kit-for-cursor.md
```
