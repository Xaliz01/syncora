/**
 * Background repo-map refresh.
 *
 * The stop hook and git hooks call this so a structural edit updates the map
 * without blocking the caller. A lock file stops two refreshes from scanning
 * the same project at once.
 */

import { spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { dataDir } from "./project";

const STRUCTURAL_SUFFIXES = [
  ".controller.ts",
  ".module.ts",
  ".schema.ts",
  ".dto.ts",
  ".port.ts",
  ".service.ts",
  ".mapper.ts",
  ".guard.ts",
  ".interceptor.ts",
];

export const MAP_REFRESH_LOCK = ".map-refresh.lock";
export const MAP_REFRESH_LOCK_STALE_MS = 2 * 60 * 1000;

export interface MapRefreshChild {
  unref(): void;
}

export type MapRefreshSpawn = (
  command: string,
  args: string[],
  options: {
    detached?: boolean;
    stdio?: "ignore";
    cwd?: string;
    env?: NodeJS.ProcessEnv;
  },
) => MapRefreshChild;

export function isStructuralSource(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (!normalized.endsWith(".ts")) return false;
  const parts = normalized.split("/");
  const base = parts[parts.length - 1] || "";
  if (STRUCTURAL_SUFFIXES.some((suffix) => base.endsWith(suffix))) return true;
  return parts.slice(0, -1).includes("shared");
}

export function mapRefreshLockPath(projectRoot: string): string {
  return path.join(dataDir(projectRoot), MAP_REFRESH_LOCK);
}

export function releaseMapRefreshLock(projectRoot: string): void {
  try {
    fs.unlinkSync(mapRefreshLockPath(projectRoot));
  } catch {
    /* already gone */
  }
}

/** Exclusive create. A lock older than two minutes is replaced. */
export function tryAcquireMapRefreshLock(projectRoot: string, now = Date.now()): boolean {
  const lock = mapRefreshLockPath(projectRoot);
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  if (createLock(lock, now)) return true;
  if (!lockIsStale(lock, now)) return false;
  try {
    fs.unlinkSync(lock);
  } catch {
    return false;
  }
  return createLock(lock, now);
}

function createLock(lock: string, now: number): boolean {
  try {
    const fd = fs.openSync(lock, "wx");
    fs.writeFileSync(fd, String(now));
    fs.closeSync(fd);
    return true;
  } catch {
    return false;
  }
}

function lockIsStale(lock: string, now: number): boolean {
  try {
    const stamp = Number(fs.readFileSync(lock, "utf-8"));
    const mtime = fs.statSync(lock).mtimeMs;
    const marked = Number.isFinite(stamp) && stamp > 0 ? stamp : mtime;
    return now - marked > MAP_REFRESH_LOCK_STALE_MS;
  } catch {
    return false;
  }
}

export function mapRefreshArgs(projectRoot: string): { command: string; args: string[] } {
  return {
    command: process.execPath,
    args: [path.join(__dirname, "cli.js"), "refresh-map", "--root", projectRoot],
  };
}

/**
 * Take the lock and start generate-map in a detached process.
 * Returns false when a refresh is already running.
 */
export function requestMapRefresh(
  projectRoot: string,
  spawnImpl: MapRefreshSpawn = defaultSpawn,
): boolean {
  if (!tryAcquireMapRefreshLock(projectRoot)) return false;
  try {
    const { command, args } = mapRefreshArgs(projectRoot);
    const child = spawnImpl(command, args, {
      detached: true,
      stdio: "ignore",
      cwd: projectRoot,
      env: { ...process.env, CONTEXT_KIT_LOCK_HELD: "1" },
    });
    child.unref();
    return true;
  } catch {
    releaseMapRefreshLock(projectRoot);
    return false;
  }
}

function defaultSpawn(
  command: string,
  args: string[],
  options: Parameters<MapRefreshSpawn>[2],
): MapRefreshChild {
  return spawn(command, args, options);
}

export function runRefreshMap(projectRoot: string): void {
  const held = process.env.CONTEXT_KIT_LOCK_HELD === "1";
  if (!held && !tryAcquireMapRefreshLock(projectRoot)) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { runGenerateMap } = require("./generate-map");
    runGenerateMap(projectRoot);
  } finally {
    releaseMapRefreshLock(projectRoot);
  }
}
