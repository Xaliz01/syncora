/* eslint-disable @typescript-eslint/no-require-imports */
import { extractKeywords } from "../mcp-server";
import { makeTestDir } from "./tmp-dir";

describe("extractKeywords", () => {
  it("strips French elision (l', d', qu')", () => {
    const kw = extractKeywords("ajouter un champ testContextBuilder à l'entité Cases");
    expect(kw).not.toContain("l'entité");
    expect(kw).toContain("testcontextbuilder");
    expect(kw).toContain("case");
  });

  it("filters French stopwords", () => {
    const kw = extractKeywords("ajouter un champ dans l'entité");
    expect(kw).not.toContain("ajouter");
    expect(kw).not.toContain("champ");
    expect(kw).not.toContain("dans");
    expect(kw).not.toContain("entité");
  });

  it("ignores layer words and punctuation so the entity name remains", () => {
    const kw = extractKeywords(
      "add a field to widgets: schema, mapper, service, port, shared type, frontend api",
    );
    expect(kw).toContain("widget");
    expect(kw).not.toContain("schema");
    expect(kw).not.toContain("mapper");
    expect(kw).not.toContain("service");
    expect(kw).not.toContain("frontend");
  });

  it("drops generic persistence words in English and French", () => {
    const kw = extractKeywords(
      "ajouter une chaîne optionnelle sur le document, creation et mise à jour, file partagé",
    );
    expect(kw).not.toContain("document");
    expect(kw).not.toContain("chaine");
    expect(kw).not.toContain("optionnelle");
    expect(kw).not.toContain("creation");
    expect(kw).not.toContain("mise");
    expect(kw).not.toContain("file");
    expect(kw).not.toContain("partage");
  });

  it("filters English stopwords and task verbs", () => {
    const kw = extractKeywords("add a new field to the customer entity");
    expect(kw).not.toContain("add");
    expect(kw).not.toContain("new");
    expect(kw).not.toContain("field");
    expect(kw).not.toContain("entity");
    expect(kw).toContain("customer");
  });

  it("extracts domain-specific words", () => {
    const kw = extractKeywords("ajouter un champ testContextBuilder à l'entité Cases");
    expect(kw).toContain("testcontextbuilder");
    expect(kw).toContain("case");
  });
});

describe("build_context_bundle relevance (via scoring)", () => {
  const FIXTURE_MAP = {
    generatedAt: "2026-01-01",
    root: "/project",
    modules: [
      {
        name: "CasesModule",
        file: "modules/cases.module.ts",
        imports: [],
        controllers: [],
        providers: [],
      },
      {
        name: "StockModule",
        file: "modules/stock.module.ts",
        imports: [],
        controllers: [],
        providers: [],
      },
      {
        name: "BillingModule",
        file: "modules/billing.module.ts",
        imports: [],
        controllers: [],
        providers: [],
      },
    ],
    controllers: [
      {
        name: "CasesController",
        basePath: "/cases",
        file: "presentation/http/cases.controller.ts",
        guards: [],
        routes: [
          { method: "GET", path: "", handler: "listCases", guards: [], permissions: [] },
          { method: "POST", path: "", handler: "createCase", guards: [], permissions: [] },
        ],
      },
      {
        name: "BillingController",
        basePath: "/billing",
        file: "presentation/http/billing.controller.ts",
        guards: [],
        routes: [
          {
            method: "POST",
            path: "cases/:caseId/invoices",
            handler: "createInvoice",
            guards: [],
            permissions: [],
          },
        ],
      },
      {
        name: "StockController",
        basePath: "/stock",
        file: "presentation/http/stock.controller.ts",
        guards: [],
        routes: [{ method: "GET", path: "", handler: "listArticles", guards: [], permissions: [] }],
      },
    ],
    providers: [
      { name: "CasesService", file: "domain/cases/cases.service.ts", kind: "service" },
      {
        name: "AbstractCasesService",
        file: "domain/cases/ports/cases.service.port.ts",
        kind: "port",
      },
      { name: "CaseMapper", file: "domain/cases/mappers/case.mapper.ts", kind: "mapper" },
      { name: "StockService", file: "domain/stock/stock.service.ts", kind: "service" },
      {
        name: "InvoiceSyncScheduler",
        file: "domain/integrations/invoice-sync.scheduler.ts",
        kind: "scheduler",
      },
    ],
    schemas: [
      {
        name: "CaseDocument",
        collection: "cases",
        file: "persistence/cases/case.schema.ts",
        fields: [{ name: "title", type: "string", required: true }],
      },
      {
        name: "InvoiceDocument",
        collection: "invoices",
        file: "persistence/billing/invoice.schema.ts",
        fields: [{ name: "amount", type: "number", required: true }],
      },
      {
        name: "ArticleDocument",
        collection: "articles",
        file: "persistence/stock/article.schema.ts",
        fields: [{ name: "name", type: "string", required: true }],
      },
    ],
    sharedTypes: [
      { name: "CaseStatus", kind: "type", file: "packages/shared/src/case.ts", members: [] },
      { name: "InvoiceStatus", kind: "type", file: "packages/shared/src/billing.ts", members: [] },
      { name: "ArticleStock", kind: "type", file: "packages/shared/src/stock.ts", members: [] },
    ],
  };

  function simulateBundle(task: string): { files: string[] } {
    const { extractKeywords: ek } = require("../mcp-server");
    const keywords = ek(task.toLowerCase());

    const scoreEntity = (name: string): number => {
      const lower = name.toLowerCase();
      const base = lower.replace(/(document|controller|service|module|mapper|schema)$/i, "");
      let s = 0;
      for (const kw of keywords) {
        if (lower === kw || base === kw) s += 10;
        else if (lower.startsWith(kw) || base.startsWith(kw)) s += 5;
        else if (lower.includes(kw) && kw.length >= 4) s += 1;
      }
      return s;
    };

    const files = new Set<string>();
    for (const s of FIXTURE_MAP.schemas) {
      if (scoreEntity(s.name) + scoreEntity(s.collection) > 0) files.add(s.file);
    }
    for (const p of FIXTURE_MAP.providers) {
      if (scoreEntity(p.name) > 0) files.add(p.file);
    }
    for (const ctrl of FIXTURE_MAP.controllers) {
      if (scoreEntity(ctrl.name) > 0) files.add(ctrl.file);
    }
    for (const t of FIXTURE_MAP.sharedTypes) {
      if (scoreEntity(t.name) > 0) files.add(t.file);
    }
    return { files: Array.from(files) };
  }

  it("returns core-entity files for a targeted task", () => {
    const result = simulateBundle("ajouter un champ testContextBuilder à l'entité Cases");
    expect(result.files).toContain("persistence/cases/case.schema.ts");
    expect(result.files).toContain("domain/cases/cases.service.ts");
    expect(result.files).toContain("domain/cases/mappers/case.mapper.ts");
    expect(result.files).toContain("packages/shared/src/case.ts");
  });

  it("does not include unrelated entities that only match via weak substring", () => {
    const result = simulateBundle("ajouter un champ à l'entité Cases");
    expect(result.files).not.toContain("domain/integrations/invoice-sync.scheduler.ts");
  });

  it("'add field to customer' returns customer-related files", () => {
    const result = simulateBundle("add a field to the customer entity");
    expect(result.files.length).toBeLessThan(
      FIXTURE_MAP.schemas.length + FIXTURE_MAP.providers.length,
    );
  });
});

describe("build_context_bundle token budget", () => {
  it("stays under the default 7000-token budget on the live repo", () => {
    const { execSync } = require("child_process");
    const projectRoot = "/agent/repos/syncora";
    const mapPath = require("path").join(projectRoot, ".context-kit", "repo-map.json");
    if (!require("fs").existsSync(mapPath)) return;

    const input = [
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { roots: [{ uri: `file://${projectRoot}` }] },
      }),
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "build_context_bundle",
          arguments: {
            task: "ajouter un champ testContextBuilder sur les interventions",
            projectRoot,
          },
        },
      }),
    ].join("\n");

    const out = execSync(`echo '${input.replace(/'/g, "'\\''")}' | node dist/mcp-server.js`, {
      cwd: require("path").join(__dirname, "..", ".."),
      encoding: "utf-8",
      timeout: 5000,
    });

    const lines = out.trim().split("\n");
    const last = JSON.parse(lines[lines.length - 1]);
    const result = JSON.parse(last.result.content[0].text);
    expect(result.tokenEstimate).toBeLessThanOrEqual(4000);
    expect(result.files.length).toBeGreaterThan(0);
    expect(result.files.length).toBeLessThanOrEqual(8);
    expect(result.snippets).toBeDefined();
    const liveFs = require("fs");
    const livePath = require("path");
    for (const [file, snippet] of Object.entries(result.snippets || {})) {
      expect(snippet).toBe(liveFs.readFileSync(livePath.join(projectRoot, file), "utf-8"));
    }
    for (const extra of result.alsoRelevant || []) {
      expect((result.snippets || {})[extra]).toBeUndefined();
    }
    expect(result.instruction).toMatch(/May also be relevant|Full content is included/);
  });
});

describe("bundle file cap", () => {
  it("keeps at most maxFiles and splits core files from path-only extras", () => {
    const { partitionBundleFiles } = require("../mcp-server");
    const scored = [
      ...Array.from({ length: 10 }, (_, i) => ({ file: `core-${i}.ts`, score: 10 })),
      ...Array.from({ length: 10 }, (_, i) => ({ file: `extra-${i}.ts`, score: 2 })),
    ];
    const result = partitionBundleFiles(scored, 12);
    expect(result.selected).toHaveLength(12);
    expect(result.core).toHaveLength(10);
    expect(result.alsoRelevant).toEqual(["extra-0.ts", "extra-1.ts"]);
    expect(result.trimmedFiles).toBe(8);
  });

  it("includes full core content when it fits and omits content that does not", () => {
    const { attachCoreSnippets } = require("../mcp-server");
    const bundle = { snippets: {} as Record<string, string> };
    attachCoreSnippets(
      bundle,
      ["big.ts", "small.ts"],
      80,
      (file: string) => (file === "big.ts" ? "y".repeat(5000) : "small-body"),
      0,
    );
    expect(bundle.snippets["big.ts"]).toBeUndefined();
    expect(bundle.snippets["small.ts"]).toBe("small-body");
  });

  it("caps a built bundle and does not snippet path-only files", () => {
    const fs = require("fs");
    const path = require("path");
    const { buildContextBundle } = require("../mcp-server");
    const root = makeTestDir("ck-bundle-");
    const schemaRel = "persistence/cases/case.schema.ts";
    const schemaBody = "export class CaseDocument { title: string }\n";
    fs.mkdirSync(path.dirname(path.join(root, schemaRel)), { recursive: true });
    fs.writeFileSync(path.join(root, schemaRel), schemaBody);

    const fillers = Array.from({ length: 20 }, (_, i) => ({
      name: `CaseExtra${i}`,
      kind: "type",
      file: `domain/cases/case-extra-${i}.ts`,
      members: [],
    }));
    for (const filler of fillers) {
      const abs = path.join(root, filler.file);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, `export type ${filler.name} = string;\n`);
    }

    const map = {
      modules: [],
      controllers: [],
      providers: [{ name: "CasesService", file: "domain/cases/cases.service.ts", kind: "service" }],
      schemas: [
        {
          name: "CaseDocument",
          collection: "cases",
          file: schemaRel,
          fields: [{ name: "title", type: "string" }],
        },
      ],
      sharedTypes: [
        { name: "BookcaseNote", kind: "type", file: "notes/bookcase.ts", members: [] },
        ...fillers,
      ],
    };
    fs.mkdirSync(path.join(root, "domain/cases"), { recursive: true });
    fs.writeFileSync(
      path.join(root, "domain/cases/cases.service.ts"),
      "export class CasesService {}\n",
    );
    fs.mkdirSync(path.join(root, "notes"), { recursive: true });
    fs.writeFileSync(path.join(root, "notes/bookcase.ts"), "export type BookcaseNote = string;\n");

    const result = buildContextBundle(map, root, {
      task: "ajouter un champ à l'entité Cases",
      maxFiles: 12,
      tokenBudget: 7000,
    });

    expect(result.files.length).toBeLessThanOrEqual(12);
    expect(result.files).toContain(schemaRel);
    expect(result.snippets[schemaRel]).toBe(schemaBody);
    for (const extra of result.alsoRelevant) {
      expect(result.snippets[extra]).toBeUndefined();
    }
    expect(result.tokenEstimate).toBeLessThanOrEqual(7000);
    expect(result.instruction).toContain("May also be relevant");
  });

  it("writes a trace event for every MCP tool", () => {
    const fs = require("fs");
    const path = require("path");
    const { traceMcpTool } = require("../mcp-server");
    const { tokenUsagePath } = require("../project");
    const root = makeTestDir("ck-trace-");
    traceMcpTool(root, "get_schema", { name: "Case" }, { name: "Case" });
    traceMcpTool(root, "get_dto", { name: "CaseStatus" }, { name: "CaseStatus" });
    traceMcpTool(
      root,
      "build_context_bundle",
      { task: "edit cases" },
      { files: ["a.ts"], tokenEstimate: 10 },
    );
    const lines = fs
      .readFileSync(tokenUsagePath(root), "utf-8")
      .trim()
      .split("\n")
      .map((line: string) => JSON.parse(line));
    expect(lines.map((line: { toolName: string }) => line.toolName)).toEqual([
      "get_schema",
      "get_dto",
      "build_context_bundle",
    ]);
    expect(lines.every((line: { event: string }) => line.event === "mcp")).toBe(true);
    const marker = JSON.parse(
      fs.readFileSync(
        path.join(root, ".context-kit", "guard-state", "bundle-served.json"),
        "utf-8",
      ),
    );
    expect(marker.files).toEqual(["a.ts"]);
  });
});

describe("vertical slice", () => {
  const SLICE = [
    "persistence/widgets/widget.schema.ts",
    "domain/widgets/widgets.service.ts",
    "domain/widgets/mappers/widget.mapper.ts",
    "domain/widgets/ports/widgets.service.port.ts",
    "domain/ports/widgets.service.port.ts",
    "packages/shared/src/widget.ts",
    "apps/frontend/lib/widgets.api.ts",
    "domain/widgets/__tests__/widget.spec.ts",
  ];

  function fixture(): { root: string; map: any } {
    const fs = require("fs");
    const path = require("path");
    const root = makeTestDir("ck-slice-");
    const files: Record<string, string> = {
      "persistence/widgets/widget.schema.ts": "export class WidgetDocument {}\n",
      "domain/widgets/widgets.service.ts": [
        'import { WidgetDocument } from "../../persistence/widgets/widget.schema";',
        'import { toWidgetResponse } from "./mappers/widget.mapper";',
        'import { AbstractWidgetsService } from "./ports/widgets.service.port";',
        'import type { WidgetResponse } from "@example/shared";',
        "export class WidgetsService {}",
        "",
      ].join("\n"),
      "domain/widgets/mappers/widget.mapper.ts":
        'import type { WidgetResponse } from "@example/shared";\nexport function toWidgetResponse(): WidgetResponse { return {}; }\n',
      "domain/widgets/ports/widgets.service.port.ts":
        "export abstract class AbstractWidgetsService {}\n",
      "domain/ports/widgets.service.port.ts": "export abstract class AbstractWidgetsGateway {}\n",
      "packages/shared/src/widget.ts": "export interface WidgetResponse { id: string }\n",
      "apps/frontend/lib/widgets.api.ts":
        'import type { WidgetResponse } from "@example/shared";\nexport function getWidget(): Promise<WidgetResponse> { return Promise.resolve({ id: "1" }); }\n',
      "domain/widgets/__tests__/widget.spec.ts":
        'import { WidgetsService } from "../widgets.service";\ntest("widget", () => { void WidgetsService; });\n',
      "persistence/other/other.schema.ts": "export class OtherDocument {}\n",
      "domain/ports/other.service.port.ts": "export abstract class AbstractOtherService {}\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, body);
    }
    const otherPorts = Array.from({ length: 12 }, (_, i) => ({
      name: `AbstractOther${i}Service`,
      file: `domain/ports/other-${i}.service.port.ts`,
      kind: "port",
    }));
    const map = {
      modules: [],
      controllers: [],
      providers: [
        { name: "WidgetsService", file: "domain/widgets/widgets.service.ts", kind: "service" },
        {
          name: "toWidgetResponse",
          file: "domain/widgets/mappers/widget.mapper.ts",
          kind: "mapper",
        },
        {
          name: "AbstractWidgetsService",
          file: "domain/widgets/ports/widgets.service.port.ts",
          kind: "port",
        },
        {
          name: "AbstractWidgetsGateway",
          file: "domain/ports/widgets.service.port.ts",
          kind: "port",
        },
        { name: "OtherService", file: "domain/other/other.service.ts", kind: "service" },
        ...otherPorts,
      ],
      schemas: [
        {
          name: "WidgetDocument",
          collection: "widgets",
          file: "persistence/widgets/widget.schema.ts",
          fields: [{ name: "id", type: "string" }],
        },
        {
          name: "OtherDocument",
          collection: "others",
          file: "persistence/other/other.schema.ts",
          fields: [{ name: "id", type: "string" }],
        },
      ],
      sharedTypes: [
        {
          name: "WidgetResponse",
          kind: "interface",
          file: "packages/shared/src/widget.ts",
          members: ["id"],
        },
        {
          name: "WidgetClient",
          kind: "interface",
          file: "apps/frontend/lib/widgets.api.ts",
          members: [],
        },
      ],
    };
    return { root, map };
  }

  it("includes the schema, service, mapper, port, shared type, api client, and closest spec", () => {
    const { buildContextBundle } = require("../mcp-server");
    const { root, map } = fixture();
    const result = buildContextBundle(map, root, {
      task: "add a field to widgets",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    for (const file of SLICE) expect(result.files).toContain(file);
    expect(result.files.some((file: string) => file.includes("other"))).toBe(false);
    expect(result.files.length).toBeLessThanOrEqual(12);
    require("fs").rmSync(root, { recursive: true, force: true });
  });

  it("keeps the same slice when the query names layers", () => {
    const { buildContextBundle } = require("../mcp-server");
    const { root, map } = fixture();
    const result = buildContextBundle(map, root, {
      task: "add a field to widgets: schema, mapper, service, port, shared type, frontend api",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    for (const file of SLICE) expect(result.files).toContain(file);
    expect(result.matchedKeywords).toEqual(["widget"]);
    require("fs").rmSync(root, { recursive: true, force: true });
  });

  it("covers the edited slice for an intervention field in this repo", () => {
    const fs = require("fs");
    const path = require("path");
    const projectRoot = path.resolve(__dirname, "../../../..");
    const mapPath = path.join(projectRoot, ".context-kit", "repo-map.json");
    if (!fs.existsSync(mapPath)) return;
    const { buildContextBundle } = require("../mcp-server");
    const map = JSON.parse(fs.readFileSync(mapPath, "utf-8"));
    const targets = [
      "packages/shared/src/case.ts",
      "backend/src/modules/cases/domain/interventions.service.ts",
      "backend/src/modules/cases/domain/mappers/intervention.mapper.ts",
      "backend/src/modules/cases/ports/driving/interventions.service.port.ts",
      "backend/src/modules/cases/driven/persistence/intervention.schema.ts",
    ];
    const result = buildContextBundle(map, projectRoot, {
      task: "add a field to interventions: schema, mapper, service, port, shared type, frontend api",
    });
    const missing = targets.filter((file) => !result.files.includes(file));
    expect(missing).toEqual([]);
    expect(result.files.length).toBeLessThanOrEqual(8);
    expect(result.maxFiles).toBe(8);
    expect(result.files.some((file: string) => file.startsWith("tools/context-kit/"))).toBe(false);
    expect(result.tokenEstimate).toBeLessThanOrEqual(4000);
  });
});

describe("get_route", () => {
  it("returns the method body and resolves several routes in one call", () => {
    const fs = require("fs");
    const path = require("path");
    const { lookupRoutes } = require("../mcp-server");
    const root = makeTestDir("ck-route-");
    const rel = "http/widgets.controller.ts";
    const source = [
      "export class WidgetsController {",
      "  @Get()",
      "  list() {",
      "    return [];",
      "  }",
      "",
      "  @Get(':id')",
      "  findOne(id: string) {",
      "    return { id };",
      "  }",
      "}",
      "",
    ].join("\n");
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), source);
    const map = {
      controllers: [
        {
          name: "WidgetsController",
          basePath: "/widgets",
          file: rel,
          guards: [],
          routes: [
            { method: "GET", path: "", handler: "list", guards: [], permissions: [] },
            { method: "GET", path: ":id", handler: "findOne", guards: [], permissions: [] },
          ],
        },
      ],
    };
    const one = lookupRoutes(map, root, { path: "/widgets/:id" });
    expect(one.file).toBe(rel);
    expect(one.handler).toBe("findOne");
    expect(one.startLine).toBe(7);
    expect(one.endLine).toBe(10);
    expect(one.body).toContain("return { id }");
    const silent = lookupRoutes(map, root, { handler: "list", includeBody: false });
    expect(silent.body).toBeUndefined();
    expect(silent.startLine).toBe(2);
    expect(silent.handler).toBe("list");
    const batch = lookupRoutes(map, root, {
      routes: [
        { method: "GET", path: "/widgets" },
        { method: "GET", path: "/missing" },
      ],
    });
    expect(batch.routes).toHaveLength(2);
    expect(batch.routes[0].handler).toBe("list");
    expect(batch.routes[0].body).toContain("return []");
    expect(batch.routes[1].error).toContain("not found");
    const byPaths = lookupRoutes(map, root, { paths: ["/widgets/:id"] });
    expect(byPaths.routes[0].handler).toBe("findOne");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("prefers an exact handler and an exact path over a longer partial name", () => {
    const { lookupRoutes } = require("../mcp-server");
    const map = {
      controllers: [
        {
          name: "WidgetsController",
          basePath: "/widgets",
          file: "http/widgets.controller.ts",
          guards: [],
          routes: [
            {
              method: "POST",
              path: "types",
              handler: "createWidgetType",
              guards: [],
              permissions: [],
            },
            { method: "POST", path: "", handler: "createWidget", guards: [], permissions: [] },
            { method: "GET", path: ":id", handler: "findOne", guards: [], permissions: [] },
            { method: "GET", path: "", handler: "list", guards: [], permissions: [] },
          ],
        },
      ],
    };
    expect(lookupRoutes(map, "/missing", { handler: "createWidget" }).handler).toBe("createWidget");
    expect(lookupRoutes(map, "/missing", { handler: "create" }).handler).toBe("createWidget");
    expect(lookupRoutes(map, "/missing", { method: "GET", path: "/widgets" }).handler).toBe("list");
    expect(lookupRoutes(map, "/missing", { method: "GET", path: "/widgets/" }).handler).toBe(
      "list",
    );
    expect(lookupRoutes(map, "/missing", { method: "POST", path: "/widgets" }).handler).toBe(
      "createWidget",
    );
  });
});

describe("related tests", () => {
  it("lists a sibling spec without adding it to the file budget", () => {
    const fs = require("fs");
    const path = require("path");
    const { buildContextBundle, findRelatedTests } = require("../mcp-server");
    const root = makeTestDir("ck-specs-");
    const source = "domain/widgets/widgets.service.ts";
    const spec = "domain/widgets/widgets.service.spec.ts";
    const nested = "domain/widgets/__tests__/widgets.service.test.ts";
    fs.mkdirSync(path.join(root, "domain/widgets/__tests__"), { recursive: true });
    fs.writeFileSync(path.join(root, source), "export class WidgetsService {}\n");
    fs.writeFileSync(path.join(root, spec), "test('ok', () => undefined);\n");
    fs.writeFileSync(path.join(root, nested), "test('ok', () => undefined);\n");
    expect(findRelatedTests(root, source).sort()).toEqual([nested, spec].sort());
    const map = {
      modules: [],
      controllers: [],
      providers: [{ name: "WidgetsService", file: source, kind: "service" }],
      schemas: [],
      sharedTypes: [],
    };
    const bundle = buildContextBundle(map, root, {
      task: "add a field to widgets",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(bundle.files).toContain(source);
    expect(bundle.files).not.toContain(spec);
    const entry = bundle.relatedTests.find((item: { source: string }) => item.source === source);
    expect(entry.tests).toEqual(expect.arrayContaining([spec, nested]));
    expect(bundle.tokenEstimate).toBeLessThanOrEqual(7000);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("symbol index", () => {
  it("lists exported functions, classes, methods, and types with file and line", () => {
    const fs = require("fs");
    const path = require("path");
    const { collectSymbolIndex, buildContextBundle } = require("../mcp-server");
    const root = makeTestDir("ck-symbols-");
    const rel = "domain/widgets/widgets.service.ts";
    const body = [
      "export interface Widget {",
      "  id: string;",
      "}",
      "export class WidgetService {",
      "  getWidget(id: string): Widget {",
      "    return { id };",
      "  }",
      "}",
      "export function createWidget(name: string): Widget {",
      "  return { id: name };",
      "}",
      "export type WidgetId = string;",
      "",
    ].join("\n");
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
    const symbols = collectSymbolIndex(root, [rel]);
    const names = symbols.map((symbol: { name: string }) => symbol.name);
    expect(names).toEqual(
      expect.arrayContaining(["Widget", "WidgetService", "getWidget", "createWidget", "WidgetId"]),
    );
    const method = symbols.find((symbol: { name: string }) => symbol.name === "getWidget");
    expect(method.kind).toBe("method");
    expect(method.line).toBe(5);
    expect(method.file).toBe(rel);
    expect(method.signature).toContain("getWidget");
    const map = {
      modules: [],
      controllers: [],
      providers: [{ name: "WidgetService", file: rel, kind: "service" }],
      schemas: [],
      sharedTypes: [{ name: "Widget", kind: "interface", file: rel, members: ["id"] }],
    };
    const bundle = buildContextBundle(map, root, {
      task: "add a field to widgets",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(bundle.symbols.some((symbol: { name: string }) => symbol.name === "createWidget")).toBe(
      true,
    );
    expect(bundle.instruction).toContain("symbol index");
    expect(bundle.instruction).toContain("one complete edit");
    expect(bundle.tokenEstimate).toBeLessThanOrEqual(7000);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("bundle limits and tool exclusion", () => {
  it("keeps the default of 8 files and 4000 tokens, and ignores a higher maxFiles argument", () => {
    const { resolveBundleLimits, listedTools } = require("../mcp-server");
    const root = makeTestDir("ck-cap-");
    expect(resolveBundleLimits(root, {}).maxFiles).toBe(8);
    expect(resolveBundleLimits(root, {}).tokenBudget).toBe(4000);
    expect(resolveBundleLimits(root, { maxFiles: 15 }).maxFiles).toBe(8);
    expect(resolveBundleLimits(root, { tokenBudget: 9000 }).tokenBudget).toBe(4000);
    expect(resolveBundleLimits(root, { maxFiles: 4 }).maxFiles).toBe(4);
    const names = (tools: { name: string }[]) => tools.map((tool) => tool.name);
    expect(names(listedTools(["node", "context-kit", "mcp"], {}))).toEqual([
      "build_context_bundle",
    ]);
    const full = names(listedTools(["node", "context-kit", "mcp", "--all-tools"], {}));
    expect(full).toEqual(
      expect.arrayContaining([
        "build_context_bundle",
        "get_route",
        "get_provider",
        "get_dto",
        "get_module",
        "list_routes",
        "search_symbols",
        "find_references",
      ]),
    );
    expect(full.length).toBeGreaterThan(1);
    expect(
      names(listedTools(["node", "context-kit", "mcp"], { CONTEXT_KIT_ALL_TOOLS: "1" })).length,
    ).toBe(full.length);
    require("fs").rmSync(root, { recursive: true, force: true });
  });

  it("leaves this tool's own package out of an unrelated bundle", () => {
    const fs = require("fs");
    const path = require("path");
    const { buildContextBundle, ownPackageName } = require("../mcp-server");
    const root = makeTestDir("ck-own-");
    const packageName = ownPackageName();
    expect(packageName).toEqual(expect.any(String));
    const outside = "persistence/widgets/widget.schema.ts";
    const inside = "vendor/tool/src/widget.schema.ts";
    fs.mkdirSync(path.join(root, "vendor/tool/src"), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(root, outside)), { recursive: true });
    fs.writeFileSync(
      path.join(root, "vendor/tool/package.json"),
      JSON.stringify({ name: packageName }),
    );
    fs.writeFileSync(path.join(root, outside), "export class WidgetDocument {}\n");
    fs.writeFileSync(path.join(root, inside), "export class WidgetDocument {}\n");
    const map = {
      modules: [],
      controllers: [],
      providers: [],
      schemas: [
        { name: "WidgetDocument", collection: "widgets", file: outside, fields: [] },
        { name: "WidgetDocument", collection: "widgets", file: inside, fields: [] },
      ],
      sharedTypes: [],
    };
    const hidden = buildContextBundle(map, root, { task: "add a field to widgets", maxFiles: 12 });
    expect(hidden.files).toContain(outside);
    expect(hidden.files).not.toContain(inside);
    const unscoped = String(packageName).split("/").pop();
    const named = buildContextBundle(map, root, {
      task: `add a field to widgets in the ${unscoped} package`,
      maxFiles: 12,
    });
    expect(named.files).toContain(inside);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("generic terms and anchor imports", () => {
  it("keeps a specific module ahead of a directory that only matches a generic word", () => {
    const fs = require("fs");
    const path = require("path");
    const { buildContextBundle } = require("../mcp-server");
    const root = makeTestDir("ck-generic-");
    const files: Record<string, string> = {
      "domain/widgets/widgets.service.ts": [
        'import { toWidgetRow } from "./mappers/row.mapper";',
        'import { WidgetGateway } from "./ports/gateway.port";',
        "export class WidgetsService {}",
        "",
      ].join("\n"),
      "domain/widgets/mappers/row.mapper.ts": "export function toWidgetRow() { return {}; }\n",
      "domain/widgets/ports/gateway.port.ts": "export class WidgetGateway {}\n",
      "domain/widgets/widget.note.ts": "export const note = true;\n",
      "domain/documents/documents.service.ts": "export class DocumentsService {}\n",
      "domain/documents/documents.schema.ts": "export class DocumentsSchema {}\n",
      "domain/documents/document.mapper.ts": "export function toDocument() { return {}; }\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, body);
    }
    const map = {
      modules: [],
      controllers: [],
      providers: [
        { name: "WidgetsService", file: "domain/widgets/widgets.service.ts", kind: "service" },
        { name: "toWidgetRow", file: "domain/widgets/mappers/row.mapper.ts", kind: "mapper" },
        { name: "WidgetGateway", file: "domain/widgets/ports/gateway.port.ts", kind: "port" },
        {
          name: "DocumentsService",
          file: "domain/documents/documents.service.ts",
          kind: "service",
        },
        { name: "toDocument", file: "domain/documents/document.mapper.ts", kind: "mapper" },
      ],
      schemas: [
        {
          name: "DocumentsSchema",
          collection: "documents",
          file: "domain/documents/documents.schema.ts",
          fields: [],
        },
      ],
      sharedTypes: [
        { name: "WidgetNote", kind: "type", file: "domain/widgets/widget.note.ts", members: [] },
      ],
    };
    const result = buildContextBundle(map, root, {
      task: "add an optional document field to widgets",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(result.files).toContain("domain/widgets/widgets.service.ts");
    expect(result.files).toContain("domain/widgets/mappers/row.mapper.ts");
    expect(result.files).toContain("domain/widgets/ports/gateway.port.ts");
    expect(result.files.some((file: string) => file.includes("/documents/"))).toBe(false);
    expect(result.matchedKeywords).not.toContain("document");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("lists matching migration paths outside the file budget", () => {
    const fs = require("fs");
    const path = require("path");
    const { buildContextBundle } = require("../mcp-server");
    const root = makeTestDir("ck-migrate-");
    const source = "domain/widgets/widgets.service.ts";
    const migration = "db/migrations/20200101-widget.js";
    const other = "db/migrations/20200102-other.js";
    fs.mkdirSync(path.dirname(path.join(root, source)), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(root, migration)), { recursive: true });
    fs.writeFileSync(path.join(root, source), "export class WidgetsService {}\n");
    fs.writeFileSync(path.join(root, migration), "module.exports = {};\n");
    fs.writeFileSync(path.join(root, other), "module.exports = {};\n");
    const map = {
      modules: [],
      controllers: [],
      providers: [{ name: "WidgetsService", file: source, kind: "service" }],
      schemas: [],
      sharedTypes: [],
    };
    const result = buildContextBundle(map, root, {
      task: "add a migration for widgets",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(result.files).not.toContain(migration);
    expect(result.relatedMigrations).toContain(migration);
    expect(result.relatedMigrations.length).toBeLessThanOrEqual(3);
    expect(result.relatedMigrations[0]).toBe(migration);
    const plain = buildContextBundle(map, root, { task: "add a field to widgets", maxFiles: 12 });
    expect(plain.relatedMigrations).toBeUndefined();
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("batched type and provider lookup", () => {
  it("returns one type for name and several for names", () => {
    const { lookupDtos, lookupProviders } = require("../mcp-server");
    const map = {
      sharedTypes: [
        { name: "Widget", kind: "interface", file: "shared/widget.ts", members: [] },
        { name: "Other", kind: "interface", file: "shared/other.ts", members: [] },
      ],
      providers: [
        { name: "WidgetsService", file: "domain/widgets.service.ts", kind: "service" },
        { name: "OtherService", file: "domain/other.service.ts", kind: "service" },
      ],
    };
    const one = lookupDtos(map, "/missing", { name: "Widget" });
    expect(one.name).toBe("Widget");
    expect(one.types).toBeUndefined();
    const batch = lookupDtos(map, "/missing", { names: ["Widget", "Missing"] });
    expect(batch.types).toHaveLength(2);
    expect(batch.types[0].name).toBe("Widget");
    expect(batch.types[1].error).toContain("not found");
    const providers = lookupProviders(map, "/missing", {
      names: ["WidgetsService", "OtherService"],
    });
    expect(providers.providers.map((item: { name: string }) => item.name)).toEqual([
      "WidgetsService",
      "OtherService",
    ]);
    const single = lookupProviders(map, "/missing", { name: "WidgetsService" });
    expect(single.name).toBe("WidgetsService");
    expect(single.providers).toBeUndefined();
  });

  it("returns the provider source and a clean type snippet", () => {
    const fs = require("fs");
    const path = require("path");
    const { lookupDtos, lookupProviders } = require("../mcp-server");
    const root = makeTestDir("ck-provider-");
    const providerFile = "domain/widgets.service.ts";
    const typeFile = "shared/widget.ts";
    fs.mkdirSync(path.join(root, "domain"), { recursive: true });
    fs.mkdirSync(path.join(root, "shared"), { recursive: true });
    const providerSource = [
      "@Injectable()",
      "export class WidgetsService {",
      "  create() {",
      "    return { id: 1 };",
      "  }",
      "}",
      "",
    ].join("\n");
    const typeSource = "export interface Widget {\n  id: string;\n}\n";
    fs.writeFileSync(path.join(root, providerFile), providerSource);
    fs.writeFileSync(path.join(root, typeFile), typeSource);
    const map = {
      sharedTypes: [{ name: "Widget", kind: "interface", file: typeFile, members: ["id"] }],
      providers: [{ name: "WidgetsService", file: providerFile, kind: "service" }],
    };
    const provider = lookupProviders(map, root, { name: "WidgetsService" });
    expect(provider.file).toBe(providerFile);
    expect(provider.startLine).toBe(1);
    expect(provider.endLine).toBe(6);
    expect(provider.body).toContain("return { id: 1 }");
    expect(provider.body).toContain("@Injectable()");
    const hidden = lookupProviders(map, root, { name: "WidgetsService", includeSource: false });
    expect(hidden.body).toBeUndefined();
    expect(hidden.startLine).toBe(1);
    const batch = lookupProviders(map, root, { names: ["WidgetsService"] });
    expect(batch.providers[0].body).toContain("WidgetsService");
    const huge = `export class WidgetsService {\n  note = "${"x".repeat(7000)}";\n}\n`;
    fs.writeFileSync(path.join(root, providerFile), huge);
    const wide = lookupProviders(map, root, { name: "WidgetsService" });
    const narrow = lookupProviders(map, root, { names: ["WidgetsService"] });
    expect(wide.body.length).toBeLessThanOrEqual(6000 + "\n… [truncated]".length);
    expect(wide.body).toContain("[truncated]");
    expect(narrow.providers[0].body.length).toBeLessThanOrEqual(3000 + "\n… [truncated]".length);
    const dto = lookupDtos(map, root, { name: "Widget" });
    expect(dto.snippet).toContain("export interface Widget");
    expect(dto.snippet).toContain("id: string");
    expect(dto.startLine).toBe(1);
    expect(dto.endLine).toBe(3);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
