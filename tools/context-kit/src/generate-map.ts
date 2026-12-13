/**
 * Static NestJS repo map generator.
 *
 * Uses ts-morph to extract modules, controllers + routes, providers,
 * schemas (entities) with their fields, and shared DTOs/types.
 * Writes output/repo-map.json and output/repo-map.md.
 */

import { Project, Node, type ClassDeclaration } from "ts-morph";
import * as path from "path";
import * as fs from "fs";

const ROOT = path.resolve(__dirname, "..", "..", "..");
const API_SRC = path.join(ROOT, "services", "api", "src");
const SHARED_SRC = path.join(ROOT, "packages", "shared", "src");
const OUT_DIR = path.join(__dirname, "..", "output");

interface RouteInfo {
  method: string;
  path: string;
  handler: string;
  guards: string[];
  permissions: string[];
}

interface ControllerInfo {
  name: string;
  basePath: string;
  file: string;
  guards: string[];
  routes: RouteInfo[];
}

interface ProviderInfo {
  name: string;
  file: string;
  kind: "service" | "port" | "mapper" | "guard" | "interceptor" | "scheduler" | "other";
}

interface FieldInfo {
  name: string;
  type: string;
  required: boolean;
}

interface SchemaInfo {
  name: string;
  collection: string;
  file: string;
  fields: FieldInfo[];
}

interface SharedTypeInfo {
  name: string;
  kind: "interface" | "type" | "enum" | "const";
  file: string;
  members: string[];
}

interface ModuleInfo {
  name: string;
  file: string;
  imports: string[];
  controllers: string[];
  providers: string[];
}

interface RepoMap {
  generatedAt: string;
  root: string;
  modules: ModuleInfo[];
  controllers: ControllerInfo[];
  providers: ProviderInfo[];
  schemas: SchemaInfo[];
  sharedTypes: SharedTypeInfo[];
}

function rel(absPath: string): string {
  return path.relative(ROOT, absPath).replace(/\\/g, "/");
}

const HTTP_METHODS = new Set(["Get", "Post", "Put", "Patch", "Delete", "Head", "Options", "All"]);

function extractControllerBasePath(cls: ClassDeclaration): string {
  const dec = cls.getDecorator("Controller");
  if (!dec) return "/";
  const args = dec.getArguments();
  if (args.length === 0) return "/";
  const first = args[0];
  if (Node.isStringLiteral(first)) return "/" + first.getLiteralText().replace(/^\//, "");
  if (Node.isObjectLiteralExpression(first)) {
    const pathProp = first.getProperty("path");
    if (pathProp && Node.isPropertyAssignment(pathProp)) {
      const init = pathProp.getInitializer();
      if (init && Node.isStringLiteral(init)) return "/" + init.getLiteralText().replace(/^\//, "");
    }
  }
  return "/";
}

function extractGuards(decorators: { getName(): string; getArguments(): Node[] }[]): string[] {
  const guards: string[] = [];
  for (const dec of decorators) {
    if (dec.getName() === "UseGuards") {
      for (const arg of dec.getArguments()) {
        guards.push(arg.getText());
      }
    }
  }
  return guards;
}

function extractPermissions(decorators: { getName(): string; getArguments(): Node[] }[]): string[] {
  const perms: string[] = [];
  for (const dec of decorators) {
    const name = dec.getName();
    if (name === "RequirePermissions" || name === "RequireAnyPermissions") {
      for (const arg of dec.getArguments()) {
        if (Node.isStringLiteral(arg)) {
          perms.push(arg.getLiteralText());
        }
      }
    }
  }
  return perms;
}

function extractRoutes(cls: ClassDeclaration): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const method of cls.getMethods()) {
    const decorators = method.getDecorators();
    for (const dec of decorators) {
      const decName = dec.getName();
      if (HTTP_METHODS.has(decName)) {
        const args = dec.getArguments();
        let routePath = "";
        if (args.length > 0 && Node.isStringLiteral(args[0])) {
          routePath = args[0].getLiteralText();
        }
        routes.push({
          method: decName.toUpperCase(),
          path: routePath,
          handler: method.getName(),
          guards: extractGuards(decorators),
          permissions: extractPermissions(decorators),
        });
      }
    }
  }
  return routes;
}

function scanControllers(project: Project): ControllerInfo[] {
  const controllers: ControllerInfo[] = [];
  const files = project
    .getSourceFiles()
    .filter(
      (f) =>
        f.getFilePath().includes("/presentation/http/") &&
        f.getFilePath().endsWith(".controller.ts") &&
        !f.getFilePath().includes("__tests__"),
    );

  for (const file of files) {
    for (const cls of file.getClasses()) {
      const controllerDec = cls.getDecorator("Controller");
      if (!controllerDec) continue;
      controllers.push({
        name: cls.getName() || "Anonymous",
        basePath: extractControllerBasePath(cls),
        file: rel(file.getFilePath()),
        guards: extractGuards(cls.getDecorators()),
        routes: extractRoutes(cls),
      });
    }
  }
  return controllers;
}

function scanModules(project: Project): ModuleInfo[] {
  const modules: ModuleInfo[] = [];
  const files = project
    .getSourceFiles()
    .filter((f) => f.getFilePath().includes("/modules/") && f.getFilePath().endsWith(".module.ts"));

  for (const file of files) {
    for (const cls of file.getClasses()) {
      const moduleDec = cls.getDecorator("Module");
      if (!moduleDec) continue;

      const info: ModuleInfo = {
        name: cls.getName() || "Anonymous",
        file: rel(file.getFilePath()),
        imports: [],
        controllers: [],
        providers: [],
      };

      const args = moduleDec.getArguments();
      if (args.length > 0 && Node.isObjectLiteralExpression(args[0])) {
        const obj = args[0];
        for (const propName of ["imports", "controllers", "providers", "exports"] as const) {
          const prop = obj.getProperty(propName);
          if (prop && Node.isPropertyAssignment(prop)) {
            const init = prop.getInitializer();
            if (init && Node.isArrayLiteralExpression(init)) {
              const values = init.getElements().map((e) => {
                if (Node.isObjectLiteralExpression(e)) {
                  const useCls = e.getProperty("useClass");
                  if (useCls && Node.isPropertyAssignment(useCls)) {
                    return useCls.getInitializer()?.getText() || e.getText();
                  }
                  const provide = e.getProperty("provide");
                  if (provide && Node.isPropertyAssignment(provide)) {
                    return provide.getInitializer()?.getText() || e.getText();
                  }
                }
                return e.getText();
              });
              if (propName === "imports") info.imports = values;
              else if (propName === "controllers") info.controllers = values;
              else if (propName === "providers") info.providers.push(...values);
            }
          }
        }
      }
      modules.push(info);
    }
  }
  return modules;
}

function scanProviders(project: Project): ProviderInfo[] {
  const providers: ProviderInfo[] = [];
  const seen = new Set<string>();
  const files = project.getSourceFiles().filter((f) => {
    const fp = f.getFilePath();
    return (
      fp.startsWith(API_SRC) &&
      !fp.includes("__tests__") &&
      !fp.includes(".spec.") &&
      !fp.includes(".schema.") &&
      !fp.includes(".controller.") &&
      !fp.includes(".module.")
    );
  });

  for (const file of files) {
    for (const cls of file.getClasses()) {
      const name = cls.getName();
      if (!name || seen.has(name)) continue;
      seen.add(name);

      const fp = file.getFilePath();
      let kind: ProviderInfo["kind"] = "other";
      if (fp.includes("/ports/") || name.startsWith("Abstract")) kind = "port";
      else if (fp.includes("/mappers/")) kind = "mapper";
      else if (name.endsWith("Guard")) kind = "guard";
      else if (name.endsWith("Interceptor")) kind = "interceptor";
      else if (name.endsWith("Scheduler") || name.includes("Cron")) kind = "scheduler";
      else if (name.endsWith("Service")) kind = "service";

      const injectable = cls.getDecorator("Injectable");
      const isAbstract = cls.isAbstract();
      if (injectable || isAbstract || kind === "port" || kind === "mapper") {
        providers.push({ name, file: rel(fp), kind });
      }
    }

    for (const fn of file.getFunctions()) {
      const name = fn.getName();
      if (!name || seen.has(name)) continue;
      const fp = file.getFilePath();
      if (fp.includes("/mappers/")) {
        seen.add(name);
        providers.push({ name, file: rel(fp), kind: "mapper" });
      }
    }
  }
  return providers;
}

function scanSchemas(project: Project): SchemaInfo[] {
  const schemas: SchemaInfo[] = [];
  const files = project.getSourceFiles().filter((f) => f.getFilePath().endsWith(".schema.ts"));

  for (const file of files) {
    for (const cls of file.getClasses()) {
      const schemaDec = cls.getDecorator("Schema");
      if (!schemaDec) continue;

      let collection = "";
      const args = schemaDec.getArguments();
      if (args.length > 0 && Node.isObjectLiteralExpression(args[0])) {
        const colProp = args[0].getProperty("collection");
        if (colProp && Node.isPropertyAssignment(colProp)) {
          const init = colProp.getInitializer();
          if (init && Node.isStringLiteral(init)) collection = init.getLiteralText();
        }
      }

      const fields: FieldInfo[] = [];
      for (const prop of cls.getProperties()) {
        const propDec = prop.getDecorator("Prop");
        let required = false;
        if (propDec) {
          const pArgs = propDec.getArguments();
          if (pArgs.length > 0) {
            const text = pArgs[0].getText();
            required = text.includes("required: true");
          }
        }
        fields.push({
          name: prop.getName(),
          type: prop
            .getType()
            .getText(prop)
            .replace(/import\([^)]+\)\./g, ""),
          required,
        });
      }

      if (fields.length > 0 || collection) {
        schemas.push({
          name: cls.getName() || "Anonymous",
          collection,
          file: rel(file.getFilePath()),
          fields,
        });
      }
    }
  }
  return schemas;
}

function scanSharedTypes(project: Project): SharedTypeInfo[] {
  const types: SharedTypeInfo[] = [];
  const files = project
    .getSourceFiles()
    .filter(
      (f) =>
        f.getFilePath().startsWith(SHARED_SRC) &&
        !f.getFilePath().includes("__tests__") &&
        !f.getFilePath().includes(".spec."),
    );

  for (const file of files) {
    for (const iface of file.getInterfaces()) {
      if (!iface.isExported()) continue;
      types.push({
        name: iface.getName(),
        kind: "interface",
        file: rel(file.getFilePath()),
        members: iface.getProperties().map((p) => p.getName()),
      });
    }

    for (const alias of file.getTypeAliases()) {
      if (!alias.isExported()) continue;
      const typeNode = alias.getTypeNode();
      const members: string[] = [];
      if (typeNode && Node.isTypeLiteral(typeNode)) {
        for (const m of typeNode.getProperties()) members.push(m.getName());
      }
      types.push({ name: alias.getName(), kind: "type", file: rel(file.getFilePath()), members });
    }

    for (const en of file.getEnums()) {
      if (!en.isExported()) continue;
      types.push({
        name: en.getName(),
        kind: "enum",
        file: rel(file.getFilePath()),
        members: en.getMembers().map((m) => m.getName()),
      });
    }
  }
  return types;
}

function generateMarkdown(map: RepoMap): string {
  const lines: string[] = [];
  lines.push("# Repo Map\n");
  lines.push(`Generated: ${map.generatedAt}\n`);

  lines.push("## Modules\n");
  lines.push("| Module | Imports | Controllers | Providers |");
  lines.push("|--------|---------|-------------|-----------|");
  for (const m of map.modules) {
    lines.push(
      `| ${m.name} | ${m.imports.length} | ${m.controllers.length} | ${m.providers.length} |`,
    );
  }

  lines.push("\n## Controllers & Routes\n");
  for (const c of map.controllers) {
    lines.push(`### ${c.name} \`${c.basePath}\`\n`);
    if (c.guards.length) lines.push(`Guards: ${c.guards.join(", ")}\n`);
    lines.push("| Method | Path | Handler | Permissions |");
    lines.push("|--------|------|---------|-------------|");
    for (const r of c.routes) {
      const fullPath = c.basePath + (r.path ? "/" + r.path : "");
      lines.push(
        `| ${r.method} | \`${fullPath}\` | ${r.handler} | ${r.permissions.join(", ") || "-"} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Schemas (Entities)\n");
  lines.push("| Schema | Collection | Fields |");
  lines.push("|--------|------------|--------|");
  for (const s of map.schemas) {
    if (!s.collection) continue;
    const fieldSummary = s.fields.map((f) => f.name).join(", ");
    lines.push(`| ${s.name} | ${s.collection} | ${fieldSummary} |`);
  }

  lines.push("\n## Shared Types (top exports)\n");
  lines.push("| Name | Kind | File |");
  lines.push("|------|------|------|");
  for (const t of map.sharedTypes.slice(0, 60)) {
    lines.push(`| ${t.name} | ${t.kind} | ${t.file} |`);
  }
  if (map.sharedTypes.length > 60)
    lines.push(`| ... | ... | (${map.sharedTypes.length - 60} more) |`);

  lines.push("\n## Providers\n");
  const byKind: Record<string, ProviderInfo[]> = {};
  for (const p of map.providers) {
    (byKind[p.kind] ??= []).push(p);
  }
  for (const [kind, list] of Object.entries(byKind)) {
    lines.push(`### ${kind} (${list.length})\n`);
    for (const p of list) {
      lines.push(`- ${p.name} — \`${p.file}\``);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function main() {
  console.log("Scanning NestJS repo…");
  const project = new Project({
    tsConfigFilePath: path.join(API_SRC, "..", "tsconfig.json"),
    skipAddingFilesFromTsConfig: true,
  });

  project.addSourceFilesAtPaths([path.join(API_SRC, "**/*.ts"), path.join(SHARED_SRC, "**/*.ts")]);

  console.log(`  ${project.getSourceFiles().length} source files loaded`);

  const map: RepoMap = {
    generatedAt: new Date().toISOString(),
    root: ROOT,
    modules: scanModules(project),
    controllers: scanControllers(project),
    providers: scanProviders(project),
    schemas: scanSchemas(project),
    sharedTypes: scanSharedTypes(project),
  };

  console.log(
    `  ${map.modules.length} modules, ${map.controllers.length} controllers, ${map.schemas.length} schemas, ${map.providers.length} providers, ${map.sharedTypes.length} shared types`,
  );

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "repo-map.json"), JSON.stringify(map, null, 2));
  fs.writeFileSync(path.join(OUT_DIR, "repo-map.md"), generateMarkdown(map));
  console.log(`Map written to ${path.relative(process.cwd(), OUT_DIR)}/repo-map.{json,md}`);
}

main();
