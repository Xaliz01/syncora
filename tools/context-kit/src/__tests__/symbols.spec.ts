import * as fs from "fs";
import * as path from "path";
import {
  findReferences,
  lookupDtos,
  lookupProviders,
  NAME_ARGS_ERROR,
  searchSymbols,
} from "../mcp-server";
import { makeTestDir } from "./tmp-dir";

const MAP = {
  modules: [{ name: "WidgetsModule", file: "domain/widgets/widgets.module.ts" }],
  controllers: [
    {
      name: "WidgetsController",
      basePath: "/widgets",
      file: "http/widgets.controller.ts",
      routes: [
        { method: "GET", path: "", handler: "listWidgets", permissions: ["widgets.read"] },
        { method: "POST", path: "", handler: "createWidget", permissions: [] },
      ],
    },
  ],
  providers: [
    { name: "WidgetsService", file: "domain/widgets/widgets.service.ts", kind: "service" },
    { name: "AbstractWidgetsPort", file: "domain/widgets/ports/widgets.port.ts", kind: "port" },
    { name: "AccessGuard", file: "http/access.guard.ts", kind: "guard" },
  ],
  schemas: [
    {
      name: "WidgetDocument",
      collection: "widgets",
      file: "persistence/widgets/widget.schema.ts",
      fields: [{ name: "title" }, { name: "owner" }],
    },
  ],
  sharedTypes: [
    {
      name: "WidgetView",
      kind: "interface",
      file: "packages/shared/src/widget.ts",
      members: ["title"],
    },
  ],
};

describe("search_symbols", () => {
  it("returns compact matches across the map and can filter by kind", () => {
    const all = searchSymbols(MAP, { query: "widget" });
    const names = (all.matches || []).map((match) => `${match.kind}:${match.name}`);
    expect(names).toEqual(
      expect.arrayContaining([
        "module:WidgetsModule",
        "controller:WidgetsController",
        "route:listWidgets",
        "service:WidgetsService",
        "port:AbstractWidgetsPort",
        "schema:WidgetDocument",
        "interface:WidgetView",
      ]),
    );
    const route = (all.matches || []).find((match) => match.name === "listWidgets");
    expect(route.method).toBe("GET");
    expect(route.path).toBe("/widgets");
    expect(route.file).toBe("http/widgets.controller.ts");
    const schema = (all.matches || []).find((match) => match.kind === "schema");
    expect(schema.fields).toEqual(["title", "owner"]);
    const guards = searchSymbols(MAP, { query: "access", kind: "guard" });
    expect(guards.matches).toEqual([
      { name: "AccessGuard", kind: "guard", file: "http/access.guard.ts" },
    ]);
    expect(searchSymbols(MAP, { query: "" }).error).toBe("query is required");
    expect(searchSymbols(MAP, { query: "widget", limit: 2 }).matches).toHaveLength(2);
  });

  it("matches provider methods, route handlers, and schema or type members", () => {
    const map = {
      ...MAP,
      providers: [
        {
          name: "WidgetsService",
          file: "domain/widgets/widgets.service.ts",
          kind: "service",
          methods: ["renameWidget", "archive"],
        },
      ],
    };
    const method = searchSymbols(map, { query: "renameWidget" });
    expect(method.matches).toEqual([
      {
        name: "renameWidget",
        kind: "method",
        file: "domain/widgets/widgets.service.ts",
        provider: "WidgetsService",
      },
    ]);
    const handler = searchSymbols(MAP, { query: "listWidgets", kind: "handler" });
    expect(handler.matches?.[0]).toEqual(
      expect.objectContaining({ name: "listWidgets", kind: "route", method: "GET" }),
    );
    const field = searchSymbols(MAP, { query: "owner", kind: "field" });
    expect(field.matches).toEqual([
      {
        name: "owner",
        kind: "field",
        file: "persistence/widgets/widget.schema.ts",
        schema: "WidgetDocument",
      },
    ]);
    const member = searchSymbols(MAP, { query: "title" });
    expect(member.matches).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "title", kind: "field", schema: "WidgetDocument" }),
        expect.objectContaining({ name: "title", kind: "member", parent: "WidgetView" }),
      ]),
    );
  });

  it("falls back to a workspace scan when the map has no match", () => {
    const root = makeTestDir("ck-symbol-scan-");
    const rel = "src/keys.ts";
    fs.mkdirSync(path.join(root, "src"), { recursive: true });
    fs.mkdirSync(path.join(root, "node_modules/pkg"), { recursive: true });
    fs.writeFileSync(
      path.join(root, rel),
      "export const WIDGET_READ = 'widgets.read';\nexport function formatWidget() { return WIDGET_READ; }\n",
    );
    fs.writeFileSync(
      path.join(root, "node_modules/pkg/hidden.ts"),
      "export function formatWidget() {}\n",
    );
    const empty = { modules: [], controllers: [], providers: [], schemas: [], sharedTypes: [] };
    const found = searchSymbols(empty, { query: "formatWidget" }, root);
    expect(found.matches).toEqual([
      expect.objectContaining({
        kind: "workspace_match",
        file: rel,
        line: 2,
        snippet: "export function formatWidget() { return WIDGET_READ; }",
      }),
    ]);
    const key = searchSymbols(empty, { query: "widgets.read" }, root);
    expect(key.matches?.[0]).toEqual(
      expect.objectContaining({
        kind: "workspace_match",
        file: rel,
        line: 1,
        snippet: "export const WIDGET_READ = 'widgets.read';",
      }),
    );
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("name arguments", () => {
  it("tells the caller to pass name or names", () => {
    for (const args of [{}, { name: "  " }, { names: [] }, { names: ["  "] }]) {
      expect(lookupDtos({}, "/missing", args).error).toBe(NAME_ARGS_ERROR);
      expect(lookupProviders({}, "/missing", args).error).toBe(NAME_ARGS_ERROR);
    }
  });
});

describe("find_references", () => {
  it("returns exact lines and skips build output and the map directory", () => {
    const root = makeTestDir("ck-refs-");
    const files: Record<string, string> = {
      "src/call.ts": "export function run() {\n  return new WidgetsService();\n}\n",
      "src/other/note.ts": "const name = 'WidgetsServiceExtra';\n",
      "node_modules/pkg/index.ts": "new WidgetsService();\n",
      "dist/out.js": "new WidgetsService();\n",
      ".context-kit/note.ts": "new WidgetsService();\n",
      "coverage/out.ts": "new WidgetsService();\n",
      ".next/out.ts": "new WidgetsService();\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, body);
    }
    const found = findReferences(root, { symbol: "WidgetsService" });
    expect(found.references).toEqual([
      { file: "src/call.ts", line: 2, text: "return new WidgetsService();" },
    ]);
    const scoped = findReferences(root, { symbol: "WidgetsService", scope: "src/other" });
    expect(scoped.references).toEqual([]);
    const limited = findReferences(root, { symbol: "export", limit: 1 });
    expect(limited.references).toHaveLength(1);
    expect(findReferences(root, { symbol: "WidgetsService", scope: "../outside" }).error).toBe(
      "scope must stay inside the project root",
    );
    fs.rmSync(root, { recursive: true, force: true });
  });
});
