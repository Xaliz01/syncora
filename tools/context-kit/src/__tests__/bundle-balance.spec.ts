import * as fs from "fs";
import * as path from "path";
import { buildContextBundle, extractKeywords, taskMentionsAccess } from "../mcp-server";
import { makeTestDir } from "./tmp-dir";

describe("cross-cutting terms", () => {
  it("drops organization and access words and still notices a permission query", () => {
    const keywords = extractKeywords("organization permissions");
    expect(keywords).toContain("permission");
    expect(keywords).not.toContain("organization");
    expect(keywords).not.toContain("organisation");
    expect(extractKeywords("access control for a tenant workspace")).not.toEqual(
      expect.arrayContaining(["access", "control", "tenant", "workspace"]),
    );
    expect(taskMentionsAccess("organization permissions")).toBe(true);
    expect(taskMentionsAccess("add a field to widgets")).toBe(false);
  });
});

describe("bundle balance", () => {
  it("keeps at most three schema files and still includes the service", () => {
    const schemas = Array.from({ length: 12 }, (_, index) => ({
      name: `Widget${index}Document`,
      collection: `widgets${index}`,
      file: `persistence/widgets/widget-${index}.schema.ts`,
      fields: [],
    }));
    const map = {
      modules: [],
      controllers: [],
      providers: [{ name: "Widget", file: "domain/widgets/widget.service.ts", kind: "service" }],
      schemas,
      sharedTypes: [],
    };
    const result = buildContextBundle(map, "/unused", {
      task: "add a field to widget",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    const schemaFiles = result.files.filter((file: string) => file.endsWith(".schema.ts"));
    expect(schemaFiles.length).toBeLessThanOrEqual(3);
    expect(result.files).toContain("domain/widgets/widget.service.ts");
  });

  it("does not pull an organization schema from a permission query, and adds a guard", () => {
    const map = {
      modules: [],
      controllers: [],
      providers: [
        {
          name: "OrganizationService",
          file: "domain/organization/organization.service.ts",
          kind: "service",
        },
        { name: "AccessGuard", file: "http/access.guard.ts", kind: "guard" },
        { name: "OtherGuard", file: "http/other.guard.ts", kind: "guard" },
        { name: "AuditGuard", file: "http/audit.guard.ts", kind: "guard" },
      ],
      schemas: [
        {
          name: "OrganizationDocument",
          collection: "organizations",
          file: "persistence/organization/organization.schema.ts",
          fields: [],
        },
      ],
      sharedTypes: [
        {
          name: "PermissionCode",
          kind: "const",
          file: "packages/shared/src/permission.ts",
          members: ["read"],
        },
      ],
    };
    const result = buildContextBundle(map, "/unused", {
      task: "organization permissions",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(result.files).not.toContain("persistence/organization/organization.schema.ts");
    expect(result.files).not.toContain("domain/organization/organization.service.ts");
    expect(result.files).toContain("packages/shared/src/permission.ts");
    expect(result.files).toContain("http/access.guard.ts");
    expect(result.files).not.toContain("http/other.guard.ts");
    expect(result.files).not.toContain("http/audit.guard.ts");
    expect(result.files.length).toBeLessThanOrEqual(2);
  });

  it("includes the concrete class bound to a port the facade imports", () => {
    const root = makeTestDir("ck-binding-");
    const facade = "domain/widgets/gateway.service.ts";
    const port = "domain/widgets/ports/gateway.port.ts";
    const concrete = "domain/widgets/sql-store.service.ts";
    const files: Record<string, string> = {
      [facade]: [
        'import { AbstractGateway } from "./ports/gateway.port";',
        "export class GatewayService {}",
        "",
      ].join("\n"),
      [port]: "export abstract class AbstractGateway {}\n",
      [concrete]: "export class SqlStore extends AbstractGateway {}\n",
    };
    for (const [rel, body] of Object.entries(files)) {
      const abs = path.join(root, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, body);
    }
    const map = {
      modules: [
        {
          name: "WidgetsModule",
          file: "domain/widgets/widgets.module.ts",
          imports: [],
          controllers: [],
          providers: ["AbstractGateway", "SqlStore"],
          bindings: [
            {
              token: "AbstractGateway",
              useClass: "SqlStore",
              file: "domain/widgets/widgets.module.ts",
            },
          ],
        },
      ],
      controllers: [],
      providers: [
        { name: "GatewayService", file: facade, kind: "service" },
        { name: "AbstractGateway", file: port, kind: "port" },
        { name: "SqlStore", file: concrete, kind: "service" },
      ],
      schemas: [],
      sharedTypes: [
        {
          name: "GatewayView",
          kind: "interface",
          file: "packages/shared/src/gateway.ts",
          members: ["id"],
        },
      ],
      bindings: [
        {
          token: "AbstractGateway",
          useClass: "SqlStore",
          file: "domain/widgets/widgets.module.ts",
        },
      ],
      implementations: [
        { abstract: "AbstractGateway", implementation: "SqlStore", file: concrete },
      ],
    };
    const result = buildContextBundle(map, root, {
      task: "update the gateway service",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    expect(result.files).toContain(facade);
    expect(result.files).toContain(port);
    expect(result.files).toContain(concrete);
    expect(result.files).toContain("packages/shared/src/gateway.ts");
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("spreads a two-domain query across both folders", () => {
    const widgetFiles = Array.from(
      { length: 10 },
      (_, index) => `domain/widgets/widget-${index}.ts`,
    );
    const gadgetFiles = Array.from(
      { length: 10 },
      (_, index) => `domain/gadgets/gadget-${index}.ts`,
    );
    const map = {
      modules: [],
      controllers: [],
      providers: [
        ...widgetFiles.map((file, index) => ({ name: "Widget", file, kind: "service", id: index })),
        ...gadgetFiles.map((file) => ({ name: "Gadget", file, kind: "service" })),
      ],
      schemas: [],
      sharedTypes: [],
    };
    const result = buildContextBundle(map, "/unused", {
      task: "update widget and gadget",
      maxFiles: 12,
      tokenBudget: 7000,
    });
    const widgets = result.files.filter((file: string) => file.includes("/widgets/"));
    const gadgets = result.files.filter((file: string) => file.includes("/gadgets/"));
    expect(widgets.length).toBeGreaterThan(0);
    expect(gadgets.length).toBeGreaterThan(0);
    expect(widgets.length).toBeLessThan(12);
    expect(result.files.length).toBeLessThanOrEqual(12);
  });
});
