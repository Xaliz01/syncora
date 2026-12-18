/**
 * Project root resolution.
 *
 * Smart multi-root workspace resolution:
 *   a. Explicit projectRoot param or CONTEXT_KIT_PROJECT_ROOT env
 *   b. A file path from the hook payload (not the workspace cwd),
 *      longest prefix among workspace roots
 *   c. When several roots remain, the one that already has context-kit:
 *      a map or guard config beats a bare directory, a guard-state file
 *      for this conversation breaks a tie, then process cwd
 *   d. Last resolved root for this conversation_id (session memory)
 *   e. The single workspace root that contains a .context-kit/ dir
 *   f. Payload cwd if it sits inside a root, then the first root
 */

import * as fs from "fs";
import * as path from "path";
import * as os from "os";

const DATA_DIR = ".context-kit";
const SESSION_DIR = path.join(os.homedir(), ".context-kit", "sessions");

export function resolveProjectRoot(opts: {
  explicit?: string;
  workspaceRoots?: string[];
  cwd?: string;
  paths?: string[];
  conversationId?: string;
}): string | null {
  if (opts.explicit && fs.existsSync(opts.explicit)) return path.resolve(opts.explicit);

  const envRoot = process.env.CONTEXT_KIT_PROJECT_ROOT;
  if (envRoot && fs.existsSync(envRoot)) return path.resolve(envRoot);

  const roots = (opts.workspaceRoots || [])
    .filter((r) => fs.existsSync(r))
    .map((r) => path.resolve(r));

  const filePaths = (opts.paths || []).filter((candidate) => {
    if (!candidate) return false;
    if (opts.cwd && path.resolve(candidate) === path.resolve(opts.cwd)) return false;
    return true;
  });
  if (roots.length > 0 && filePaths.length > 0) {
    const matched = matchRootByPaths(roots, filePaths);
    if (matched) {
      if (opts.conversationId) saveSessionRoot(opts.conversationId, matched);
      return matched;
    }
  }

  if (roots.length > 1) {
    const installed = pickInstalledRoot(roots, opts.conversationId, opts.cwd);
    if (installed) {
      if (opts.conversationId) saveSessionRoot(opts.conversationId, installed);
      return installed;
    }
  }

  if (opts.conversationId) {
    const remembered = loadSessionRoot(opts.conversationId);
    if (remembered && roots.length > 0) {
      if (roots.includes(remembered) && !installedRootDisagrees(roots, remembered))
        return remembered;
    } else if (remembered && fs.existsSync(remembered) && roots.length === 0) {
      return remembered;
    }
  }

  if (roots.length > 0 && opts.cwd) {
    const matched = matchRootByPaths(roots, [opts.cwd]);
    if (matched && !installedRootDisagrees(roots, matched)) {
      if (opts.conversationId) saveSessionRoot(opts.conversationId, matched);
      return matched;
    }
  }

  const withDataDir = roots.filter((r) => fs.existsSync(path.join(r, DATA_DIR)));
  if (withDataDir.length === 1) return withDataDir[0];

  if (opts.cwd) {
    const resolved = path.resolve(opts.cwd);
    for (const r of roots) {
      if (resolved.startsWith(r + path.sep) || resolved === r) return r;
    }
  }

  if (roots.length > 0) return roots[0];

  const startDir = opts.cwd || process.cwd();
  return walkUp(startDir);
}

const CONFIGURED_MARKERS = ["codebase-map.json", "repo-map.json", "guard-config.json"];

export function sanitizeConversationId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
}

function contextKitTier(root: string): number {
  const dir = path.join(root, DATA_DIR);
  if (!fs.existsSync(dir)) return 0;
  if (CONFIGURED_MARKERS.some((name) => fs.existsSync(path.join(dir, name)))) return 2;
  return 1;
}

function hasConversationState(root: string, conversationId: string): boolean {
  const file = path.join(
    root,
    DATA_DIR,
    "guard-state",
    sanitizeConversationId(conversationId) + ".json",
  );
  return fs.existsSync(file);
}

function insideRoot(root: string, dir: string | undefined): boolean {
  if (!dir) return false;
  const resolved = path.resolve(dir);
  return resolved === root || resolved.startsWith(root + path.sep);
}

/** Another workspace root already has context-kit, so this root must not win. */
function installedRootDisagrees(roots: string[], candidate: string): boolean {
  const best = Math.max(...roots.map(contextKitTier));
  if (best === 0) return false;
  return contextKitTier(candidate) < best;
}

/**
 * Several workspace roots and no file path. Prefer a root that already has
 * context-kit so a hook does not create .context-kit in an unrelated sibling.
 * A map or guard config beats a bare directory. Guard state for this
 * conversation, then the process cwd, breaks a tie.
 */
function pickInstalledRoot(
  roots: string[],
  conversationId: string | undefined,
  cwd: string | undefined,
): string | null {
  const best = Math.max(...roots.map(contextKitTier));
  if (best === 0) return null;
  let candidates = roots.filter((root) => contextKitTier(root) === best);

  if (conversationId) {
    const withState = candidates.filter((root) => hasConversationState(root, conversationId));
    if (withState.length === 1) return withState[0];
    if (withState.length > 1) candidates = withState;
  }

  for (const hint of [process.cwd(), cwd]) {
    const hit = candidates.filter((root) => insideRoot(root, hint));
    if (hit.length === 1) return hit[0];
  }

  if (conversationId) {
    const remembered = loadSessionRoot(conversationId);
    if (remembered && candidates.includes(path.resolve(remembered)))
      return path.resolve(remembered);
  }

  return candidates[0];
}

function matchRootByPaths(roots: string[], paths: string[]): string | null {
  let bestRoot: string | null = null;
  let bestLen = 0;
  for (const p of paths) {
    if (!p || !path.isAbsolute(p)) continue;
    const resolved = path.resolve(p);
    for (const r of roots) {
      if ((resolved.startsWith(r + path.sep) || resolved === r) && r.length > bestLen) {
        bestRoot = r;
        bestLen = r.length;
      }
    }
  }
  return bestRoot;
}

/**
 * Extract file paths from a Cursor hook payload for root matching.
 */
export function extractPathsFromPayload(input: Record<string, unknown>): string[] {
  const paths: string[] = [];
  const add = (v: unknown) => {
    if (typeof v === "string" && v.length > 0 && path.isAbsolute(v)) paths.push(v);
  };

  add(input.cwd);
  add(input.file_path);

  const ti = input.tool_input;
  if (ti && typeof ti === "object") {
    const t = ti as Record<string, unknown>;
    add(t.file_path);
    add(t.path);
    add(t.target_file);
    add(t.cwd);
    add(t.working_directory);
    if (typeof t.command === "string") {
      const absPathMatch = t.command.match(/(?:^|\s)(\/\S+)/);
      if (absPathMatch) add(absPathMatch[1]);
    }
  }

  return paths;
}

function walkUp(startDir: string): string | null {
  let dir = path.resolve(startDir);
  const root = path.parse(dir).root;
  const markers = [DATA_DIR, "package.json", ".git"];
  while (dir !== root) {
    for (const marker of markers) {
      if (fs.existsSync(path.join(dir, marker))) return dir;
    }
    dir = path.dirname(dir);
  }
  return null;
}

function saveSessionRoot(conversationId: string, root: string): void {
  try {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
    const fp = path.join(SESSION_DIR, sanitizeId(conversationId) + ".json");
    fs.writeFileSync(fp, JSON.stringify({ root, ts: Date.now() }));
  } catch {
    /* best-effort */
  }
}

function loadSessionRoot(conversationId: string): string | null {
  try {
    const fp = path.join(SESSION_DIR, sanitizeId(conversationId) + ".json");
    if (!fs.existsSync(fp)) return null;
    const data = JSON.parse(fs.readFileSync(fp, "utf-8"));
    if (Date.now() - data.ts > 24 * 3600 * 1000) return null;
    return data.root || null;
  } catch {
    return null;
  }
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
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

export function bundleMarkerPath(projectRoot: string): string {
  return path.join(guardStateDir(projectRoot), "bundle-served.json");
}

export interface BundleMarker {
  timestamp: string;
  task: string;
  files: string[];
  tokenEstimate: number;
}

export function ensureDataDir(projectRoot: string): void {
  fs.mkdirSync(dataDir(projectRoot), { recursive: true });
}

/**
 * Extract the real MCP tool name and server from a hook payload.
 *
 * Cursor may wrap MCP calls in a generic tool (tool_name = "CallDynamicTool")
 * with the actual server/tool info inside tool_input. This function handles
 * all known shapes:
 *   - Direct: tool_name = "build_context_bundle", mcp_server_name = "context-kit"
 *   - CallDynamicTool wrapper: tool_input.toolName / tool_input.tool_name / tool_input.name
 *     and tool_input.namespace / tool_input.server / tool_input.mcp_server_name
 *   - beforeMCPExecution: tool_name + mcp_server_name at top level
 */
export interface McpToolIdentity {
  toolName: string;
  serverName: string;
  isContextKit: boolean;
  isBundleCall: boolean;
}

export function extractMcpToolIdentity(input: Record<string, unknown>): McpToolIdentity {
  let toolName = ((input.tool_name as string) || "").toLowerCase();
  let serverName = ((input.mcp_server_name as string) || "").toLowerCase();

  const ti = input.tool_input as Record<string, unknown> | undefined;
  if (ti && (toolName === "calldynamictool" || toolName === "mcp" || toolName === "callmcptool")) {
    const innerTool =
      (ti.toolName as string) || (ti.tool_name as string) || (ti.name as string) || "";
    const innerServer =
      (ti.namespace as string) || (ti.server as string) || (ti.mcp_server_name as string) || "";
    if (innerTool) toolName = innerTool.toLowerCase();
    if (innerServer) serverName = innerServer.toLowerCase();
  }

  const isContextKit = serverName.includes("context-kit") || toolName.includes("context-kit");

  const isBundleCall =
    toolName.includes("build_context_bundle") || (isContextKit && toolName.includes("bundle"));

  return { toolName, serverName, isContextKit, isBundleCall };
}
