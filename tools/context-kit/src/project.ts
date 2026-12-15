/**
 * Project root resolution.
 *
 * Resolves the project root directory using multiple strategies:
 *   1. Explicit parameter (from MCP tool arg or CLI flag)
 *   2. workspace_roots from Cursor hook payload
 *   3. CONTEXT_KIT_PROJECT_ROOT env var
 *   4. Walk up from cwd to find .context-kit/, package.json, or .git/
 */

import * as fs from "fs";
import * as path from "path";

const DATA_DIR = ".context-kit";
const MARKERS = [DATA_DIR, "package.json", ".git"];

export function resolveProjectRoot(opts: {
  explicit?: string;
  workspaceRoots?: string[];
  cwd?: string;
}): string | null {
  if (opts.explicit && fs.existsSync(opts.explicit)) return path.resolve(opts.explicit);

  if (opts.workspaceRoots) {
    for (const root of opts.workspaceRoots) {
      if (fs.existsSync(root)) return path.resolve(root);
    }
  }

  const envRoot = process.env.CONTEXT_KIT_PROJECT_ROOT;
  if (envRoot && fs.existsSync(envRoot)) return path.resolve(envRoot);

  const startDir = opts.cwd || process.cwd();
  return walkUp(startDir);
}

function walkUp(startDir: string): string | null {
  let dir = path.resolve(startDir);
  const root = path.parse(dir).root;
  while (dir !== root) {
    for (const marker of MARKERS) {
      if (fs.existsSync(path.join(dir, marker))) return dir;
    }
    dir = path.dirname(dir);
  }
  return null;
}

export function dataDir(projectRoot: string): string {
  return path.join(projectRoot, DATA_DIR);
}

export function mapPath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "repo-map.json");
}

export function mapMdPath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "repo-map.md");
}

export function guardConfigPath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "guard-config.json");
}

export function tokenUsagePath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "token-usage.jsonl");
}

export function guardStateDir(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "guard-state");
}

export function debugLogPath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), "debug.log");
}

export function ensureDataDir(projectRoot: string): void {
  fs.mkdirSync(dataDir(projectRoot), { recursive: true });
}
