#!/usr/bin/env node
/**
 * Node 16 compatibility check for the benchmark hooks.
 * Runs without node:test so it works on Node 16.20.
 *
 *   node scripts/benchmark-read-guard-compat.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const hookScripts = [
  "scripts/benchmark-read-guard.mjs",
  "scripts/benchmark-read-guard-lib.mjs",
  "scripts/benchmark-mcp-scope.mjs",
];
const forbidden = [
  /\bstructuredClone\b/,
  /\bObject\.hasOwn\b/,
  /\.at\s*\(/,
  /\.findLast(?:Index)?\s*\(/,
  /\.toSorted\s*\(/,
  /\.toReversed\s*\(/,
  /\.toSpliced\s*\(/,
  /\bObject\.groupBy\b/,
];

for (const rel of hookScripts) {
  const text = readFileSync(join(rootDir, rel), "utf8");
  for (const pattern of forbidden) {
    assert.equal(pattern.test(text), false, `${rel} uses ${pattern}`);
  }
}

const hook = join(rootDir, "scripts/benchmark-read-guard.mjs");
const project = mkdtempSync(join(tmpdir(), "read-guard-node16-"));
mkdirSync(join(project, ".context-kit"), { recursive: true });
writeFileSync(
  join(project, ".context-kit", "read-guard.json"),
  JSON.stringify({
    enabled: true,
    maxReadsPerFile: 3,
    fullReadMaxLines: 300,
    explorerMaxReadGrepAfterBundle: 5,
  }),
);
writeFileSync(join(project, "short.ts"), "export const n = 1;\n");

function run(payload) {
  const result = spawnSync(process.execPath, [hook], {
    cwd: project,
    env: { ...process.env, CONTEXT_KIT_PROJECT_ROOT: project },
    input: JSON.stringify(payload),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

const payload = {
  hook_event_name: "preToolUse",
  conversation_id: "node16-conv",
  tool_name: "Read",
  tool_input: { path: "short.ts" },
};

const first = run(payload);
assert.equal(first.permission, "allow");
const statePath = join(project, ".context-kit", "guard", "node16-conv.json");
assert.equal(existsSync(statePath), true, "per-conversation state file was not written");

const second = run(payload);
assert.equal(second.permission, "deny");
assert.match(second.agent_message, /offset and limit/);

const state = JSON.parse(readFileSync(statePath, "utf8"));
assert.equal(state.files["short.ts"].fullReads, 1);

console.log(`read-guard compat ok on ${process.version}`);
