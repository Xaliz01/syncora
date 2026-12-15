/* eslint-disable @typescript-eslint/no-require-imports */
import { resolveProjectRoot, dataDir, mapPath, guardConfigPath } from "../project";
import * as path from "path";
import * as fs from "fs";
import * as os from "os";

describe("resolveProjectRoot", () => {
  it("returns explicit path when it exists", () => {
    const root = resolveProjectRoot({ explicit: "/agent/repos/syncora" });
    expect(root).toBe("/agent/repos/syncora");
  });

  it("returns null for nonexistent explicit path (with no other fallbacks)", () => {
    const original = process.env.CONTEXT_KIT_PROJECT_ROOT;
    delete process.env.CONTEXT_KIT_PROJECT_ROOT;
    try {
      const root = resolveProjectRoot({ explicit: "/nonexistent/path/xyz", cwd: "/" });
      expect(root).toBeNull();
    } finally {
      if (original !== undefined) process.env.CONTEXT_KIT_PROJECT_ROOT = original;
    }
  });

  it("resolves from workspace_roots", () => {
    const root = resolveProjectRoot({
      workspaceRoots: ["/nonexistent", "/agent/repos/syncora"],
    });
    expect(root).toBe("/agent/repos/syncora");
  });

  it("falls back to env var", () => {
    const original = process.env.CONTEXT_KIT_PROJECT_ROOT;
    process.env.CONTEXT_KIT_PROJECT_ROOT = "/agent/repos/syncora";
    try {
      const root = resolveProjectRoot({});
      expect(root).toBe("/agent/repos/syncora");
    } finally {
      if (original === undefined) delete process.env.CONTEXT_KIT_PROJECT_ROOT;
      else process.env.CONTEXT_KIT_PROJECT_ROOT = original;
    }
  });

  it("walks up from cwd to find project root", () => {
    const root = resolveProjectRoot({ cwd: "/agent/repos/syncora/services/api/src" });
    expect(root).toBeTruthy();
    expect(root).toContain("syncora");
  });

  it("returns null when nothing found", () => {
    const root = resolveProjectRoot({ explicit: undefined, cwd: "/" });
    expect(root).toBeNull();
  });
});

describe("path helpers", () => {
  it("dataDir returns .context-kit under root", () => {
    expect(dataDir("/my/project")).toBe("/my/project/.context-kit");
  });

  it("mapPath returns repo-map.json under data dir", () => {
    expect(mapPath("/my/project")).toBe("/my/project/.context-kit/repo-map.json");
  });

  it("guardConfigPath returns guard-config.json under data dir", () => {
    expect(guardConfigPath("/my/project")).toBe("/my/project/.context-kit/guard-config.json");
  });
});

describe("init merge logic", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ck-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates mcp.json from scratch", () => {
    const { runInit } = require("../cli");
    process.argv = ["node", "cli.js", "init", "--root", tmpDir];
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");

    runInit();

    const mcpPath = path.join(tmpDir, ".cursor", "mcp.json");
    expect(fs.existsSync(mcpPath)).toBe(true);
    const mcp = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
    expect(mcp.mcpServers["context-kit"]).toBeDefined();
    expect(mcp.mcpServers["context-kit"].command).toBe("npx");
  });

  it("merges into existing mcp.json without clobbering", () => {
    const { runInit } = require("../cli");
    const cursorDir = path.join(tmpDir, ".cursor");
    fs.mkdirSync(cursorDir, { recursive: true });
    fs.writeFileSync(
      path.join(cursorDir, "mcp.json"),
      JSON.stringify({
        mcpServers: { "my-other-server": { command: "my-cmd" } },
      }),
    );
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");

    process.argv = ["node", "cli.js", "init", "--root", tmpDir];
    runInit();

    const mcp = JSON.parse(fs.readFileSync(path.join(cursorDir, "mcp.json"), "utf-8"));
    expect(mcp.mcpServers["my-other-server"]).toBeDefined();
    expect(mcp.mcpServers["context-kit"]).toBeDefined();
  });

  it("is idempotent (running init twice doesn't duplicate)", () => {
    const { runInit } = require("../cli");
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");

    process.argv = ["node", "cli.js", "init", "--root", tmpDir];
    runInit();
    runInit();

    const hooksPath = path.join(tmpDir, ".cursor", "hooks.json");
    const hooks = JSON.parse(fs.readFileSync(hooksPath, "utf-8"));
    const preToolUseEntries = hooks.hooks.preToolUse;
    const unique = new Set(preToolUseEntries.map((e: any) => JSON.stringify(e)));
    expect(unique.size).toBe(preToolUseEntries.length);
  });

  it("creates guard-config.json with defaults", () => {
    const { runInit } = require("../cli");
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");

    process.argv = ["node", "cli.js", "init", "--root", tmpDir];
    runInit();

    const cfgPath = path.join(tmpDir, ".context-kit", "guard-config.json");
    expect(fs.existsSync(cfgPath)).toBe(true);
    const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
    expect(cfg.enabled).toBe(true);
    expect(cfg.repeatedToolCalls.warnAfter).toBe(3);
  });

  it("appends to .gitignore", () => {
    const { runInit } = require("../cli");
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");
    fs.writeFileSync(path.join(tmpDir, ".gitignore"), "node_modules/\n");

    process.argv = ["node", "cli.js", "init", "--root", tmpDir];
    runInit();

    const gitignore = fs.readFileSync(path.join(tmpDir, ".gitignore"), "utf-8");
    expect(gitignore).toContain(".context-kit/token-usage.jsonl");
    expect(gitignore).toContain(".context-kit/guard-state/");
    expect(gitignore).toContain("node_modules/");
  });
});
