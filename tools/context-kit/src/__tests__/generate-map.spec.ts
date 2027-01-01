import * as fs from "fs";
import * as path from "path";
import { generateMap, identifierName } from "../generate-map";
import { makeTestDir } from "./tmp-dir";

describe("generateMap bindings", () => {
  it("reads an identifier from a decorator expression", () => {
    expect(identifierName("AbstractGateway")).toBe("AbstractGateway");
    expect(identifierName("'TOKEN'")).toBe("TOKEN");
    expect(identifierName("Tokens.AbstractGateway")).toBe("AbstractGateway");
  });

  it("records provide/useClass bindings and extends relationships", () => {
    const root = makeTestDir("ck-map-");
    const src = path.join(root, "src");
    fs.mkdirSync(src, { recursive: true });
    fs.writeFileSync(
      path.join(root, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: { experimentalDecorators: true, strict: false },
        include: ["src/**/*.ts"],
      }),
    );
    fs.writeFileSync(
      path.join(src, "gateway.ts"),
      [
        "import { Injectable, Module } from '@nestjs/common';",
        "",
        "export abstract class AbstractGateway {}",
        "",
        "@Injectable()",
        "export class SqlStore extends AbstractGateway {",
        "  list(): string {",
        "    return 'ok';",
        "  }",
        "}",
        "",
        "@Module({",
        "  providers: [{ provide: AbstractGateway, useClass: SqlStore }],",
        "})",
        "export class WidgetsModule {}",
        "",
      ].join("\n"),
    );

    const map = generateMap(root);
    expect(map.bindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          token: "AbstractGateway",
          useClass: "SqlStore",
          file: "src/gateway.ts",
        }),
      ]),
    );
    expect(map.implementations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          abstract: "AbstractGateway",
          implementation: "SqlStore",
          file: "src/gateway.ts",
        }),
      ]),
    );
    const port = map.providers.find((provider) => provider.name === "AbstractGateway");
    expect(port?.kind).toBe("port");
    const store = map.providers.find((provider) => provider.name === "SqlStore");
    expect(store?.methods).toContain("list");
    fs.rmSync(root, { recursive: true, force: true });
  });
});
