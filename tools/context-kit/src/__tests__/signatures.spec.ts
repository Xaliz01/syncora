import * as fs from "fs";
import * as path from "path";
import {
  BUNDLE_CHAR_CAP,
  collectPersistence,
  extractFileSignatures,
  findAnalogousTemplate,
} from "../signatures";
import { buildContextBundle } from "../mcp-server";
import { makeTestDir } from "./tmp-dir";

const CONTROLLER = `
import { Controller, Get, UseGuards } from "@nestjs/common";

@Controller("cases")
@UseGuards(JwtAuthGuard, RequirePermissionGuard)
export class CasesController {
  @Get(":id/stock-summary")
  @RequirePermissions("cases.read")
  async getStockSummary(id: string, organizationId: string): Promise<CaseStockSummaryResponse> {
    return this.cases.getStockSummary(id, organizationId);
  }

  private hidden(): void {}
}
`;

const SERVICE = `
export abstract class AbstractCasesGatewayService {
  abstract getCase(id: string, organizationId: string): Promise<CaseResponse>;
}

export class CasesGatewayService extends AbstractCasesGatewayService {
  async getCase(id: string, organizationId: string): Promise<CaseResponse> {
    return this.repo.findById(id, organizationId);
  }
}
`;

const SHARED = `
export interface CaseStockSummaryResponse {
  caseId: string;
  articles: ArticleResponse[];
}
export type CaseId = string;
`;

describe("extractFileSignatures", () => {
  it("extracts classes, public methods with params and returns, types, and Nest routes", () => {
    const controller = extractFileSignatures("cases.controller.ts", CONTROLLER);
    const names = controller.map((entry) => `${entry.kind}:${entry.name}`);
    expect(names).toEqual(
      expect.arrayContaining(["class:CasesController", "route:getStockSummary"]),
    );
    expect(names).not.toEqual(expect.arrayContaining(["method:hidden"]));
    const route = controller.find((entry) => entry.name === "getStockSummary");
    expect(route?.signature).toContain("getStockSummary(id: string, organizationId: string)");
    expect(route?.signature).toContain("Promise<CaseStockSummaryResponse>");
    expect(route?.signature).toContain("@RequirePermissions");
    expect(route?.line).toBeGreaterThan(1);
    expect(route?.endLine).toBeGreaterThanOrEqual(route!.line);

    const service = extractFileSignatures("cases.gateway.service.ts", SERVICE);
    expect(service.map((entry) => entry.name)).toEqual(
      expect.arrayContaining(["AbstractCasesGatewayService", "getCase", "CasesGatewayService"]),
    );
    const method = service.find(
      (entry) => entry.name === "getCase" && entry.signature.includes("Promise<CaseResponse>"),
    );
    expect(method?.kind).toBe("method");

    const shared = extractFileSignatures("case.ts", SHARED);
    expect(shared.map((entry) => `${entry.kind}:${entry.name}`)).toEqual(
      expect.arrayContaining(["interface:CaseStockSummaryResponse", "type:CaseId"]),
    );
  });
});

describe("persistence and analogous template", () => {
  it("finds schema, repository, and module files for involved entities", () => {
    const root = makeTestDir("ck-persist-");
    const write = (rel: string, body: string) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), body);
    };
    write(
      "backend/src/modules/stock/driven/persistence/article.schema.ts",
      "export class ArticleDocument { name!: string; }\n",
    );
    write(
      "backend/src/modules/stock/driven/persistence/article.mongo.repository.ts",
      "export class MongoArticleRepository { findById(id: string): Promise<ArticleDocument | null> { return Promise.resolve(null); } }\n",
    );
    write("backend/src/modules/stock/stock.module.ts", "export class StockModule {}\n");
    const persistence = collectPersistence(
      root,
      {
        schemas: [
          {
            name: "ArticleDocument",
            collection: "articles",
            file: "backend/src/modules/stock/driven/persistence/article.schema.ts",
          },
        ],
        modules: [{ name: "StockModule", file: "backend/src/modules/stock/stock.module.ts" }],
      },
      ["stock", "article"],
      ["backend/src/modules/stock/domain/article-stock.service.ts"],
    );
    const files = persistence.map((entry) => entry.file);
    expect(files).toEqual(
      expect.arrayContaining([
        "backend/src/modules/stock/driven/persistence/article.schema.ts",
        "backend/src/modules/stock/driven/persistence/article.mongo.repository.ts",
        "backend/src/modules/stock/stock.module.ts",
      ]),
    );
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("returns an analogous GET endpoint with line ranges", () => {
    const root = makeTestDir("ck-template-");
    const controller = "backend/src/modules/cases/driving/http/cases.controller.ts";
    const service = "backend/src/modules/cases/domain/cases.gateway.service.ts";
    const shared = "packages/shared/src/case.ts";
    fs.mkdirSync(path.dirname(path.join(root, controller)), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(root, service)), { recursive: true });
    fs.mkdirSync(path.dirname(path.join(root, shared)), { recursive: true });
    fs.writeFileSync(path.join(root, controller), CONTROLLER);
    fs.writeFileSync(path.join(root, service), SERVICE);
    fs.writeFileSync(path.join(root, shared), SHARED);
    const template = findAnalogousTemplate(
      root,
      {
        controllers: [
          {
            name: "CasesController",
            file: controller,
            basePath: "/cases",
            routes: [{ method: "GET", path: ":id/stock-summary", handler: "getStockSummary" }],
          },
        ],
        providers: [{ name: "CasesGatewayService", file: service, kind: "service" }],
        sharedTypes: [{ name: "CaseStockSummaryResponse", file: shared }],
      },
      ["case", "stock"],
    );
    expect(template?.controller.file).toBe(controller);
    expect(template?.controller.startLine).toBeGreaterThan(1);
    expect(template?.service?.file).toBe(service);
    expect(template?.sharedTypes?.file).toBe(shared);
    fs.rmSync(root, { recursive: true, force: true });
  });
});

describe("enriched bundle", () => {
  it("adds signatures, persistence, and a template, and stays under the char cap", () => {
    const root = makeTestDir("ck-enriched-");
    const controller = "http/cases.controller.ts";
    const service = "domain/cases.service.ts";
    const schema = "persistence/case.schema.ts";
    fs.mkdirSync(path.join(root, "http"), { recursive: true });
    fs.mkdirSync(path.join(root, "domain"), { recursive: true });
    fs.mkdirSync(path.join(root, "persistence"), { recursive: true });
    fs.writeFileSync(path.join(root, controller), CONTROLLER);
    fs.writeFileSync(path.join(root, service), SERVICE);
    fs.writeFileSync(path.join(root, schema), "export class CaseDocument { id!: string; }\n");
    const map = {
      modules: [],
      controllers: [
        {
          name: "CasesController",
          file: controller,
          basePath: "/cases",
          routes: [
            {
              method: "GET",
              path: ":id/stock-summary",
              handler: "getStockSummary",
              permissions: ["cases.read"],
            },
          ],
        },
      ],
      providers: [{ name: "CasesGatewayService", file: service, kind: "service" }],
      schemas: [
        { name: "CaseDocument", collection: "cases", file: schema, fields: [{ name: "id" }] },
      ],
      sharedTypes: [],
    };
    const bundle = buildContextBundle(map, root, {
      task: "expose a case stock summary endpoint",
      maxFiles: 8,
      tokenBudget: 4000,
    });
    expect(bundle.signatures?.length).toBeGreaterThan(0);
    expect(
      bundle.signatures.some((entry: { name: string }) => entry.name === "getStockSummary"),
    ).toBe(true);
    expect(bundle.persistence?.some((entry: { file: string }) => entry.file === schema)).toBe(true);
    expect(bundle.template?.controller.file).toBe(controller);
    expect(JSON.stringify(bundle).length).toBeLessThanOrEqual(BUNDLE_CHAR_CAP);
    expect(bundle.charCap).toBe(BUNDLE_CHAR_CAP);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
