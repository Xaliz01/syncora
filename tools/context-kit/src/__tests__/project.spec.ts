/* eslint-disable @typescript-eslint/no-require-imports */
import {
  resolveProjectRoot,
  extractPathsFromPayload,
  extractMcpToolIdentity,
  dataDir,
  mapPath,
  guardConfigPath,
} from "../project";
import * as path from "path";
import * as fs from "fs";
import { makeTestDir } from "./tmp-dir";

const SYNCORA = "/agent/repos/syncora";
const FUSE = "/Users/benoistbabin/Development/unity/fuse-arena";
const INCAELA = "/Users/benoistbabin/Development/incaela";

describe("resolveProjectRoot", () => {
  it("returns explicit path when it exists", () => {
    expect(resolveProjectRoot({ explicit: SYNCORA })).toBe(SYNCORA);
  });

  it("returns null for nonexistent explicit with no fallbacks", () => {
    const original = process.env.CONTEXT_KIT_PROJECT_ROOT;
    delete process.env.CONTEXT_KIT_PROJECT_ROOT;
    try {
      expect(resolveProjectRoot({ explicit: "/nonexistent/xyz", cwd: "/" })).toBeNull();
    } finally {
      if (original !== undefined) process.env.CONTEXT_KIT_PROJECT_ROOT = original;
    }
  });

  it("env var takes precedence over workspace_roots", () => {
    const original = process.env.CONTEXT_KIT_PROJECT_ROOT;
    process.env.CONTEXT_KIT_PROJECT_ROOT = SYNCORA;
    try {
      expect(resolveProjectRoot({ workspaceRoots: ["/tmp"] })).toBe(SYNCORA);
    } finally {
      if (original === undefined) delete process.env.CONTEXT_KIT_PROJECT_ROOT;
      else process.env.CONTEXT_KIT_PROJECT_ROOT = original;
    }
  });

  it("matches workspace root by file path (longest prefix)", () => {
    const root = resolveProjectRoot({
      workspaceRoots: [SYNCORA, "/tmp"],
      paths: [SYNCORA + "/services/api/src/main.ts"],
    });
    expect(root).toBe(SYNCORA);
  });

  it("matches correct root in multi-root workspace (Read with file_path in syncora)", () => {
    const roots = [FUSE, INCAELA, SYNCORA].filter(fs.existsSync);
    if (roots.length === 0) return;
    const root = resolveProjectRoot({
      workspaceRoots: roots,
      paths: [SYNCORA + "/services/api/src/presentation/http/cases.controller.ts"],
      cwd: SYNCORA + "/services/api",
    });
    expect(root).toBe(SYNCORA);
  });

  it("matches by cwd when paths are absent", () => {
    const roots = ["/tmp", SYNCORA].filter(fs.existsSync);
    if (!roots.includes(SYNCORA)) return;
    const root = resolveProjectRoot({
      workspaceRoots: roots,
      cwd: SYNCORA + "/services/api",
    });
    expect(root).toBe(SYNCORA);
  });

  it("remembers last root for a conversation (stop event without paths)", () => {
    const convId = "test-session-memory-" + Date.now();
    resolveProjectRoot({
      workspaceRoots: ["/tmp", SYNCORA].filter(fs.existsSync),
      paths: [SYNCORA + "/package.json"],
      conversationId: convId,
    });
    const remembered = resolveProjectRoot({
      workspaceRoots: ["/tmp", SYNCORA].filter(fs.existsSync),
      conversationId: convId,
    });
    expect(remembered).toBe(SYNCORA);
  });

  it("prefers root with .context-kit/ when no paths or memory", () => {
    const roots = ["/tmp", SYNCORA].filter(fs.existsSync);
    if (!roots.includes(SYNCORA)) return;
    if (!fs.existsSync(SYNCORA + "/.context-kit")) return;
    const root = resolveProjectRoot({ workspaceRoots: roots });
    expect(root).toBe(SYNCORA);
  });
});

describe("extractPathsFromPayload", () => {
  it("extracts cwd and tool_input paths", () => {
    const paths = extractPathsFromPayload({
      cwd: "/project/src",
      tool_input: { path: "/project/src/main.ts", cwd: "/project" },
    });
    expect(paths).toContain("/project/src");
    expect(paths).toContain("/project/src/main.ts");
    expect(paths).toContain("/project");
  });

  it("extracts file_path from Read payloads", () => {
    const paths = extractPathsFromPayload({
      tool_input: { file_path: "/agent/repos/syncora/services/api/src/main.ts" },
    });
    expect(paths).toContain("/agent/repos/syncora/services/api/src/main.ts");
  });

  it("extracts abs path from shell command", () => {
    const paths = extractPathsFromPayload({
      tool_input: { command: "cat /project/src/main.ts" },
    });
    expect(paths).toContain("/project/src/main.ts");
  });

  it("ignores relative paths", () => {
    const paths = extractPathsFromPayload({
      tool_input: { path: "relative/path.ts" },
    });
    expect(paths.filter((p) => p === "relative/path.ts")).toHaveLength(0);
  });
});

describe("path helpers", () => {
  it("dataDir returns .context-kit under root", () => {
    expect(dataDir("/my/project")).toBe("/my/project/.context-kit");
  });
  it("mapPath correct", () => {
    expect(mapPath("/my/project")).toBe("/my/project/.context-kit/repo-map.json");
  });
  it("guardConfigPath correct", () => {
    expect(guardConfigPath("/my/project")).toBe("/my/project/.context-kit/guard-config.json");
  });
});

describe("cli entry", () => {
  it("does not run main when imported under a test runner", () => {
    const previous = process.argv;
    process.argv = [
      "node",
      "jest",
      "--config",
      "jest.config.json",
      "src/__tests__/project.spec.ts",
    ];
    const exitSpy = jest.spyOn(process, "exit").mockImplementation(((code?: number) => {
      throw new Error(`exit ${code}`);
    }) as typeof process.exit);
    expect(() => {
      jest.isolateModules(() => {
        require("../cli");
      });
    }).not.toThrow();
    expect(exitSpy).not.toHaveBeenCalled();
    process.argv = previous;
    exitSpy.mockRestore();
  });
});

describe("init", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = makeTestDir("ck-test-");
    fs.writeFileSync(path.join(tmpDir, "package.json"), "{}");
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("creates mcp.json and hooks.json", () => {
    const { runInit } = require("../cli");
    runInit({ root: tmpDir });
    const mcp = JSON.parse(fs.readFileSync(path.join(tmpDir, ".cursor", "mcp.json"), "utf-8"));
    expect(mcp.mcpServers["context-kit"]).toBeDefined();
    const hooks = JSON.parse(fs.readFileSync(path.join(tmpDir, ".cursor", "hooks.json"), "utf-8"));
    expect(hooks.hooks.preToolUse).toBeDefined();
  });

  it("merges without clobbering existing mcp.json", () => {
    const { runInit } = require("../cli");
    const cursorDir = path.join(tmpDir, ".cursor");
    fs.mkdirSync(cursorDir, { recursive: true });
    fs.writeFileSync(
      path.join(cursorDir, "mcp.json"),
      JSON.stringify({ mcpServers: { "my-server": { command: "my-cmd" } } }),
    );
    runInit({ root: tmpDir });
    const mcp = JSON.parse(fs.readFileSync(path.join(cursorDir, "mcp.json"), "utf-8"));
    expect(mcp.mcpServers["my-server"]).toBeDefined();
    expect(mcp.mcpServers["context-kit"]).toBeDefined();
  });

  it("is idempotent", () => {
    const { runInit } = require("../cli");
    runInit({ root: tmpDir });
    runInit({ root: tmpDir });
    const hooks = JSON.parse(fs.readFileSync(path.join(tmpDir, ".cursor", "hooks.json"), "utf-8"));
    const unique = new Set(hooks.hooks.preToolUse.map((e: any) => JSON.stringify(e)));
    expect(unique.size).toBe(hooks.hooks.preToolUse.length);
  });

  it("creates .cursorignore with repo-map.json", () => {
    const { runInit } = require("../cli");
    runInit({ root: tmpDir });
    const cursorignore = fs.readFileSync(path.join(tmpDir, ".cursorignore"), "utf-8");
    expect(cursorignore).toContain(".context-kit/repo-map.json");
  });

  it("appends to existing .gitignore", () => {
    const { runInit } = require("../cli");
    fs.writeFileSync(path.join(tmpDir, ".gitignore"), "node_modules/\n");
    runInit({ root: tmpDir });
    const gitignore = fs.readFileSync(path.join(tmpDir, ".gitignore"), "utf-8");
    expect(gitignore).toContain(".context-kit/token-usage.jsonl");
    expect(gitignore).toContain("node_modules/");
  });

  it("creates context-kit.mdc rule with alwaysApply frontmatter", () => {
    const { runInit } = require("../cli");
    runInit({ root: tmpDir });
    const rulePath = path.join(tmpDir, ".cursor", "rules", "context-kit.mdc");
    expect(fs.existsSync(rulePath)).toBe(true);
    const content = fs.readFileSync(rulePath, "utf-8");
    expect(content).toContain("alwaysApply: true");
    expect(content).toContain("---");
    expect(content).toContain("build_context_bundle");
    expect(content).toContain("await tool");
    expect(content).toContain("Never poll terminal output files");
    expect(content).toContain("unless it was modified");
    expect(content).toContain("one complete edit");
    expect(content).toContain("several routes in one call");
    expect(content).toContain("names");
    expect(content).toContain("final check");
    expect(content).toContain("own verification rules");
    expect(content).not.toContain("Do not run the whole repository suite");
  });

  it("includes beforeMCPExecution with guard in hooks.json", () => {
    const { runInit } = require("../cli");
    runInit({ root: tmpDir });
    const hooks = JSON.parse(fs.readFileSync(path.join(tmpDir, ".cursor", "hooks.json"), "utf-8"));
    expect(hooks.hooks.beforeMCPExecution).toBeDefined();
    const cmds = hooks.hooks.beforeMCPExecution.map((h: any) => h.command);
    expect(cmds.some((c: string) => c.includes("guard"))).toBe(true);
    expect(cmds.some((c: string) => c.includes("token-hook"))).toBe(true);
  });
});

describe("extractMcpToolIdentity", () => {
  it("detects direct MCP tool call", () => {
    const id = extractMcpToolIdentity({
      tool_name: "build_context_bundle",
      mcp_server_name: "context-kit",
    });
    expect(id.isBundleCall).toBe(true);
    expect(id.isContextKit).toBe(true);
    expect(id.toolName).toBe("build_context_bundle");
    expect(id.serverName).toBe("context-kit");
  });

  it("detects CallDynamicTool wrapper (real Cursor payload)", () => {
    const id = extractMcpToolIdentity({
      tool_name: "CallDynamicTool",
      tool_input: {
        namespace: "user-context-kit",
        toolName: "build_context_bundle",
        arguments: { task: "add field", projectRoot: "/project" },
      },
    });
    expect(id.isBundleCall).toBe(true);
    expect(id.isContextKit).toBe(true);
    expect(id.toolName).toBe("build_context_bundle");
    expect(id.serverName).toBe("user-context-kit");
  });

  it("detects CallDynamicTool with tool_name inside tool_input", () => {
    const id = extractMcpToolIdentity({
      tool_name: "CallDynamicTool",
      tool_input: { tool_name: "get_schema", namespace: "context-kit" },
    });
    expect(id.isContextKit).toBe(true);
    expect(id.toolName).toBe("get_schema");
  });

  it("detects CallDynamicTool with name field", () => {
    const id = extractMcpToolIdentity({
      tool_name: "CallDynamicTool",
      tool_input: { name: "list_routes", server: "context-kit" },
    });
    expect(id.isContextKit).toBe(true);
    expect(id.toolName).toBe("list_routes");
  });

  it("returns non-MCP identity for regular tools", () => {
    const id = extractMcpToolIdentity({ tool_name: "Read", tool_input: { path: "/a.ts" } });
    expect(id.isBundleCall).toBe(false);
    expect(id.isContextKit).toBe(false);
    expect(id.toolName).toBe("read");
  });

  it("handles missing fields gracefully", () => {
    const id = extractMcpToolIdentity({});
    expect(id.isBundleCall).toBe(false);
    expect(id.toolName).toBe("");
    expect(id.serverName).toBe("");
  });

  it("detects MCP wrapper variant (CallMcpTool)", () => {
    const id = extractMcpToolIdentity({
      tool_name: "CallMcpTool",
      tool_input: { toolName: "build_context_bundle", namespace: "context-kit" },
    });
    expect(id.isBundleCall).toBe(true);
  });
});
