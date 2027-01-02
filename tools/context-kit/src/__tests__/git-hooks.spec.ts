import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { runInit } from "../cli";
import {
  GIT_HOOK_BEGIN,
  GIT_HOOK_END,
  installGitHooks,
  renderGitHookBlock,
  resolveGitHooksDir,
  shellSingleQuote,
  upsertGitHookBlock,
} from "../git-hooks";
import { makeTestDir } from "./tmp-dir";

function gitInit(root: string): void {
  execFileSync("git", ["init", "-q"], { cwd: root, stdio: "ignore" });
}

function modeOf(file: string): number {
  return fs.statSync(file).mode & 0o777;
}

describe("git hook block", () => {
  it("quotes paths and runs the refresh in the background", () => {
    expect(shellSingleQuote("a'b")).toBe("'a'\\''b'");
    const block = renderGitHookBlock("/work/my project");
    expect(block.startsWith(GIT_HOOK_BEGIN)).toBe(true);
    expect(block).toContain(GIT_HOOK_END);
    expect(block).toContain("'/work/my project'");
    expect(block).toContain("refresh-map");
    expect(block).toContain(">/dev/null 2>&1 &");
  });

  it("appends without dropping existing commands and updates the block in place", () => {
    const existing = "#!/bin/sh\necho keep-me\n";
    const once = upsertGitHookBlock(existing, renderGitHookBlock("/repo"));
    expect(once).toContain("echo keep-me");
    expect(once.split(GIT_HOOK_BEGIN).length - 1).toBe(1);

    const stale = once.replace("refresh-map", "old-command");
    const updated = upsertGitHookBlock(stale, renderGitHookBlock("/repo"));
    expect(updated).toContain("echo keep-me");
    expect(updated).toContain("refresh-map");
    expect(updated).not.toContain("old-command");
    expect(updated.split(GIT_HOOK_BEGIN).length - 1).toBe(1);
  });
});

describe("installGitHooks", () => {
  let root: string;

  beforeEach(() => {
    root = makeTestDir("ck-hooks-");
    gitInit(root);
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("preserves an existing hook, stays idempotent, and is executable", () => {
    const hooks = path.join(root, ".git", "hooks");
    fs.writeFileSync(path.join(hooks, "post-merge"), "#!/bin/sh\necho keep-me\n");
    installGitHooks(root);
    installGitHooks(root);

    for (const name of ["post-merge", "post-checkout"]) {
      const file = path.join(hooks, name);
      const text = fs.readFileSync(file, "utf-8");
      expect(text.split(GIT_HOOK_BEGIN).length - 1).toBe(1);
      expect(text).toContain(GIT_HOOK_END);
      expect(text).toContain("refresh-map");
      expect(modeOf(file)).toBe(0o755);
    }
    expect(fs.readFileSync(path.join(hooks, "post-merge"), "utf-8")).toContain("echo keep-me");
  });

  it("follows core.hooksPath instead of .git/hooks", () => {
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { cwd: root });
    expect(resolveGitHooksDir(root)).toBe(path.join(root, ".githooks"));

    const installed = installGitHooks(root);
    expect(installed.dir).toBe(path.join(root, ".githooks"));
    expect(fs.existsSync(path.join(root, ".githooks", "post-merge"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".githooks", "post-checkout"))).toBe(true);
    expect(fs.existsSync(path.join(root, ".git", "hooks", "post-merge"))).toBe(false);

    const absolute = path.join(root, "absolute-hooks");
    execFileSync("git", ["config", "core.hooksPath", absolute], { cwd: root });
    expect(resolveGitHooksDir(root)).toBe(absolute);
    installGitHooks(root);
    expect(fs.existsSync(path.join(absolute, "post-checkout"))).toBe(true);
  });
});

describe("init git hooks", () => {
  let root: string;

  beforeEach(() => {
    root = makeTestDir("ck-init-hooks-");
    fs.writeFileSync(path.join(root, "package.json"), "{}");
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("writes autoRefreshMapOnStop and prints the hint when hooks are not requested", () => {
    const logs: string[] = [];
    const spy = jest.spyOn(console, "log").mockImplementation((msg?: unknown) => {
      logs.push(String(msg));
    });
    try {
      runInit({ root });
    } finally {
      spy.mockRestore();
    }
    const config = JSON.parse(
      fs.readFileSync(path.join(root, ".context-kit", "guard-config.json"), "utf-8"),
    );
    expect(config.autoRefreshMapOnStop).toBe(true);
    const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf-8");
    expect(gitignore).toContain(".context-kit/.map-refresh.lock");
    expect(
      logs.some((line) => line.includes("init --git-hooks") && line.includes("install-git-hooks")),
    ).toBe(true);
    expect(fs.existsSync(path.join(root, ".git", "hooks", "post-merge"))).toBe(false);
  });

  it("installs hooks when --git-hooks is set and keeps an existing config", () => {
    gitInit(root);
    const configPath = path.join(root, ".context-kit", "guard-config.json");
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, JSON.stringify({ enabled: true }) + "\n");
    runInit({ root, gitHooks: true });
    const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    expect(config.autoRefreshMapOnStop).toBeUndefined();
    expect(fs.readFileSync(path.join(root, ".git", "hooks", "post-merge"), "utf-8")).toContain(
      GIT_HOOK_BEGIN,
    );
  });
});
