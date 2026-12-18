/**
 * Static NestJS repo map generator.
 *
 * Uses ts-morph to extract modules, controllers + routes, providers,
 * schemas (entities) with their fields, and shared DTOs/types.
 *
 * Generic: scans from any project root that has a tsconfig.json.
 * Finds NestJS patterns (decorators) in all .ts files under the root.
 */

import { Project, Node, type ClassDeclaration } from "ts-morph";
import * as path from "path";
import * as fs from "fs";
import { mapPath, mapMdPath, ensureDataDir } from "./project";

export interface RouteInfo {
  method: string;
  path: string;
  handler: string;
  guards: string[];
  permissions: string[];
}

export interface ControllerInfo {
  name: string;
  basePath: string;
  file: string;
  guards: string[];
  routes: RouteInfo[];
}

export interface ProviderInfo {
  name: string;
  file: string;
  kind: "service" | "port" | "mapper" | "guard" | "interceptor" | "scheduler" | "other";
  /** Method names declared on this class. */
  methods?: string[];
}

export interface FieldInfo {
  name: string;
  type: string;
  required: boolean;
}

export interface SchemaInfo {
  name: string;
  collection: string;
  file: string;
  fields: FieldInfo[];
}

export interface SharedTypeInfo {
  name: string;
  kind: "interface" | "type" | "enum" | "const";
  file: string;
  members: string[];
}

/** `{ provide, useClass }` pair from a Nest module. */
export interface ProviderBinding {
  token: string;
  useClass: string;
  file: string;
}

/** A class that extends or implements another named type. */
export interface TypeImplementation {
  abstract: string;
  implementation: string;
  file: string;
}

export interface ModuleInfo {
  name: string;
  file: string;
  imports: string[];
  controllers: string[];
  providers: string[];
  bindings: ProviderBinding[];
}

export interface RepoMap {
  generatedAt: string;
  root: string;
  modules: ModuleInfo[];
  controllers: ControllerInfo[];
  providers: ProviderInfo[];
  schemas: SchemaInfo[];
  sharedTypes: SharedTypeInfo[];
  /** Flat list of module `{ provide, useClass }` bindings. */
  bindings: ProviderBinding[];
  /** `extends` / `implements` links from a concrete class to its port or base. */
  implementations: TypeImplementation[];
}

function rel(absPath: string, root: string): string {
  return path.relative(root, absPath).replace(/\\/g, "/");
}

/** Last identifier in a decorator expression, without quotes. */
export function identifierName(text: string): string {
  const trimmed = text.trim().replace(/^['"`]|['"`]$/g, "");
  const tail = trimmed.split(".").pop() || trimmed;
  const match = tail.match(/^[A-Za-z_$][\w$]*/);
  return match ? match[0] : "";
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
      for (const arg of dec.getArguments()) guards.push(arg.getText());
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
        if (Node.isStringLiteral(arg)) perms.push(arg.getLiteralText());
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
        if (args.length > 0 && Node.isStringLiteral(args[0])) routePath = args[0].getLiteralText();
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

function scanControllers(project: Project, root: string): ControllerInfo[] {
  const controllers: ControllerInfo[] = [];
  for (const file of project.getSourceFiles()) {
    if (file.getFilePath().includes("__tests__") || file.getFilePath().includes(".spec.")) continue;
    for (const cls of file.getClasses()) {
      if (!cls.getDecorator("Controller")) continue;
      controllers.push({
        name: cls.getName() || "Anonymous",
        basePath: extractControllerBasePath(cls),
        file: rel(file.getFilePath(), root),
        guards: extractGuards(cls.getDecorators()),
        routes: extractRoutes(cls),
      });
    }
  }
  return controllers;
}

function scanModules(project: Project, root: string): ModuleInfo[] {
  const modules: ModuleInfo[] = [];
  for (const file of project.getSourceFiles()) {
    for (const cls of file.getClasses()) {
      const moduleDec = cls.getDecorator("Module");
      if (!moduleDec) continue;
      const info: ModuleInfo = {
        name: cls.getName() || "Anonymous",
        file: rel(file.getFilePath(), root),
        imports: [],
        controllers: [],
        providers: [],
        bindings: [],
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
                  const provide = e.getProperty("provide");
                  const useName =
                    useCls && Node.isPropertyAssignment(useCls)
                      ? identifierName(useCls.getInitializer()?.getText() || "")
                      : "";
                  const tokenName =
                    provide && Node.isPropertyAssignment(provide)
                      ? identifierName(provide.getInitializer()?.getText() || "")
                      : "";
                  if (propName === "providers" && tokenName && useName) {
                    info.bindings.push({ token: tokenName, useClass: useName, file: info.file });
                  }
                  if (useName) return useName;
                  if (tokenName) return tokenName;
                  return e.getText();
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

function scanProviders(project: Project, root: string): ProviderInfo[] {
  const providers: ProviderInfo[] = [];
  const seen = new Set<string>();
  for (const file of project.getSourceFiles()) {
    const fp = file.getFilePath();
    if (
      fp.includes("__tests__") ||
      fp.includes(".spec.") ||
      fp.includes(".schema.") ||
      fp.endsWith(".controller.ts") ||
      fp.endsWith(".module.ts")
    )
      continue;
    for (const cls of file.getClasses()) {
      const name = cls.getName();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      let kind: ProviderInfo["kind"] = "other";
      if (fp.includes("/ports/") || name.startsWith("Abstract")) kind = "port";
      else if (fp.includes("/mappers/")) kind = "mapper";
      else if (name.endsWith("Guard")) kind = "guard";
      else if (name.endsWith("Interceptor")) kind = "interceptor";
      else if (name.endsWith("Scheduler") || name.includes("Cron")) kind = "scheduler";
      else if (name.endsWith("Service")) kind = "service";
      if (
        cls.getDecorator("Injectable") ||
        cls.isAbstract() ||
        kind === "port" ||
        kind === "mapper"
      ) {
        const methods = [
          ...new Set(
            cls
              .getMethods()
              .filter((method) => method.getParent() === cls)
              .map((method) => method.getName())
              .filter((methodName) => methodName && methodName !== "constructor"),
          ),
        ];
        providers.push({ name, file: rel(fp, root), kind, methods });
      }
    }
    for (const fn of file.getFunctions()) {
      const name = fn.getName();
      if (!name || seen.has(name)) continue;
      if (fp.includes("/mappers/")) {
        seen.add(name);
        providers.push({ name, file: rel(fp, root), kind: "mapper" });
      }
    }
  }
  return providers;
}

export function scanImplementations(project: Project, root: string): TypeImplementation[] {
  const found: TypeImplementation[] = [];
  const seen = new Set<string>();
  for (const file of project.getSourceFiles()) {
    const fp = file.getFilePath();
    if (fp.includes("__tests__") || fp.includes(".spec.")) continue;
    for (const cls of file.getClasses()) {
      const name = cls.getName();
      if (!name) continue;
      const bases: string[] = [];
      const ext = cls.getExtends();
      if (ext) bases.push(identifierName(ext.getExpression().getText()));
      for (const impl of cls.getImplements())
        bases.push(identifierName(impl.getExpression().getText()));
      for (const abstract of bases) {
        if (!abstract) continue;
        const key = `${abstract}->${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ abstract, implementation: name, file: rel(fp, root) });
      }
    }
  }
  return found;
}

function scanSchemas(project: Project, root: string): SchemaInfo[] {
  const schemas: SchemaInfo[] = [];
  for (const file of project.getSourceFiles()) {
    if (!file.getFilePath().endsWith(".schema.ts")) continue;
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
          if (pArgs.length > 0) required = pArgs[0].getText().includes("required: true");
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
      if (fields.length > 0 || collection)
        schemas.push({
          name: cls.getName() || "Anonymous",
          collection,
          file: rel(file.getFilePath(), root),
          fields,
        });
    }
  }
  return schemas;
}

function scanSharedTypes(project: Project, root: string): SharedTypeInfo[] {
  const types: SharedTypeInfo[] = [];
  for (const file of project.getSourceFiles()) {
    if (file.getFilePath().includes("__tests__") || file.getFilePath().includes(".spec.")) continue;
    for (const iface of file.getInterfaces()) {
      if (!iface.isExported()) continue;
      types.push({
        name: iface.getName(),
        kind: "interface",
        file: rel(file.getFilePath(), root),
        members: iface.getProperties().map((p) => p.getName()),
      });
    }
    for (const alias of file.getTypeAliases()) {
      if (!alias.isExported()) continue;
      const typeNode = alias.getTypeNode();
      const members: string[] = [];
      if (typeNode && Node.isTypeLiteral(typeNode))
        for (const m of typeNode.getProperties()) members.push(m.getName());
      types.push({
        name: alias.getName(),
        kind: "type",
        file: rel(file.getFilePath(), root),
        members,
      });
    }
    for (const en of file.getEnums()) {
      if (!en.isExported()) continue;
      types.push({
        name: en.getName(),
        kind: "enum",
        file: rel(file.getFilePath(), root),
        members: en.getMembers().map((m) => m.getName()),
      });
    }
  }
  return types;
}

export function generateMarkdown(map: RepoMap): string {
  const lines: string[] = [];
  lines.push("# Repo Map\n");
  lines.push(`Generated: ${map.generatedAt}\n`);
  lines.push("## Modules\n");
  lines.push("| Module | Imports | Controllers | Providers |");
  lines.push("|--------|---------|-------------|-----------|");
  for (const m of map.modules)
    lines.push(
      `| ${m.name} | ${m.imports.length} | ${m.controllers.length} | ${m.providers.length} |`,
    );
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
    lines.push(`| ${s.name} | ${s.collection} | ${s.fields.map((f) => f.name).join(", ")} |`);
  }
  lines.push("\n## Shared Types (top exports)\n");
  lines.push("| Name | Kind | File |");
  lines.push("|------|------|------|");
  for (const t of map.sharedTypes.slice(0, 60)) lines.push(`| ${t.name} | ${t.kind} | ${t.file} |`);
  if (map.sharedTypes.length > 60)
    lines.push(`| ... | ... | (${map.sharedTypes.length - 60} more) |`);
  lines.push("\n## Providers\n");
  const byKind: Record<string, ProviderInfo[]> = {};
  for (const p of map.providers) (byKind[p.kind] ??= []).push(p);
  for (const [kind, list] of Object.entries(byKind)) {
    lines.push(`### ${kind} (${list.length})\n`);
    for (const p of list) lines.push(`- ${p.name} — \`${p.file}\``);
    lines.push("");
  }
  if (map.bindings?.length) {
    lines.push("## Bindings\n");
    for (const binding of map.bindings)
      lines.push(`- \`${binding.token}\` → \`${binding.useClass}\` — \`${binding.file}\``);
    lines.push("");
  }
  return lines.join("\n");
}

/**
 * Find all tsconfig.json files in a project and create a ts-morph Project
 * that covers all TypeScript sources.
 */
function findTsConfigs(projectRoot: string): string[] {
  const configs: string[] = [];
  const candidates = [
    "tsconfig.json",
    "services/api/tsconfig.json",
    "packages/shared/tsconfig.json",
    "apps/*/tsconfig.json",
    "src/tsconfig.json",
  ];
  for (const c of candidates) {
    if (c.includes("*")) {
      const dir = path.dirname(c);
      const base = path.basename(c);
      const parentDir = path.join(projectRoot, path.dirname(dir));
      if (fs.existsSync(parentDir)) {
        for (const entry of fs.readdirSync(parentDir)) {
          const full = path.join(parentDir, entry, base);
          if (fs.existsSync(full)) configs.push(full);
        }
      }
    } else {
      const full = path.join(projectRoot, c);
      if (fs.existsSync(full)) configs.push(full);
    }
  }
  return configs;
}

export function generateMap(projectRoot: string): RepoMap {
  const tsConfigs = findTsConfigs(projectRoot);
  const mainConfig = tsConfigs[0];
  if (!mainConfig) {
    throw new Error(`No tsconfig.json found in ${projectRoot}. Cannot scan TypeScript sources.`);
  }

  const project = new Project({ tsConfigFilePath: mainConfig, skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths([path.join(projectRoot, "**/*.ts")]);

  const ignorePatterns = ["node_modules", "dist", ".next", "coverage", ".context-kit"];
  const sourceFiles = project.getSourceFiles().filter((f) => {
    const fp = f.getFilePath();
    return !ignorePatterns.some((p) => fp.includes(`/${p}/`));
  });
  for (const sf of project.getSourceFiles()) {
    if (!sourceFiles.includes(sf)) project.removeSourceFile(sf);
  }

  const modules = scanModules(project, projectRoot);
  return {
    generatedAt: new Date().toISOString(),
    root: projectRoot,
    modules,
    controllers: scanControllers(project, projectRoot),
    providers: scanProviders(project, projectRoot),
    schemas: scanSchemas(project, projectRoot),
    sharedTypes: scanSharedTypes(project, projectRoot),
    bindings: modules.flatMap((mod) => mod.bindings || []),
    implementations: scanImplementations(project, projectRoot),
  };
}

export function writeMap(projectRoot: string, map: RepoMap): void {
  ensureDataDir(projectRoot);
  fs.writeFileSync(mapPath(projectRoot), JSON.stringify(map, null, 2));
  fs.writeFileSync(mapMdPath(projectRoot), generateMarkdown(map));
}

export function runGenerateMap(projectRoot: string): void {
  console.log(`Scanning ${projectRoot}…`);
  const map = generateMap(projectRoot);
  writeMap(projectRoot, map);
  console.log(
    `  ${map.modules.length} modules, ${map.controllers.length} controllers, ${map.schemas.length} schemas, ${map.providers.length} providers, ${map.sharedTypes.length} shared types`,
  );
  console.log(`Map written to ${path.relative(process.cwd(), mapPath(projectRoot))}`);
}
