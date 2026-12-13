# ADR-001: Context Kit for Cursor agents

**Status**: accepted  
**Date**: 2026-12-13  
**Author**: Benoist

## Context

Cursor agents consume many input tokens when exploring the repo. Much of that context is static NestJS structure (modules, routes, schemas) that rarely changes. Broad file searches are expensive and often return irrelevant results.

## Decision

Add `tools/context-kit` — a self-contained toolkit that:

1. **Generates a static repo map** (JSON + Markdown) by parsing the TypeScript AST with ts-morph, extracting NestJS modules, controllers, routes, schemas, providers, and shared types.
2. **Exposes an MCP server** (stdio, registered in `.cursor/mcp.json`) with targeted lookup tools (`get_module`, `get_route`, `get_schema`, `get_dto`, `get_provider`, `build_context_bundle`) so agents can retrieve exactly what they need instead of scanning files.
3. **Tracks token usage** via a Cursor hook that logs per-turn metrics to a JSONL file, and a report script that surfaces waste patterns.

The kit lives in its own workspace (`tools/context-kit`) with its own `package.json` and can be copied to other NestJS repos.

## Consequences

- Agents get targeted context in one MCP call instead of multiple file reads.
- The repo map must be regenerated after structural changes (`npm run generate-map -w @planwise/context-kit`).
- The kit adds ts-morph as a dev-time dependency (not shipped to production).
- Token usage data stays local (gitignored JSONL file).

## Alternatives considered

- **Full-text search tools only**: Cheaper to build but no structural awareness; returns too many false positives for NestJS decorators and patterns.
- **Dynamic AST analysis at query time**: More accurate but too slow for interactive MCP calls (ts-morph startup is ~3s).
- **External context services**: Rejected — constraint is no external data transmission.
