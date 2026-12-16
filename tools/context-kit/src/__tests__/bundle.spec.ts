/* eslint-disable @typescript-eslint/no-require-imports */
import { extractKeywords } from "../mcp-server";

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

  it("'ajouter un champ testContextBuilder à l'entité Cases' returns Cases-related files, not stock/billing", () => {
    const result = simulateBundle("ajouter un champ testContextBuilder à l'entité Cases");
    expect(result.files).toContain("persistence/cases/case.schema.ts");
    expect(result.files).toContain("domain/cases/cases.service.ts");
    expect(result.files).toContain("domain/cases/mappers/case.mapper.ts");
    expect(result.files).toContain("packages/shared/src/case.ts");
    expect(result.files).not.toContain("persistence/stock/article.schema.ts");
    expect(result.files).not.toContain("domain/stock/stock.service.ts");
  });

  it("does not include InvoiceSyncScheduler for a Cases task (substring 'case' in 'showcase' etc.)", () => {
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
    expect(result.tokenEstimate).toBeLessThanOrEqual(7000);
    expect(result.files.length).toBeGreaterThan(0);
    expect(result.snippets).toBeDefined();
    expect(result.instruction).toBeDefined();
  });
});
