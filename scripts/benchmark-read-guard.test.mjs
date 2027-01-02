import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_CONFIG,
  MESSAGES,
  decideBeforeReadFile,
  decideGrep,
  decideRead,
  emptyState,
  isSlice,
  markBundleCalled,
} from "./benchmark-read-guard-lib.mjs";

const hook = join(dirname(fileURLToPath(import.meta.url)), "benchmark-read-guard.mjs");

function parentState() {
  return emptyState("conv-parent");
}

describe("read guard decisions", () => {
  it("allows the first full read of a short file and denies a second full read", () => {
    const first = decideRead(parentState(), DEFAULT_CONFIG, {
      path: "src/a.ts",
      sliced: false,
      lineCount: 40,
      event: "preToolUse",
    });
    assert.equal(first.permission, "allow");
    const second = decideRead(first.state, DEFAULT_CONFIG, {
      path: "src/a.ts",
      sliced: false,
      lineCount: 40,
      event: "preToolUse",
    });
    assert.equal(second.permission, "deny");
    assert.equal(second.message, MESSAGES.fullReread);
  });

  it("allows a slice after a full read, and denies the fourth read", () => {
    let state = parentState();
    for (const sliced of [false, true, true]) {
      const result = decideRead(state, DEFAULT_CONFIG, {
        path: "src/a.ts",
        sliced,
        lineCount: 40,
        event: "preToolUse",
      });
      assert.equal(result.permission, "allow");
      state = result.state;
    }
    const fourth = decideRead(state, DEFAULT_CONFIG, {
      path: "src/a.ts",
      sliced: true,
      lineCount: 40,
      event: "preToolUse",
    });
    assert.equal(fourth.permission, "deny");
    assert.match(fourth.message, /already read 3 times/);
  });

  it("denies a full read of a file longer than 300 lines", () => {
    const result = decideRead(parentState(), DEFAULT_CONFIG, {
      path: "src/long.ts",
      sliced: false,
      lineCount: 301,
      event: "preToolUse",
    });
    assert.equal(result.permission, "deny");
    assert.match(result.message, /offset and limit/);
  });

  it("allows a sliced read of a long file", () => {
    const result = decideRead(parentState(), DEFAULT_CONFIG, {
      path: "src/long.ts",
      sliced: true,
      lineCount: 800,
      event: "preToolUse",
    });
    assert.equal(result.permission, "allow");
  });

  it("treats offset or limit as a slice", () => {
    assert.equal(isSlice({ path: "a.ts", offset: 10 }), true);
    assert.equal(isSlice({ path: "a.ts", limit: 20 }), true);
    assert.equal(isSlice({ path: "a.ts" }), false);
  });

  it("replays a preToolUse slice allow on beforeReadFile", () => {
    const allowed = decideRead(parentState(), DEFAULT_CONFIG, {
      path: "src/long.ts",
      sliced: true,
      lineCount: 0,
      event: "preToolUse",
    });
    const replay = decideBeforeReadFile(allowed.state, DEFAULT_CONFIG, {
      path: "src/long.ts",
      lineCount: 800,
    });
    assert.equal(replay.permission, "allow");
  });

  it("caps explorer Read/Grep after the bundle", () => {
    let state = emptyState("conv-explorer");
    state.role = "explorer";
    state = markBundleCalled(state);
    for (let i = 0; i < 5; i += 1) {
      const result =
        i % 2 === 0
          ? decideRead(state, DEFAULT_CONFIG, {
              path: `src/${i}.ts`,
              sliced: true,
              lineCount: 10,
              event: "preToolUse",
            })
          : decideGrep(state, DEFAULT_CONFIG, { event: "preToolUse" });
      assert.equal(result.permission, "allow");
      state = result.state;
    }
    const sixth = decideGrep(state, DEFAULT_CONFIG, { event: "preToolUse" });
    assert.equal(sixth.permission, "deny");
    assert.equal(sixth.message, "return your summary now");
  });

  it("does not cap explorer reads before the bundle", () => {
    let state = emptyState("conv-explorer");
    state.role = "explorer";
    for (let i = 0; i < 6; i += 1) {
      const result = decideRead(state, DEFAULT_CONFIG, {
        path: `src/${i}.ts`,
        sliced: false,
        lineCount: 10,
        event: "preToolUse",
      });
      assert.equal(result.permission, "allow");
      state = result.state;
    }
  });
});

describe("read guard CLI", () => {
  it("denies a second full read and logs the decision", () => {
    const root = mkdtempSync(join(tmpdir(), "read-guard-"));
    mkdirSync(join(root, ".context-kit"), { recursive: true });
    writeFileSync(join(root, ".context-kit", "read-guard.json"), JSON.stringify(DEFAULT_CONFIG));
    writeFileSync(join(root, "short.ts"), "export const n = 1;\n");

    const payload = {
      hook_event_name: "preToolUse",
      conversation_id: "cli-conv",
      tool_name: "Read",
      tool_input: { path: "short.ts" },
    };
    const first = spawnSync("node", [hook], {
      cwd: root,
      env: { ...process.env, CONTEXT_KIT_PROJECT_ROOT: root },
      input: JSON.stringify(payload),
      encoding: "utf8",
    });
    assert.equal(first.status, 0);
    assert.equal(JSON.parse(first.stdout).permission, "allow");

    const second = spawnSync("node", [hook], {
      cwd: root,
      env: { ...process.env, CONTEXT_KIT_PROJECT_ROOT: root },
      input: JSON.stringify(payload),
      encoding: "utf8",
    });
    assert.equal(second.status, 0);
    const denied = JSON.parse(second.stdout);
    assert.equal(denied.permission, "deny");
    assert.match(denied.agent_message, /offset and limit/);

    const state = JSON.parse(
      readFileSync(join(root, ".context-kit", "guard", "cli-conv.json"), "utf8"),
    );
    assert.equal(state.decisions[state.decisions.length - 1].permission, "deny");
  });

  it("fails open on invalid JSON and allows Write", () => {
    const root = mkdtempSync(join(tmpdir(), "read-guard-"));
    const bad = spawnSync("node", [hook], {
      cwd: root,
      env: { ...process.env, CONTEXT_KIT_PROJECT_ROOT: root },
      input: "not-json",
      encoding: "utf8",
    });
    assert.equal(JSON.parse(bad.stdout).permission, "allow");

    const write = spawnSync("node", [hook], {
      cwd: root,
      env: { ...process.env, CONTEXT_KIT_PROJECT_ROOT: root },
      input: JSON.stringify({
        hook_event_name: "preToolUse",
        conversation_id: "cli-write",
        tool_name: "Write",
        tool_input: { path: "short.ts", contents: "x" },
      }),
      encoding: "utf8",
    });
    assert.equal(JSON.parse(write.stdout).permission, "allow");
  });
});
