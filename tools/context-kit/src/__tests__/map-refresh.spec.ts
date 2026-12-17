import * as fs from "fs";
import * as path from "path";
import {
  handlePostToolUse,
  handlePreToolUse,
  handleStop,
  loadConfig,
  loadState,
  noteFileModified,
  saveState,
} from "../guard";
import {
  isStructuralSource,
  MAP_REFRESH_LOCK,
  mapRefreshLockPath,
  requestMapRefresh,
  type MapRefreshSpawn,
} from "../map-refresh";
import { makeTestDir } from "./tmp-dir";

function freshConfig() {
  const config = loadConfig(null);
  return config;
}

function session() {
  return loadState("map-refresh-conv");
}

function recordingSpawn(): {
  calls: Array<{
    command: string;
    args: string[];
    options: Parameters<MapRefreshSpawn>[2];
    unref: boolean;
  }>;
  spawn: MapRefreshSpawn;
} {
  const calls: Array<{
    command: string;
    args: string[];
    options: Parameters<MapRefreshSpawn>[2];
    unref: boolean;
  }> = [];
  const spawn: MapRefreshSpawn = (command, args, options) => {
    const record = { command, args, options, unref: false };
    calls.push(record);
    return {
      unref() {
        record.unref = true;
      },
    };
  };
  return { calls, spawn };
}

describe("isStructuralSource", () => {
  it("matches structural TypeScript suffixes and shared sources", () => {
    const matches = [
      "src/http/widgets.controller.ts",
      "src/widgets.module.ts",
      "src/widgets.schema.ts",
      "src/create-widget.dto.ts",
      "src/widgets.service.port.ts",
      "domain/widgets.service.ts",
      "domain/widgets.mapper.ts",
      "src/auth.guard.ts",
      "src/http/logging.interceptor.ts",
      "packages/shared/src/widget.ts",
      "shared/widget.ts",
      "src\\shared\\widget.ts",
    ];
    for (const file of matches) expect(isStructuralSource(file)).toBe(true);
  });

  it("ignores specs, markdown, and ordinary sources", () => {
    const skipped = [
      "notes/readme.md",
      "src/widgets.service.spec.ts",
      "src/widgets.controller.spec.ts",
      "src/app.tsx",
      "src/util.ts",
      "src/shared.ts",
      "src/shared-utils/item.ts",
    ];
    for (const file of skipped) expect(isStructuralSource(file)).toBe(false);
  });
});

describe("structural edit tracking", () => {
  it("records a structural write and ignores other files", () => {
    const structural = session();
    noteFileModified(structural, "/repo/src/widgets.service.ts");
    expect(structural.structuralEdits).toBe(true);

    const other = session();
    noteFileModified(other, "/repo/notes/readme.md");
    noteFileModified(other, "/repo/src/widgets.service.spec.ts");
    expect(other.structuralEdits).toBe(false);
  });

  it("sets the flag from preToolUse and postToolUse writes and deletes", () => {
    const config = freshConfig();
    const state = session();
    handlePreToolUse(config, state, {
      tool_name: "Delete",
      tool_input: { path: "src/http/widgets.controller.ts" },
    });
    expect(state.structuralEdits).toBe(true);

    const quiet = session();
    handlePostToolUse(config, quiet, {
      tool_name: "StrReplace",
      tool_input: { target_file: "notes/readme.md" },
    });
    expect(quiet.structuralEdits).toBe(false);

    handlePostToolUse(config, quiet, {
      tool_name: "Write",
      tool_input: { file_path: "packages/shared/src/widget.ts" },
    });
    expect(quiet.structuralEdits).toBe(true);
  });

  it("keeps the flag in guard state and treats an old file as false", () => {
    const root = makeTestDir("ck-state-");
    try {
      const state = session();
      state.structuralEdits = true;
      saveState(state, root);
      expect(loadState(state.conversationId, root).structuralEdits).toBe(true);

      const legacy = path.join(root, ".context-kit", "guard-state", "legacy.json");
      fs.writeFileSync(legacy, JSON.stringify({ conversationId: "legacy", toolCallCount: 1 }));
      expect(loadState("legacy", root).structuralEdits).toBe(false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("stop hook map refresh", () => {
  let root: string;

  beforeEach(() => {
    root = makeTestDir("ck-refresh-");
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function stop(auto: boolean | undefined, structural: boolean, spawn: MapRefreshSpawn) {
    const config = freshConfig();
    if (auto !== undefined) config.autoRefreshMapOnStop = auto;
    const state = session();
    state.structuralEdits = structural;
    const result = handleStop(config, state, { status: "completed" }, root, spawn);
    expect(result).toEqual({});
    return result;
  }

  it("spawns a detached refresh once and skips a fresh lock", () => {
    const recorded = recordingSpawn();
    stop(true, true, recorded.spawn);
    expect(recorded.calls).toHaveLength(1);
    expect(recorded.calls[0].options.detached).toBe(true);
    expect(recorded.calls[0].options.stdio).toBe("ignore");
    expect(recorded.calls[0].unref).toBe(true);
    expect(recorded.calls[0].args).toEqual(expect.arrayContaining(["refresh-map", "--root", root]));
    expect(fs.existsSync(mapRefreshLockPath(root))).toBe(true);

    stop(true, true, recorded.spawn);
    expect(recorded.calls).toHaveLength(1);
  });

  it("does not spawn when the flag is off, omitted, or no structural file changed", () => {
    for (const auto of [false, undefined] as const) {
      const recorded = recordingSpawn();
      stop(auto, true, recorded.spawn);
      expect(recorded.calls).toHaveLength(0);
      expect(fs.existsSync(path.join(root, ".context-kit", MAP_REFRESH_LOCK))).toBe(false);
    }
    const recorded = recordingSpawn();
    stop(true, false, recorded.spawn);
    expect(recorded.calls).toHaveLength(0);
  });

  it("replaces a lock older than two minutes", () => {
    const lock = mapRefreshLockPath(root);
    fs.mkdirSync(path.dirname(lock), { recursive: true });
    fs.writeFileSync(lock, String(Date.now() - 3 * 60 * 1000));
    const recorded = recordingSpawn();
    stop(true, true, recorded.spawn);
    expect(recorded.calls).toHaveLength(1);
  });

  it("releases the lock when spawn throws", () => {
    const spawned = requestMapRefresh(root, () => {
      throw new Error("spawn failed");
    });
    expect(spawned).toBe(false);
    expect(fs.existsSync(mapRefreshLockPath(root))).toBe(false);
  });

  it("reads an omitted flag as false and an explicit true as true", () => {
    const omitted = path.join(root, "omitted.json");
    fs.writeFileSync(omitted, JSON.stringify({ enabled: true }));
    expect(loadConfig(omitted).autoRefreshMapOnStop).toBe(false);

    const enabled = path.join(root, "enabled.json");
    fs.writeFileSync(enabled, JSON.stringify({ autoRefreshMapOnStop: true }));
    expect(loadConfig(enabled).autoRefreshMapOnStop).toBe(true);
  });
});
