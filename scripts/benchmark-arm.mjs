#!/usr/bin/env node
/**
 * Switch local Cursor config between benchmark arms.
 *
 *   node scripts/benchmark-arm.mjs A|B|C|status
 *
 * A — baseline, no context-kit MCP, no explorer
 * B — context-kit MCP visible to the main agent
 * C — context-kit MCP + explorer subagent; parent MCP calls denied when the hook can tell
 *
 * Writes gitignored files only: .cursor/mcp.json, .cursor/hooks.json,
 * and moves .cursor/agents/explorer.md out of the way for arms A and B.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const arm = (process.argv[2] || "status").toUpperCase();
const explorerSrc = join(root, ".cursor/agents/explorer.md");
const explorerDisabledDir = join(root, ".cursor/benchmark-disabled");
const explorerDisabled = join(explorerDisabledDir, "explorer.md");
const mcpPath = join(root, ".cursor/mcp.json");
const hooksPath = join(root, ".cursor/hooks.json");
const cliJs = join(root, "tools/context-kit/dist/cli.js");

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function ensureKit() {
  if (!existsSync(join(root, "tools/context-kit/package.json"))) {
    console.error("tools/context-kit is missing.");
    process.exit(1);
  }
  if (!existsSync(cliJs)) {
    run("npm", ["run", "build", "-w", "@planwise/context-kit"]);
  }
  run("node", [cliJs, "generate-map", "--root", root]);
}

function hideExplorer() {
  mkdirSync(explorerDisabledDir, { recursive: true });
  if (existsSync(explorerSrc)) {
    renameSync(explorerSrc, explorerDisabled);
  }
}

function showExplorer() {
  mkdirSync(dirname(explorerSrc), { recursive: true });
  if (!existsSync(explorerSrc) && existsSync(explorerDisabled)) {
    renameSync(explorerDisabled, explorerSrc);
  }
  if (!existsSync(explorerSrc) && existsSync(join(root, "docs/benchmarks/explorer.md"))) {
    copyFileSync(join(root, "docs/benchmarks/explorer.md"), explorerSrc);
  }
}

function writeMcp() {
  mkdirSync(dirname(mcpPath), { recursive: true });
  writeFileSync(
    mcpPath,
    JSON.stringify(
      {
        mcpServers: {
          "context-kit": {
            command: "node",
            args: ["${workspaceFolder}/tools/context-kit/dist/cli.js", "mcp"],
            env: {
              CONTEXT_KIT_PROJECT_ROOT: "${workspaceFolder}",
            },
          },
        },
      },
      null,
      2,
    ) + "\n",
  );
}

function clearMcp() {
  if (existsSync(mcpPath)) rmSync(mcpPath);
}

function writeArmCHooks() {
  mkdirSync(dirname(hooksPath), { recursive: true });
  const command = "node scripts/benchmark-mcp-scope.mjs";
  writeFileSync(
    hooksPath,
    JSON.stringify(
      {
        version: 1,
        hooks: {
          subagentStart: [{ command }],
          beforeMCPExecution: [{ command, failClosed: false }],
        },
      },
      null,
      2,
    ) + "\n",
  );
}

function clearHooks() {
  if (!existsSync(hooksPath)) return;
  try {
    const current = JSON.parse(readFileSync(hooksPath, "utf8"));
    const text = JSON.stringify(current);
    if (text.includes("benchmark-mcp-scope.mjs")) {
      rmSync(hooksPath);
    }
  } catch {
    rmSync(hooksPath);
  }
}

function status() {
  const explorerOn = existsSync(explorerSrc);
  const mcpOn = existsSync(mcpPath);
  const hooksOn =
    existsSync(hooksPath) && readFileSync(hooksPath, "utf8").includes("benchmark-mcp-scope.mjs");
  let guess = "unknown";
  if (!mcpOn && !explorerOn && !hooksOn) guess = "A";
  else if (mcpOn && !explorerOn && !hooksOn) guess = "B";
  else if (mcpOn && explorerOn) guess = "C";
  console.log(`arm guess: ${guess}`);
  console.log(`mcp.json: ${mcpOn ? "present" : "absent"}`);
  console.log(`explorer.md: ${explorerOn ? "present" : "absent"}`);
  console.log(`scope hooks: ${hooksOn ? "present" : "absent"}`);
}

if (arm === "STATUS") {
  status();
  process.exit(0);
}

if (!["A", "B", "C"].includes(arm)) {
  console.error("Usage: node scripts/benchmark-arm.mjs A|B|C|status");
  process.exit(1);
}

if (arm === "A") {
  clearMcp();
  clearHooks();
  hideExplorer();
} else if (arm === "B") {
  ensureKit();
  writeMcp();
  clearHooks();
  hideExplorer();
} else {
  ensureKit();
  writeMcp();
  writeArmCHooks();
  showExplorer();
}

console.log(`Switched to arm ${arm}. Reload the Cursor window so MCP, hooks, and agents refresh.`);
status();
