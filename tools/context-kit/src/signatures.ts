/**
 * Compact exported signatures via the TypeScript compiler API.
 * Used by build_context_bundle so callers can read line ranges instead of whole files.
 */
import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

export const BUNDLE_CHAR_CAP = 12_000;

export interface SignatureEntry {
  file: string;
  line: number;
  endLine: number;
  kind: string;
  name: string;
  signature: string;
}

export interface PersistenceEntry {
  file: string;
  role: "schema" | "repository" | "port" | "module";
  signatures: SignatureEntry[];
}

export interface TemplateSlice {
  file: string;
  startLine: number;
  endLine: number;
  role: "controller" | "service" | "shared";
  name: string;
}

export interface AnalogousTemplate {
  reason: string;
  controller: TemplateSlice;
  service?: TemplateSlice;
  sharedTypes?: TemplateSlice;
  route?: string;
}

function lineOf(source: ts.SourceFile, pos: number): number {
  return source.getLineAndCharacterOfPosition(pos).line + 1;
}

function compact(text: string, max = 180): string {
  return text.replace(/\s+/g, " ").trim().slice(0, max);
}

function hasExport(node: ts.Node): boolean {
  const flags = ts.getCombinedModifierFlags(node as ts.Declaration);
  return (flags & ts.ModifierFlags.Export) !== 0;
}

function isPrivate(node: ts.Node): boolean {
  const flags = ts.getCombinedModifierFlags(node as ts.Declaration);
  return (flags & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) !== 0;
}

function decoratorNames(node: ts.Node): string[] {
  if (!ts.canHaveDecorators(node)) return [];
  const decorators = ts.getDecorators(node) || [];
  return decorators.map((decorator) => compact(decorator.getText(), 80));
}

function methodSignature(source: ts.SourceFile, method: ts.MethodDeclaration): string {
  const name = method.name.getText(source);
  const params = method.parameters.map((param) => compact(param.getText(source), 60)).join(", ");
  const ret = method.type ? `: ${compact(method.type.getText(source), 60)}` : "";
  const decorators = decoratorNames(method);
  const prefix = decorators.length > 0 ? `${decorators.join(" ")} ` : "";
  return compact(`${prefix}${name}(${params})${ret}`);
}

function classSignature(source: ts.SourceFile, cls: ts.ClassDeclaration): string {
  const name = cls.name?.getText(source) || "Anonymous";
  const heritage = cls.heritageClauses
    ?.map((clause) => compact(clause.getText(source), 80))
    .join(" ");
  const decorators = decoratorNames(cls);
  return compact(`${decorators.join(" ")} class ${name}${heritage ? ` ${heritage}` : ""}`.trim());
}

export function extractFileSignatures(
  file: string,
  sourceText: string,
  limit = 40,
): SignatureEntry[] {
  const source = ts.createSourceFile(file, sourceText, ts.ScriptTarget.Latest, true);
  const found: SignatureEntry[] = [];

  const push = (entry: SignatureEntry) => {
    if (found.length < limit) found.push(entry);
  };

  const visitClass = (cls: ts.ClassDeclaration) => {
    if (
      !cls.name ||
      (!hasExport(cls) && !decoratorNames(cls).some((d) => d.includes("Controller")))
    )
      return;
    const start = lineOf(source, cls.getStart(source));
    const end = lineOf(source, cls.getEnd());
    push({
      file,
      line: start,
      endLine: end,
      kind: "class",
      name: cls.name.getText(source),
      signature: classSignature(source, cls),
    });
    for (const member of cls.members) {
      if (!ts.isMethodDeclaration(member) || isPrivate(member) || !member.name) continue;
      const methodStart = lineOf(source, member.getStart(source));
      const methodEnd = lineOf(source, member.getEnd());
      const decorators = decoratorNames(member);
      const isRoute = decorators.some((d) => /^@(Get|Post|Put|Patch|Delete)\b/.test(d));
      push({
        file,
        line: methodStart,
        endLine: methodEnd,
        kind: isRoute ? "route" : "method",
        name: member.name.getText(source),
        signature: methodSignature(source, member),
      });
    }
  };

  for (const stmt of source.statements) {
    if (ts.isClassDeclaration(stmt)) {
      visitClass(stmt);
      continue;
    }
    if (ts.isInterfaceDeclaration(stmt) && hasExport(stmt)) {
      push({
        file,
        line: lineOf(source, stmt.getStart(source)),
        endLine: lineOf(source, stmt.getEnd()),
        kind: "interface",
        name: stmt.name.getText(source),
        signature: compact(`interface ${stmt.name.getText(source)}`),
      });
      continue;
    }
    if (ts.isTypeAliasDeclaration(stmt) && hasExport(stmt)) {
      push({
        file,
        line: lineOf(source, stmt.getStart(source)),
        endLine: lineOf(source, stmt.getEnd()),
        kind: "type",
        name: stmt.name.getText(source),
        signature: compact(`type ${stmt.name.getText(source)} = ${stmt.type.getText(source)}`),
      });
      continue;
    }
    if (ts.isEnumDeclaration(stmt) && hasExport(stmt)) {
      push({
        file,
        line: lineOf(source, stmt.getStart(source)),
        endLine: lineOf(source, stmt.getEnd()),
        kind: "enum",
        name: stmt.name.getText(source),
        signature: compact(`enum ${stmt.name.getText(source)}`),
      });
      continue;
    }
    if (ts.isFunctionDeclaration(stmt) && hasExport(stmt) && stmt.name) {
      const params = stmt.parameters.map((param) => compact(param.getText(source), 60)).join(", ");
      const ret = stmt.type ? `: ${compact(stmt.type.getText(source), 60)}` : "";
      push({
        file,
        line: lineOf(source, stmt.getStart(source)),
        endLine: lineOf(source, stmt.getEnd()),
        kind: "function",
        name: stmt.name.getText(source),
        signature: compact(`${stmt.name.getText(source)}(${params})${ret}`),
      });
    }
  }
  return found;
}

export function extractSignaturesFromRoot(
  root: string,
  files: string[],
  perFileLimit = 24,
): SignatureEntry[] {
  const found: SignatureEntry[] = [];
  for (const file of files) {
    const abs = path.join(root, file);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    try {
      found.push(...extractFileSignatures(file, fs.readFileSync(abs, "utf-8"), perFileLimit));
    } catch {
      /* skip unreadable files */
    }
  }
  return found;
}

function featureDir(file: string): string {
  const parts = file.split("/");
  const modules = parts.indexOf("modules");
  if (modules >= 0 && parts[modules + 1]) return parts.slice(0, modules + 2).join("/");
  return path.dirname(file);
}

function listIfExists(root: string, rel: string): string | null {
  const abs = path.join(root, rel);
  return fs.existsSync(abs) && fs.statSync(abs).isFile() ? rel : null;
}

function walkFiles(root: string, relDir: string, match: (name: string) => boolean): string[] {
  const abs = path.join(root, relDir);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return [];
  const out: string[] = [];
  const stack = [relDir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(path.join(root, current), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const rel = path.join(current, entry.name).replace(/\\/g, "/");
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "dist" || entry.name === "__tests__")
          continue;
        stack.push(rel);
      } else if (match(entry.name)) {
        out.push(rel);
      }
    }
  }
  return out;
}

export function collectPersistence(
  root: string,
  map: {
    schemas?: { name?: string; collection?: string; file?: string }[];
    modules?: { name?: string; file?: string }[];
  },
  keywords: string[],
  selectedFiles: string[],
  limit = 8,
): PersistenceEntry[] {
  const keys = keywords.map((kw) => kw.toLowerCase()).filter((kw) => kw.length >= 3);
  const featureDirs = new Set(selectedFiles.map(featureDir));
  const candidates: { file: string; role: PersistenceEntry["role"]; rank: number }[] = [];
  const seen = new Set<string>();

  const consider = (file: string | undefined, role: PersistenceEntry["role"], rank: number) => {
    if (!file || seen.has(file) || !listIfExists(root, file)) return;
    seen.add(file);
    const blob = file.toLowerCase();
    let adjusted = rank;
    if (/stock|article|movement|mouvement/.test(blob)) adjusted += 4;
    if (/stock-movement|article\.mongo/.test(blob)) adjusted += 2;
    if (/permission|invitation/.test(blob) && !keys.includes("invitation")) adjusted -= 4;
    if (role === "repository") adjusted += 1;
    candidates.push({ file, role, rank: adjusted });
  };

  for (const schema of map.schemas || []) {
    const blob =
      `${schema.name || ""} ${schema.collection || ""} ${schema.file || ""}`.toLowerCase();
    const hit = keys.some((kw) => blob.includes(kw));
    const inFeature = schema.file ? featureDirs.has(featureDir(schema.file)) : false;
    if (!hit && !inFeature) continue;
    consider(schema.file, "schema", hit ? 6 : 3);
    if (schema.file) {
      const dir = path.dirname(schema.file);
      const stem = path.basename(schema.file).replace(/\.schema\.ts$/, "");
      consider(`${dir}/${stem}.mongo.repository.ts`, "repository", hit ? 7 : 4);
      consider(`${dir}/${stem}.repository.ts`, "repository", hit ? 7 : 4);
      const portDir = schema.file.replace(/\/driven\/persistence\/.*$/, "/ports/driven");
      consider(`${portDir}/${stem}.repository.port.ts`, "port", hit ? 5 : 3);
    }
  }

  for (const dir of featureDirs) {
    for (const file of walkFiles(root, dir, (name) => name.endsWith(".schema.ts"))) {
      consider(file, "schema", 2);
    }
    for (const file of walkFiles(
      root,
      dir,
      (name) => name.includes("repository") && name.endsWith(".ts"),
    )) {
      consider(file, file.includes("/ports/") ? "port" : "repository", 4);
    }
    for (const file of walkFiles(root, dir, (name) => name.endsWith(".module.ts"))) {
      consider(file, "module", 2);
    }
  }

  for (const mod of map.modules || []) {
    if (mod.file && featureDirs.has(featureDir(mod.file))) consider(mod.file, "module", 3);
  }

  candidates.sort((a, b) => b.rank - a.rank);
  return candidates.slice(0, limit).map((entry) => ({
    file: entry.file,
    role: entry.role,
    signatures: extractSignaturesFromRoot(root, [entry.file], 4),
  }));
}

function sliceForFile(
  root: string,
  file: string,
  role: TemplateSlice["role"],
  name: string,
): TemplateSlice {
  const abs = path.join(root, file);
  let endLine = 1;
  try {
    endLine = fs.readFileSync(abs, "utf-8").split("\n").length;
  } catch {
    endLine = 1;
  }
  return { file, startLine: 1, endLine: Math.min(endLine, 80), role, name };
}

export function findAnalogousTemplate(
  root: string,
  map: {
    controllers?: {
      name?: string;
      file?: string;
      basePath?: string;
      routes?: { method?: string; path?: string; handler?: string; permissions?: string[] }[];
    }[];
    providers?: { name?: string; file?: string; kind?: string }[];
    sharedTypes?: { name?: string; file?: string }[];
    modules?: { file?: string; controllers?: string[]; providers?: string[] }[];
  },
  keywords: string[],
): AnalogousTemplate | null {
  const keys = keywords.map((kw) => kw.toLowerCase());
  let best:
    | {
        score: number;
        controller: NonNullable<typeof map.controllers>[number];
        route: { method?: string; path?: string; handler?: string };
      }
    | undefined;

  for (const controller of map.controllers || []) {
    if (!controller.file) continue;
    for (const route of controller.routes || []) {
      if ((route.method || "").toUpperCase() !== "GET") continue;
      const blob =
        `${controller.name || ""} ${controller.file} ${route.handler || ""} ${route.path || ""}`.toLowerCase();
      let score = 1;
      if ((route.path || "").includes(":")) score += 3;
      for (const kw of keys) {
        if (kw.length >= 3 && blob.includes(kw)) score += 4;
      }
      if (/summary|detail|get/.test(blob)) score += 1;
      if (!best || score > best.score) best = { score, controller, route };
    }
  }
  if (!best || !best.controller.file) return null;

  const controllerFile = best.controller.file;
  const feature = featureDir(controllerFile);
  const service = (map.providers || []).find(
    (provider) =>
      provider.file &&
      featureDir(provider.file) === feature &&
      (provider.kind === "service" || /service/i.test(provider.name || "")),
  );
  const sharedCandidates = (map.sharedTypes || [])
    .map((type) => {
      const blob = `${type.name || ""} ${type.file || ""}`.toLowerCase();
      let score = 0;
      if ((type.file || "").includes("packages/shared/")) score += 5;
      if (/permission|guard|access/.test(blob) && !keys.includes("permission")) score -= 4;
      for (const kw of keys) {
        if (kw.length >= 3 && blob.includes(kw)) score += 3;
      }
      return { type, score };
    })
    .filter((entry) => entry.score > 0 && entry.type.file)
    .sort((a, b) => b.score - a.score);
  const shared = sharedCandidates[0]?.type;

  const handler = best.route.handler || "handler";
  let startLine = 1;
  let endLine = 40;
  try {
    const signatures = extractFileSignatures(
      controllerFile,
      fs.readFileSync(path.join(root, controllerFile), "utf-8"),
    );
    const routeSig = signatures.find((entry) => entry.name === handler);
    if (routeSig) {
      startLine = routeSig.line;
      endLine = routeSig.endLine;
    }
  } catch {
    /* keep defaults */
  }

  return {
    reason: `Existing GET ${best.controller.basePath || ""}/${best.route.path || ""}`.replace(
      /\/+/g,
      "/",
    ),
    controller: {
      file: controllerFile,
      startLine,
      endLine,
      role: "controller",
      name: `${best.controller.name || "Controller"}.${handler}`,
    },
    service: service?.file
      ? sliceForFile(root, service.file, "service", service.name || "Service")
      : undefined,
    sharedTypes: shared?.file
      ? sliceForFile(root, shared.file, "shared", shared.name || "SharedType")
      : undefined,
    route: `${best.route.method || "GET"} ${best.controller.basePath || ""}/${best.route.path || ""}`,
  };
}

export function bundleCharLength(bundle: unknown): number {
  return JSON.stringify(bundle).length;
}
