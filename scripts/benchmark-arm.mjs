#!/usr/bin/env node
/**
 * Switch local Cursor config between benchmark arms.
 *
 *   node scripts/benchmark-arm.mjs A|B|C|C+|CPLUS|C+H|CPLUSH|D|status
 *
 * A — baseline, no context-kit MCP, no explorer
 * B — context-kit MCP visible to the main agent
 * C — context-kit MCP + explorer subagent; parent MCP calls denied when the hook can tell
 * C+ — enriched bundle + one explorer; main agent codes alone; optional tests-only writer
 * C+H — arm C+ plus the read-guard hook
 * D — arm C + writer subagent + orchestrator rule
 *
 * Writes gitignored files only: .cursor/mcp.json, .cursor/hooks.json,
 * .cursor/rules/benchmark-arm-d.mdc, and moves explorer/writer agent files
 * out of the way when the arm must not expose them.
 *
 * The quiet-verification rule stays installed for every arm.
 * If ~/.cursor/mcp.json already registers context-kit, the project
 * .cursor/mcp.json entry is skipped to avoid a duplicate.
 */
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rawArm = process.argv[2] || "status";
const armKey = rawArm.toUpperCase();
const arm = armKey === "CPLUS" ? "C+" : armKey === "CPLUSH" ? "C+H" : armKey;
const explorerSrc = join(root, ".cursor/agents/explorer.md");
const writerSrc = join(root, ".cursor/agents/writer.md");
const explorerDisabledDir = join(root, ".cursor/benchmark-disabled");
const explorerDisabled = join(explorerDisabledDir, "explorer.md");
const writerDisabled = join(explorerDisabledDir, "writer.md");
const mcpPath = join(root, ".cursor/mcp.json");
const userMcpPath = join(homedir(), ".cursor/mcp.json");
const hooksPath = join(root, ".cursor/hooks.json");
const armDRule = join(root, ".cursor/rules/benchmark-arm-d.mdc");
const armDRuleSrc = join(root, "docs/benchmarks/arm-d-orchestrator.mdc");
const quietRule = join(root, ".cursor/rules/quiet-verification.mdc");
const quietRuleSrc = join(root, "docs/benchmarks/quiet-verification.mdc");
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

function hideAgent(src, disabled) {
  mkdirSync(explorerDisabledDir, { recursive: true });
  if (existsSync(src)) {
    renameSync(src, disabled);
  }
}

function showAgent(src, disabled, fallback) {
  mkdirSync(dirname(src), { recursive: true });
  if (!existsSync(src) && existsSync(disabled)) {
    renameSync(disabled, src);
  }
  if (!existsSync(src) && existsSync(fallback)) {
    copyFileSync(fallback, src);
  }
}

function hideExplorer() {
  hideAgent(explorerSrc, explorerDisabled);
}

function showExplorer() {
  showAgent(explorerSrc, explorerDisabled, join(root, "docs/benchmarks/explorer.md"));
}

function hideWriter() {
  hideAgent(writerSrc, writerDisabled);
}

function showWriter() {
  showAgent(writerSrc, writerDisabled, join(root, "docs/benchmarks/writer.md"));
}

function readMcpServers(path) {
  if (!existsSync(path)) return {};
  try {
    const current = JSON.parse(readFileSync(path, "utf8"));
    return current.mcpServers || current.servers || {};
  } catch {
    return {};
  }
}

function userLevelContextKit() {
  return Boolean(readMcpServers(userMcpPath)["context-kit"]);
}

function projectLevelContextKit() {
  return Boolean(readMcpServers(mcpPath)["context-kit"]);
}

function writeMcp() {
  if (userLevelContextKit()) {
    if (existsSync(mcpPath) && projectLevelContextKit()) {
      rmSync(mcpPath);
    }
    console.warn(
      "context-kit is already registered in ~/.cursor/mcp.json; skipping project .cursor/mcp.json to avoid a duplicate.",
    );
    return;
  }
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

const SCOPE_HOOK = "benchmark-mcp-scope.mjs";
const GUARD_HOOK = "benchmark-read-guard.mjs";

function readHooksDoc() {
  if (!existsSync(hooksPath)) return { version: 1, hooks: {} };
  try {
    const current = JSON.parse(readFileSync(hooksPath, "utf8"));
    if (!current || typeof current !== "object") return { version: 1, hooks: {} };
    if (!current.hooks || typeof current.hooks !== "object") current.hooks = {};
    current.version = current.version || 1;
    return current;
  } catch {
    return { version: 1, hooks: {} };
  }
}

function stripHook(doc, needle) {
  for (const event of Object.keys(doc.hooks)) {
    const list = Array.isArray(doc.hooks[event]) ? doc.hooks[event] : [];
    doc.hooks[event] = list.filter((entry) => !String(entry?.command || "").includes(needle));
    if (doc.hooks[event].length === 0) delete doc.hooks[event];
  }
}

function addHook(doc, event, entry) {
  if (!Array.isArray(doc.hooks[event])) doc.hooks[event] = [];
  if (!doc.hooks[event].some((item) => item?.command === entry.command)) {
    doc.hooks[event].push(entry);
  }
}

function saveHooksDoc(doc) {
  const events = Object.keys(doc.hooks || {});
  if (events.length === 0) {
    if (existsSync(hooksPath)) rmSync(hooksPath);
    return;
  }
  mkdirSync(dirname(hooksPath), { recursive: true });
  writeFileSync(hooksPath, JSON.stringify(doc, null, 2) + "\n");
}

function hookCommand(script) {
  return `${JSON.stringify(process.execPath)} scripts/${script}`;
}

function setBenchmarkHooks({ scope, guard }) {
  const doc = readHooksDoc();
  stripHook(doc, SCOPE_HOOK);
  stripHook(doc, GUARD_HOOK);
  if (scope) {
    const command = hookCommand("benchmark-mcp-scope.mjs");
    addHook(doc, "subagentStart", { command });
    addHook(doc, "beforeMCPExecution", { command, failClosed: false });
  }
  if (guard) {
    const command = hookCommand("benchmark-read-guard.mjs");
    addHook(doc, "subagentStart", { command });
    addHook(doc, "preToolUse", { command, failClosed: false });
    addHook(doc, "beforeReadFile", { command, matcher: "Read", failClosed: false });
    addHook(doc, "postToolUse", { command, failClosed: false });
    addHook(doc, "beforeMCPExecution", { command, failClosed: false });
    addHook(doc, "afterMCPExecution", { command, failClosed: false });
  }
  saveHooksDoc(doc);
}

function hooksInclude(needle) {
  return existsSync(hooksPath) && readFileSync(hooksPath, "utf8").includes(needle);
}

function installArmDRule() {
  mkdirSync(dirname(armDRule), { recursive: true });
  copyFileSync(armDRuleSrc, armDRule);
}

function clearArmDRule() {
  if (existsSync(armDRule)) rmSync(armDRule);
}

function ensureQuietRule() {
  mkdirSync(dirname(quietRule), { recursive: true });
  if (!existsSync(quietRule) && existsSync(quietRuleSrc)) {
    copyFileSync(quietRuleSrc, quietRule);
  }
  if (!existsSync(quietRule)) {
    console.error("quiet-verification rule is missing.");
    process.exit(1);
  }
}

function mcpAvailable() {
  return projectLevelContextKit() || userLevelContextKit();
}

function status() {
  const explorerOn = existsSync(explorerSrc);
  const writerOn = existsSync(writerSrc);
  const projectMcpOn = projectLevelContextKit();
  const userMcpOn = userLevelContextKit();
  const mcpOn = mcpAvailable();
  const hooksOn = hooksInclude(SCOPE_HOOK);
  const guardOn = hooksInclude(GUARD_HOOK);
  const ruleOn = existsSync(armDRule);
  const quietOn = existsSync(quietRule);
  let guess = "unknown";
  if (!mcpOn && !explorerOn && !writerOn && !hooksOn && !guardOn && !ruleOn) guess = "A";
  else if (mcpOn && !explorerOn && !writerOn && !hooksOn && !guardOn && !ruleOn) guess = "B";
  else if (mcpOn && explorerOn && !writerOn && hooksOn && !guardOn && !ruleOn) guess = "C";
  else if (mcpOn && explorerOn && writerOn && hooksOn && !guardOn && !ruleOn) guess = "C+";
  else if (mcpOn && explorerOn && writerOn && hooksOn && guardOn && !ruleOn) guess = "C+H";
  else if (mcpOn && explorerOn && writerOn && hooksOn && !guardOn && ruleOn) guess = "D";
  console.log(`arm guess: ${guess}`);
  console.log(`mcp.json: ${projectMcpOn ? "present" : "absent"}`);
  console.log(`user-level context-kit: ${userMcpOn ? "present" : "absent"}`);
  console.log(`explorer.md: ${explorerOn ? "present" : "absent"}`);
  console.log(`writer.md: ${writerOn ? "present" : "absent"}`);
  console.log(`scope hooks: ${hooksOn ? "present" : "absent"}`);
  console.log(`read guard: ${guardOn ? "active" : "inactive"}`);
  console.log(`arm D rule: ${ruleOn ? "present" : "absent"}`);
  console.log(`quiet-verification rule: ${quietOn ? "present" : "absent"}`);
  const guardDir = join(root, ".context-kit", "guard");
  let stateFiles = [];
  try {
    stateFiles = readdirSync(guardDir).filter(
      (name) => name.endsWith(".json") && name !== "index.json",
    );
  } catch {
    stateFiles = [];
  }
  console.log(`guard state: ${stateFiles.length > 0 ? "present" : "absent"}`);
  let lastError = "none";
  try {
    const lines = readFileSync(join(guardDir, "errors.log"), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length > 0) lastError = lines[lines.length - 1];
  } catch {
    lastError = "none";
  }
  console.log(`guard last error: ${lastError}`);
  if (userMcpOn && projectMcpOn) {
    console.warn(
      "Duplicate context-kit: both ~/.cursor/mcp.json and .cursor/mcp.json register it.",
    );
  }
}

if (arm === "STATUS") {
  status();
  process.exit(0);
}

if (!["A", "B", "C", "C+", "C+H", "D"].includes(arm)) {
  console.error("Usage: node scripts/benchmark-arm.mjs A|B|C|C+|CPLUS|C+H|CPLUSH|D|status");
  process.exit(1);
}

ensureQuietRule();

if (arm === "A") {
  clearMcp();
  setBenchmarkHooks({ scope: false, guard: false });
  clearArmDRule();
  hideExplorer();
  hideWriter();
  if (userLevelContextKit()) {
    console.warn(
      "Arm A requires no context-kit MCP, but ~/.cursor/mcp.json still registers context-kit. Remove or disable that user-level entry before an arm A run.",
    );
  }
} else if (arm === "B") {
  ensureKit();
  writeMcp();
  setBenchmarkHooks({ scope: false, guard: false });
  clearArmDRule();
  hideExplorer();
  hideWriter();
} else if (arm === "C") {
  ensureKit();
  writeMcp();
  setBenchmarkHooks({ scope: true, guard: false });
  clearArmDRule();
  showExplorer();
  hideWriter();
} else if (arm === "C+") {
  ensureKit();
  writeMcp();
  setBenchmarkHooks({ scope: true, guard: false });
  clearArmDRule();
  showExplorer();
  showWriter();
} else if (arm === "C+H") {
  ensureKit();
  writeMcp();
  setBenchmarkHooks({ scope: true, guard: true });
  clearArmDRule();
  showExplorer();
  showWriter();
} else {
  ensureKit();
  writeMcp();
  setBenchmarkHooks({ scope: true, guard: false });
  showExplorer();
  showWriter();
  installArmDRule();
}

console.log(`Switched to arm ${arm}. Reload the Cursor window so MCP, hooks, and agents refresh.`);
status();
