import * as fs from "fs";
import * as path from "path";
import { findReferences, searchSymbols } from "../mcp-server";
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
