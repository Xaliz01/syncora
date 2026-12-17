/**
 * Optional git hooks that refresh the repo map after checkout or merge.
 * The block is appended, never a replacement of an existing hook.
 */

import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { mapRefreshArgs } from "./map-refresh";

export const GIT_HOOK_BEGIN = "# >>> context-kit-auto-map >>>";
export const GIT_HOOK_END = "# <<< context-kit-auto-map <<<";
const HOOK_NAMES = ["post-merge", "post-checkout"];

export function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function renderGitHookBlock(projectRoot: string): string {
  const { command, args } = mapRefreshArgs(projectRoot);
  const quoted = [command, ...args].map(shellSingleQuote).join(" ");
  return [
    GIT_HOOK_BEGIN,
    "# Refresh the structural map in the background. Does not block git.",
    `( ${quoted} >/dev/null 2>&1 & )`,
    GIT_HOOK_END,
    "",
  ].join("\n");
}

export function upsertGitHookBlock(existing: string, block: string): string {
  const start = existing.indexOf(GIT_HOOK_BEGIN);
  const finish = existing.indexOf(GIT_HOOK_END);
  const body = block.endsWith("\n") ? block : block + "\n";
  if (start >= 0 && finish > start) {
    return existing.slice(0, start) + body + existing.slice(finish + GIT_HOOK_END.length);
  }
  const base =
    existing.length === 0 ? "#!/bin/sh\n" : existing.endsWith("\n") ? existing : existing + "\n";
  return base + body;
}

export function resolveGitHooksDir(projectRoot: string): string | null {
  const configured = readGit(projectRoot, ["config", "--get", "core.hooksPath"]);
  if (configured) {
    return path.isAbsolute(configured) ? configured : path.resolve(projectRoot, configured);
  }
  const fromGit = readGit(projectRoot, ["rev-parse", "--git-path", "hooks"]);
  if (fromGit) {
    return path.isAbsolute(fromGit) ? fromGit : path.resolve(projectRoot, fromGit);
  }
  const fallback = path.join(projectRoot, ".git", "hooks");
  if (fs.existsSync(path.join(projectRoot, ".git"))) return fallback;
  return null;
}

function readGit(projectRoot: string, args: string[]): string | null {
  try {
    const out = execFileSync("git", args, {
      cwd: projectRoot,
      encoding: "utf-8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return out || null;
  } catch {
    return null;
  }
}

export function installGitHooks(
  projectRoot: string,
  hooksDir?: string,
): { dir: string; files: string[] } {
  const dir = hooksDir || resolveGitHooksDir(projectRoot);
  if (!dir) throw new Error("No git hooks directory. Run this inside a git repository.");
  fs.mkdirSync(dir, { recursive: true });
  const block = renderGitHookBlock(projectRoot);
  const files: string[] = [];
  for (const name of HOOK_NAMES) {
    const file = path.join(dir, name);
    const current = fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : "";
    fs.writeFileSync(file, upsertGitHookBlock(current, block), { mode: 0o755 });
    fs.chmodSync(file, 0o755);
    files.push(file);
  }
  return { dir, files };
}
