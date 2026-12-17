#!/usr/bin/env node
/**
 * context-kit CLI.
 *
 * Usage:
 *   context-kit init [--root <path>] [--global] [--git-hooks]
 *   context-kit install-git-hooks [--root <path>]
 *   context-kit generate-map [--root <path>]
 *   context-kit refresh-map [--root <path>]
 *   context-kit token-report [--root <path>] [--sample] [--csv <file>]
 *   context-kit mcp          (starts MCP server on stdio)
 *   context-kit guard        (hook entry point, reads stdin)
 *   context-kit token-hook   (hook entry point, reads stdin)
 */

import * as fs from "fs";
import * as path from "path";
import { installGitHooks } from "./git-hooks";
import { runRefreshMap } from "./map-refresh";
import { resolveProjectRoot, ensureDataDir, guardConfigPath } from "./project";

const PACKAGE_NAME = "@planwise/context-kit";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function isWriteDenied(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  return code === "EPERM" || code === "EACCES" || code === "EROFS";
}

function mergeJsonFile(filePath: string, patch: Record<string, unknown>): boolean {
  try {
    let existing: Record<string, unknown> = {};
    if (fs.existsSync(filePath)) {
      try {
        existing = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      } catch {
        /* overwrite corrupt file */
      }
    }
    const merged = deepMerge(existing, patch);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(merged, null, 2) + "\n");
    return true;
  } catch (err) {
    if (isWriteDenied(err)) {
      console.log(`  Skipped ${filePath} (${(err as NodeJS.ErrnoException).code}).`);
      return false;
    }
    throw err;
  }
}

function deepMerge(target: any, source: any): any {
  const result = { ...target };
  for (const key of Object.keys(source)) {
    if (
      typeof source[key] === "object" &&
      source[key] !== null &&
      !Array.isArray(source[key]) &&
      typeof result[key] === "object" &&
      result[key] !== null &&
      !Array.isArray(result[key])
    ) {
      result[key] = deepMerge(result[key], source[key]);
    } else if (Array.isArray(source[key]) && Array.isArray(result[key])) {
      const existing = new Set(
        result[key].map((e: any) => (typeof e === "object" ? JSON.stringify(e) : e)),
      );
      for (const item of source[key]) {
        const key2 = typeof item === "object" ? JSON.stringify(item) : item;
        if (!existing.has(key2)) result[key].push(item);
      }
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

const DEFAULT_GUARD_CONFIG = {
  enabled: true,
  repeatedToolCalls: {
    enabled: true,
    windowSize: 8,
    warnAfter: 3,
    blockAfter: 5,
    ignoreTools: [
      "Read",
      "read_file",
      "Grep",
      "grep",
      "Glob",
      "glob",
      "list_dir",
      "list_directory",
      "codebase_search",
      "file_search",
      "search_files",
      "AwaitShell",
      "GetDynamicTools",
    ],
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
  },
  repeatedShellFailures: { enabled: true, warnAfter: 3, blockAfter: 6 },
  contextGrowth: { enabled: true, warnAtPercent: 75, blockAtPercent: 92, maxCompactions: 4 },
  largeToolOutput: { enabled: true, warnAtChars: 50000, blockAtChars: 200000 },
  sessionBudget: { enabled: true, warnAtToolCalls: 120, blockAtToolCalls: 250 },
  explorationBudget: {
    enabled: true,
    warnAtReads: 30,
    warnRepeatedFileReads: 3,
    blockRepeatedFileReads: null,
    warnAtGreps: 10,
  },
  terminalPolling: { warnAfter: 10, blockAfter: 15 },
  bundleFirst: { enabled: true, markerMaxAgeMs: 7200000 },
  bundle: { maxFiles: 12, tokenBudget: 7000 },
  autoRefreshMapOnStop: true,
};

function mcpJsonPatch(): Record<string, unknown> {
  return {
    mcpServers: {
      "context-kit": {
        command: "npx",
        args: ["-y", PACKAGE_NAME, "mcp"],
      },
    },
  };
}

function hooksJsonPatch(): Record<string, unknown> {
  const cmd = `npx -y ${PACKAGE_NAME}`;
  return {
    version: 1,
    hooks: {
      preToolUse: [{ command: `${cmd} guard` }],
      postToolUse: [{ command: `${cmd} guard` }, { command: `${cmd} token-hook` }],
      postToolUseFailure: [{ command: `${cmd} guard` }],
      afterShellExecution: [{ command: `${cmd} guard` }],
      beforeMCPExecution: [{ command: `${cmd} guard` }, { command: `${cmd} token-hook` }],
      afterMCPExecution: [{ command: `${cmd} guard` }, { command: `${cmd} token-hook` }],
      preCompact: [{ command: `${cmd} guard` }, { command: `${cmd} token-hook` }],
      stop: [{ command: `${cmd} guard` }, { command: `${cmd} token-hook` }],
    },
  };
}

function tryWrite(label: string, write: () => void): boolean {
  try {
    write();
    return true;
  } catch (err) {
    if (isWriteDenied(err)) {
      console.log(`  Skipped ${label} (${(err as NodeJS.ErrnoException).code}).`);
      return false;
    }
    throw err;
  }
}

function appendToFile(filePath: string, entry: string, header: string): void {
  let content = "";
  if (fs.existsSync(filePath)) content = fs.readFileSync(filePath, "utf-8");
  if (content.includes(entry)) return;
  fs.appendFileSync(
    filePath,
    (content.endsWith("\n") || content === "" ? "" : "\n") + header + entry + "\n",
  );
}

function appendToGitignore(projectRoot: string, lines: string[]): void {
  const gitignorePath = path.join(projectRoot, ".gitignore");
  let content = "";
  if (fs.existsSync(gitignorePath)) content = fs.readFileSync(gitignorePath, "utf-8");
  const toAdd = lines.filter((l) => !content.includes(l));
  if (toAdd.length === 0) return;
  const section = "\n# context-kit — runtime data\n" + toAdd.join("\n") + "\n";
  fs.appendFileSync(gitignorePath, section);
}

export function runInit(opts?: { root?: string; global?: boolean; gitHooks?: boolean }): void {
  const rootArg = opts?.root ?? getArg("--root");
  const isGlobal = opts?.global ?? hasFlag("--global");
  const gitHooks = opts?.gitHooks ?? hasFlag("--git-hooks");
  const projectRoot = resolveProjectRoot({ explicit: rootArg }) || process.cwd();

  console.log(`Initializing context-kit in ${projectRoot}`);

  tryWrite(projectRoot, () => ensureDataDir(projectRoot));

  const configDest = guardConfigPath(projectRoot);
  if (!fs.existsSync(configDest)) {
    if (
      tryWrite(configDest, () => {
        fs.mkdirSync(path.dirname(configDest), { recursive: true });
        fs.writeFileSync(configDest, JSON.stringify(DEFAULT_GUARD_CONFIG, null, 2) + "\n");
      })
    ) {
      console.log(`  Created ${path.relative(projectRoot, configDest)}`);
    }
  } else {
    console.log(`  ${path.relative(projectRoot, configDest)} already exists (kept)`);
  }

  if (isGlobal) {
    const home = process.env.HOME || process.env.USERPROFILE || "";
    const cursorDir = path.join(home, ".cursor");
    if (mergeJsonFile(path.join(cursorDir, "mcp.json"), mcpJsonPatch()))
      console.log("  Merged ~/.cursor/mcp.json");
    if (mergeJsonFile(path.join(cursorDir, "hooks.json"), hooksJsonPatch()))
      console.log("  Merged ~/.cursor/hooks.json");
  } else {
    const cursorDir = path.join(projectRoot, ".cursor");
    if (mergeJsonFile(path.join(cursorDir, "mcp.json"), mcpJsonPatch()))
      console.log(`  Merged .cursor/mcp.json`);
    if (mergeJsonFile(path.join(cursorDir, "hooks.json"), hooksJsonPatch()))
      console.log(`  Merged .cursor/hooks.json`);
  }

  if (!isGlobal) {
    const rulePath = path.join(projectRoot, ".cursor", "rules", "context-kit.mdc");
    if (!fs.existsSync(rulePath)) {
      const wrote = tryWrite(rulePath, () => {
        fs.mkdirSync(path.dirname(rulePath), { recursive: true });
        fs.writeFileSync(
          rulePath,
          [
            "---",
            'description: "Context Kit — call build_context_bundle before any Read/Grep"',
            "alwaysApply: true",
            "---",
            "",
            "# Context Kit — mandatory workflow",
            "",
            "## BEFORE any code change",
            "",
            "1. **Call `build_context_bundle`** (MCP tool, server `context-kit`) with your task description and `projectRoot` = the workspace absolute path.",
            "2. **Read only the files listed in the bundle.** Do not browse the codebase with Read/Grep first.",
            "3. If a specific symbol is missing from the bundle, use `get_schema` or `get_module`. For types or providers, call `get_dto` or `get_provider` once with `names` (up to 20). `get_provider` returns the source, file, and line range. For a controller method, call `get_route` once: it returns the method body, file, and line range, prefers an exact handler or path, and accepts several routes in one call (`routes` or `paths`). To find a symbol, call `search_symbols`. To see callers, call `find_references`. Use Grep only after that.",
            "",
            "Run a long command with a blocking wait or the await tool, and read the result once. Never poll terminal output files while a command is still running. When it has finished, read the output once. Do not run unit tests or end-to-end tests at the end of a change unless the user explicitly asks for them. The developer launches those suites manually.",
            "Trust the bundle snippets and its symbol index. Do not re-read a file already included unless it was modified. Use `search_symbols`, `find_references`, or the symbol index instead of Grep.",
            "Plan the change for each file, then apply it in one complete edit. Do not rewrite the same file in many small steps.",
            "",
          ].join("\n"),
        );
      });
      if (wrote) console.log("  Created .cursor/rules/context-kit.mdc");
    }
  }

  if (
    tryWrite(".gitignore", () =>
      appendToGitignore(projectRoot, [
        ".context-kit/token-usage.jsonl",
        ".context-kit/guard-state/",
        ".context-kit/debug.log",
        ".context-kit/.map-refresh.lock",
      ]),
    )
  ) {
    console.log("  Updated .gitignore");
  }

  if (
    tryWrite(".cursorignore", () =>
      appendToFile(
        path.join(projectRoot, ".cursorignore"),
        ".context-kit/repo-map.json",
        "# context-kit — keep the large map out of agent context\n",
      ),
    )
  ) {
    console.log("  Updated .cursorignore");
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { runGenerateMap } = require("./generate-map");
    runGenerateMap(projectRoot);
  } catch (e: any) {
    if (e.message?.includes("tsconfig")) {
      console.log("  No tsconfig.json found — skipping map generation (run manually later).");
    } else {
      console.log(`  Map generation failed: ${e.message}`);
    }
  }

  if (gitHooks) {
    try {
      const installed = installGitHooks(projectRoot);
      console.log(`  Installed git hooks in ${installed.dir}`);
    } catch (err) {
      console.log(`  Git hooks not installed: ${(err as Error).message}`);
    }
  } else {
    console.log("  Tip: context-kit init --git-hooks  or  context-kit install-git-hooks");
  }

  console.log("\nDone. Restart Cursor to load the MCP server and hooks.");
}

export function main(): void {
  const command = process.argv[2];
  switch (command) {
    case "init":
      runInit();
      break;
    case "install-git-hooks": {
      const rootArg = getArg("--root");
      const root = resolveProjectRoot({ explicit: rootArg }) || process.cwd();
      const installed = installGitHooks(root);
      console.log(`Installed context-kit git hooks in ${installed.dir}`);
      break;
    }
    case "generate-map": {
      const rootArg = getArg("--root");
      const root = resolveProjectRoot({ explicit: rootArg }) || process.cwd();
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { runGenerateMap } = require("./generate-map");
      runGenerateMap(root);
      break;
    }
    case "refresh-map": {
      const rootArg = getArg("--root");
      const root = resolveProjectRoot({ explicit: rootArg }) || process.cwd();
      runRefreshMap(root);
      break;
    }
    case "token-report": {
      const rootArg = getArg("--root");
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { runTokenReport } = require("./token-report");
      runTokenReport(rootArg);
      break;
    }
    case "mcp": {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { startMcpServer } = require("./mcp-server");
      startMcpServer();
      break;
    }
    case "guard": {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { runGuard } = require("./guard");
      void runGuard();
      break;
    }
    case "token-hook": {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { runTokenHook } = require("./token-hook");
      void runTokenHook();
      break;
    }
    default:
      console.log(`context-kit — Cursor context builder & session guard

Usage:
  context-kit init [--root <path>] [--global] [--git-hooks]   Set up a project
  context-kit install-git-hooks [--root <path>]  Refresh the map after checkout or merge
  context-kit generate-map [--root <path>]       Generate/update repo map
  context-kit refresh-map [--root <path>]        Generate the map unless one is already running
  context-kit token-report [--root <path>]       Print token usage report
  context-kit mcp                                Start MCP server (stdio)
  context-kit guard                              Guard hook entry (stdin)
  context-kit token-hook                         Token hook entry (stdin)
`);
      if (command && command !== "help" && command !== "--help") process.exit(1);
      break;
  }
}

if (require.main === module && !process.env.JEST_WORKER_ID) main();
