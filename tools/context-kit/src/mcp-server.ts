#!/usr/bin/env node
/**
 * MCP server (stdio, JSON-RPC 2.0).
 *
 * Multi-project: each tool accepts an optional projectRoot param.
 * Resolution: explicit param > MCP roots > CONTEXT_KIT_PROJECT_ROOT > walk-up.
 * Maps are cached per project root; missing maps return an actionable error.
 */

import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import {
  resolveProjectRoot,
  mapPath,
  tokenUsagePath,
  bundleMarkerPath,
  guardStateDir,
  guardConfigPath,
  ensureDataDir,
  type BundleMarker,
} from "./project";
import {
  BUNDLE_CHAR_CAP,
  bundleCharLength,
  collectPersistence,
  extractSignaturesFromRoot,
  findAnalogousTemplate,
} from "./signatures";

const mapCache = new Map<string, { data: any; mtime: number }>();

function loadMap(projectRoot: string): any {
  const mp = mapPath(projectRoot);
  if (!fs.existsSync(mp)) {
    return {
      _error: true,
      message: `No repo map found for ${projectRoot}. Run: npx @planwise/context-kit generate-map --root ${projectRoot}`,
    };
  }
  const stat = fs.statSync(mp);
  const cached = mapCache.get(projectRoot);
  if (cached && cached.mtime === stat.mtimeMs) return cached.data;
  const data = JSON.parse(fs.readFileSync(mp, "utf-8"));
  mapCache.set(projectRoot, { data, mtime: stat.mtimeMs });
  return data;
}

let mcpRoots: string[] = [];

function resolveRoot(args: any): string | null {
  return resolveProjectRoot({
    explicit: args?.projectRoot,
    workspaceRoots: mcpRoots.length > 0 ? mcpRoots : undefined,
  });
}

function withMap(args: any, fn: (map: any, root: string) => any): any {
  const root = resolveRoot(args);
  if (!root)
    return {
      error:
        "Could not resolve project root. Pass projectRoot as the absolute path of the project, or set CONTEXT_KIT_PROJECT_ROOT.",
    };
  const map = loadMap(root);
  if (map._error) return map;
  return fn(map, root);
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

function readFileSnippet(relPath: string, rootDir: string): string {
  const absPath = path.join(rootDir, relPath);
  if (!fs.existsSync(absPath)) return `[file not found: ${relPath}]`;
  const content = fs.readFileSync(absPath, "utf-8");
  return content.length > 12_000 ? content.slice(0, 12_000) + "\n… [truncated]" : content;
}

const PROJECT_ROOT_PROP = {
  projectRoot: {
    type: "string",
    description:
      "Absolute path of the project root. Pass the workspace folder path of the project you are working on.",
  },
};

const TOOL_DEFS = [
  {
    name: "list_modules",
    description:
      "List all NestJS modules with their controller/provider counts. Pass projectRoot = the absolute path of the project workspace.",
    inputSchema: {
      type: "object" as const,
      properties: { ...PROJECT_ROOT_PROP },
      required: [] as string[],
    },
  },
  {
    name: "get_module",
    description:
      "Get detailed info about a NestJS module: imports, controllers, providers. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Module class name, e.g. CasesModule" },
        ...PROJECT_ROOT_PROP,
      },
      required: ["name"],
    },
  },
  {
    name: "list_routes",
    description:
      "List all HTTP routes across all controllers. Optionally filter by method or path substring. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        method: { type: "string", description: "HTTP method filter (GET, POST, …)" },
        path: { type: "string", description: "Path substring filter" },
        ...PROJECT_ROOT_PROP,
      },
      required: [] as string[],
    },
  },
  {
    name: "get_route",
    description:
      "Get a route handler, including its file, line range, and method body. An exact method, path, or handler name wins over a longer partial name. Pass one handler or path, or several at once via routes or paths, so you do not Grep or Read the controller afterward. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        handler: { type: "string", description: "Handler method name (single lookup)" },
        path: { type: "string", description: "Path pattern to match (single lookup)" },
        method: { type: "string", description: "HTTP method filter for a single lookup" },
        routes: {
          type: "array",
          description:
            "Batch lookup. Each item is { method?: string, path?: string, handler?: string }. Returns every match in one call.",
          items: { type: "object" },
        },
        paths: {
          type: "array",
          description: "Batch lookup by path strings. Equivalent to routes with only a path.",
          items: { type: "string" },
        },
        includeBody: {
          type: "boolean",
          description: "Include the handler source. Defaults to true. Large bodies are truncated.",
        },
        ...PROJECT_ROOT_PROP,
      },
      required: [] as string[],
    },
  },
  {
    name: "get_schema",
    description: "Get a Mongoose schema (entity) definition with all fields. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Schema class name or collection name" },
        ...PROJECT_ROOT_PROP,
      },
      required: ["name"],
    },
  },
  {
    name: "get_dto",
    description:
      "Get a shared DTO, type, or interface, including a source snippet. Pass name for one type, or names (up to 20) to fetch several in one call. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Type/interface/enum name (single lookup)" },
        names: {
          type: "array",
          description: "Batch lookup. Up to 20 type names in one call.",
          items: { type: "string" },
        },
        ...PROJECT_ROOT_PROP,
      },
      required: [] as string[],
    },
  },
  {
    name: "get_provider",
    description:
      "Get a service, port, mapper, or other provider, including its file, line range, and source. Pass name for one provider, or names (up to 20). includeSource defaults to true, so you do not Read the file afterward. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Provider class or function name (single lookup)" },
        names: {
          type: "array",
          description: "Batch lookup. Up to 20 provider names in one call.",
          items: { type: "string" },
        },
        includeSource: {
          type: "boolean",
          description:
            "Include the provider source. Defaults to true. Large sources are truncated.",
        },
        includeBody: {
          type: "boolean",
          description: "Alias of includeSource. Defaults to true.",
        },
        ...PROJECT_ROOT_PROP,
      },
      required: [] as string[],
    },
  },
  {
    name: "search_symbols",
    description:
      "Search the repo map for modules, routes, providers, methods, schemas, fields, and shared types. If the map has no hit, scans workspace .ts files. Prefer this over Grep. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Name or path fragment to match" },
        kind: {
          type: "string",
          description:
            "Optional filter: module, controller, route, service, port, mapper, guard, interceptor, scheduler, schema, or type",
        },
        limit: { type: "number", description: "Maximum matches. Default 20." },
        ...PROJECT_ROOT_PROP,
      },
      required: ["query"],
    },
  },
  {
    name: "find_references",
    description:
      "Find exact references to a class, port, DTO, function, or constant. Returns file, line, and a trimmed snippet. Prefer this over repeated Grep. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        symbol: { type: "string", description: "Exact symbol name to find" },
        scope: {
          type: "string",
          description: "Optional directory under the project root to scan",
        },
        limit: { type: "number", description: "Maximum references. Default 25." },
        ...PROJECT_ROOT_PROP,
      },
      required: ["symbol"],
    },
  },
  {
    name: "build_context_bundle",
    description:
      "Given a task description, return only the minimal files, signatures, and schema info needed. Includes a token estimate. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        task: { type: "string", description: "Natural-language task description" },
        tokenBudget: {
          type: "number",
          description: "Token budget for the bundle (default 4000). A larger number is ignored.",
        },
        maxFiles: {
          type: "number",
          description:
            "Omit this. The server returns at most the configured cap (default 8). A smaller number narrows the bundle. A larger number is ignored.",
        },
        ...PROJECT_ROOT_PROP,
      },
      required: ["task"],
    },
  },
];

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "have",
  "are",
  "was",
  "were",
  "been",
  "being",
  "will",
  "would",
  "should",
  "could",
  "can",
  "not",
  "but",
  "its",
  "our",
  "has",
  "had",
  "who",
  "how",
  "why",
  "add",
  "new",
  "get",
  "set",
  "all",
  "api",
  "via",
  "use",
  "make",
  "create",
  "update",
  "delete",
  "field",
  "entity",
  "expose",
  "list",
  "data",
  "type",
  "name",
  "schema",
  "mapper",
  "service",
  "port",
  "shared",
  "frontend",
  "controller",
  "dto",
  "client",
  "module",
  "spec",
  "persistence",
  "domain",
  "backend",
  "organization",
  "organisation",
  "tenant",
  "workspace",
  "access",
  "control",
  "controls",
  "response",
  "types",
  "endpoint",
  "summary",
  "summaries",
  "associated",
  "linked",
  "respect",
  "layer",
  "each",
  "into",
  "also",
  "need",
  "want",
  "document",
  "model",
  "test",
  "file",
  "chaine",
  "chaîne",
  "optionnel",
  "optionnelle",
  "optional",
  "creation",
  "création",
  "mise",
  "partage",
  "partagee",
  "partagée",
  "ajouter",
  "modifier",
  "supprimer",
  "créer",
  "mettre",
  "jour",
  "champ",
  "entité",
  "nouveau",
  "nouvelle",
  "dans",
  "pour",
  "avec",
  "sur",
  "une",
  "des",
  "les",
  "par",
  "qui",
  "que",
  "est",
  "sont",
  "pas",
  "plus",
  "fait",
  "être",
  "avoir",
  "tous",
  "tout",
  "cette",
  "ces",
  "aux",
  "son",
  "ses",
  "nos",
  "vos",
  "leur",
  "leurs",
]);

const FRENCH_ELISION = /^[lLdDnNjJsSmMcCqQ]'|^qu'/;

function foldAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function extractKeywords(task: string): string[] {
  return task
    .toLowerCase()
    .replace(FRENCH_ELISION, " ")
    .split(/[\s,;:.!?()«»"'`/\\]+/)
    .map((w) => w.replace(/^[ldjnsmcq]'/, ""))
    .map((w) => w.replace(/s$/, ""))
    .filter((w) => {
      if (w.length <= 2) return false;
      const folded = foldAccents(w);
      return !STOP_WORDS.has(w) && !STOP_WORDS.has(folded);
    });
}

export const ROLE_DIRS = new Set([
  "src",
  "lib",
  "dist",
  "apps",
  "app",
  "packages",
  "services",
  "api",
  "domain",
  "persistence",
  "presentation",
  "http",
  "ports",
  "mappers",
  "shared",
  "frontend",
  "backend",
  "tests",
  "test",
  "e2e",
  "__tests__",
  "node_modules",
]);

export function fileStem(filePath: string): string {
  let name = path
    .basename(filePath)
    .toLowerCase()
    .replace(/\.(tsx|ts|jsx|js|mjs|cjs)$/, "");
  name = name.replace(/\.(spec|test)$/, "");
  const role =
    /\.(service\.port|gateway|service|schema|mapper|controller|module|api|port|guard|listener|scheduler|repository)$/;
  for (let i = 0; i < 4 && role.test(name); i++) name = name.replace(role, "");
  if (name.length > 3 && name.endsWith("s") && !name.endsWith("ss")) name = name.slice(0, -1);
  return name;
}

function featureKeys(filePath: string): string[] {
  const keys = new Set<string>();
  for (const part of filePath.split(/[/\\]/).slice(0, -1)) {
    const stem = fileStem(part);
    if (stem.length < 3 || ROLE_DIRS.has(part.toLowerCase()) || ROLE_DIRS.has(stem)) continue;
    keys.add(stem);
  }
  return [...keys];
}

function collectMapFiles(map: any): string[] {
  const files = new Set<string>();
  for (const list of [map.schemas, map.providers, map.controllers, map.sharedTypes, map.modules]) {
    for (const item of list || []) if (item?.file) files.add(item.file);
  }
  return [...files];
}

/** Name of the package that contains this server, read from its package.json. */
export function ownPackageName(): string | null {
  let dir = __dirname;
  for (let i = 0; i < 8; i++) {
    const pkgPath = path.join(dir, "package.json");
    if (fs.existsSync(pkgPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        if (typeof meta.name === "string" && meta.name && meta.bin) return meta.name;
      } catch {
        /* keep walking */
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function taskNamesOwnPackage(keywords: string[], packageName: string | null): boolean {
  if (!packageName) return false;
  const unscoped = (packageName.split("/").pop() || packageName).toLowerCase();
  const tokens = new Set([unscoped, unscoped.replace(/s$/, "")]);
  return keywords.some((keyword) => tokens.has(keyword));
}

/**
 * Directories inside the project that are a copy of this tool.
 * The project root itself is never returned, so a repo that is the tool stays searchable.
 */
export function toolPackagePrefixes(projectRoot: string, files: string[]): string[] {
  const name = ownPackageName();
  if (!name) return [];
  const root = path.resolve(projectRoot);
  const seen = new Set<string>();
  const prefixes: string[] = [];
  for (const file of files) {
    const parts = file.split(/[/\\]/);
    for (let i = 1; i < parts.length; i++) {
      const rel = parts.slice(0, i).join("/");
      if (!rel || seen.has(rel)) continue;
      seen.add(rel);
      const abs = path.resolve(root, rel);
      if (abs === root) continue;
      const pkgPath = path.join(abs, "package.json");
      if (!fs.existsSync(pkgPath)) continue;
      try {
        const meta = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
        if (meta.name === name) prefixes.push(`${rel}/`);
      } catch {
        /* unreadable package manifest */
      }
    }
  }
  return prefixes;
}

function dropToolOwned(
  scored: ScoredFile[],
  root: string,
  files: string[],
  keywords: string[],
): void {
  if (taskNamesOwnPackage(keywords, ownPackageName())) return;
  const prefixes = toolPackagePrefixes(root, files);
  if (prefixes.length === 0) return;
  for (const entry of scored) {
    if (
      prefixes.some((prefix) => entry.file === prefix.slice(0, -1) || entry.file.startsWith(prefix))
    )
      entry.score = 0;
  }
}

function parseImportClauses(source: string): { spec: string; names: string[] }[] {
  const found: { spec: string; names: string[] }[] = [];
  const re = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    const clause = match[1].replace(/\s+/g, " ");
    const names = clause
      .replace(/\{|\}/g, " ")
      .split(/[,\s]+/)
      .map((part) => part.split(":").pop() || "")
      .filter((part) => /^[A-Z]/.test(part));
    found.push({ spec: match[2], names });
  }
  return found;
}

function resolveRelativeImport(fromFile: string, spec: string, known: Set<string>): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`];
  return candidates.find((candidate) => known.has(candidate)) || null;
}

function closestSpec(root: string, anchors: string[]): string | null {
  const basenames = anchors.map((file) => path.basename(file).replace(/\.tsx?$/, ""));
  let best: { file: string; depth: number } | null = null;
  const seen = new Set<string>();
  for (const rel of anchors) {
    const dir = path.dirname(path.join(root, rel));
    const places = [dir, path.join(dir, "__tests__"), path.join(path.dirname(dir), "__tests__")];
    for (const place of places) {
      if (!fs.existsSync(place)) continue;
      let names: string[] = [];
      try {
        names = fs.readdirSync(place);
      } catch {
        continue;
      }
      for (const name of names) {
        if (!name.endsWith(".spec.ts") && !name.endsWith(".test.ts")) continue;
        const abs = path.join(place, name);
        if (seen.has(abs)) continue;
        seen.add(abs);
        let text = "";
        try {
          text = fs.readFileSync(abs, "utf-8");
        } catch {
          continue;
        }
        if (!basenames.some((base) => text.includes(base))) continue;
        const relSpec = path.relative(root, abs).split(path.sep).join("/");
        const depth = relSpec.split("/").length;
        if (!best || depth < best.depth) best = { file: relSpec, depth };
      }
    }
  }
  return best?.file || null;
}

/**
 * Pull the vertical slice of the best-matching entity ahead of loose prefix hits:
 * same filename stem across layers, one import hop, the feature's api/port/shared
 * file, and the closest spec that imports the slice.
 */
export function expandVerticalSlice(
  scored: ScoredFile[],
  map: any,
  root: string,
  keywords: string[],
): void {
  const known = new Set(collectMapFiles(map));
  const keywordStems = new Set(keywords.map((kw) => fileStem(kw)));
  const anchors = scored.filter(
    (entry) => entry.score >= 5 && keywordStems.has(fileStem(entry.file)),
  );
  if (anchors.length === 0) return;

  const stems = new Set(anchors.map((entry) => fileStem(entry.file)));
  const features = new Set<string>();
  for (const entry of anchors) for (const key of featureKeys(entry.file)) features.add(key);

  const boost = (file: string, score: number, source: string) => {
    if (!file || file.includes("..")) return;
    scored.push({ file, score, source });
    known.add(file);
  };

  for (const file of known) {
    const stem = fileStem(file);
    const base = path.basename(file).toLowerCase();
    if (stems.has(stem)) {
      boost(file, 9, `slice:${stem}`);
      continue;
    }
    const isPort = base.includes(".port.") || base.endsWith(".port.ts");
    const isApi = base.endsWith(".api.ts");
    const isShared = file.includes("/shared/");
    if ((isPort || isApi || isShared) && features.has(stem)) boost(file, 8, `feature:${stem}`);
  }

  const importedNames = new Set<string>();
  const sliceFiles = scored.filter((entry) => entry.score >= 8).map((entry) => entry.file);
  for (const file of sliceFiles.slice(0, 24)) {
    const abs = path.join(root, file);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    let source = "";
    try {
      source = fs.readFileSync(abs, "utf-8");
    } catch {
      continue;
    }
    for (const clause of parseImportClauses(source)) {
      for (const name of clause.names) importedNames.add(name);
      const resolved = resolveRelativeImport(file, clause.spec, known);
      if (resolved && stems.has(fileStem(resolved))) boost(resolved, 9, `import:${resolved}`);
    }
  }
  for (const shared of map.sharedTypes || []) {
    if (!importedNames.has(shared.name)) continue;
    const typeName = String(shared.name).toLowerCase();
    const aboutAnchor = [...stems].some((stem) => stem.length >= 3 && typeName.includes(stem));
    if (aboutAnchor) boost(shared.file, 9, `type:${shared.name}`);
  }

  const spec = closestSpec(root, [...new Set(anchors.map((entry) => entry.file))].slice(0, 12));
  if (spec) boost(spec, 8, `spec:${spec}`);

  const ranked = new Map<string, number>();
  for (const entry of scored) {
    if (entry.score < 5) continue;
    ranked.set(entry.file, Math.max(ranked.get(entry.file) || 0, entry.score));
  }
  const topAnchors = [...ranked.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([file]) => file);
  const bestScore = new Map<string, number>();
  for (const entry of scored) {
    bestScore.set(entry.file, Math.max(bestScore.get(entry.file) || 0, entry.score));
  }
  let boostedImports = 0;
  for (const file of topAnchors) {
    if (boostedImports >= 3) break;
    const abs = path.join(root, file);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    let source = "";
    try {
      source = fs.readFileSync(abs, "utf-8");
    } catch {
      continue;
    }
    const anchorStem = fileStem(file);
    for (const clause of parseImportClauses(source)) {
      if (boostedImports >= 3) break;
      const resolved = resolveRelativeImport(file, clause.spec, known);
      if (!resolved || !isLocalCollaborator(resolved, anchorStem)) continue;
      if ((bestScore.get(resolved) || 0) >= 5) continue;
      boost(resolved, 9, `import:${resolved}`);
      bestScore.set(resolved, 9);
      boostedImports++;
    }
  }

  const modules = new Set<string>();
  for (const file of topAnchors) {
    const mod = primaryModule(file);
    if (mod) modules.add(mod);
  }
  if (modules.size > 0) {
    for (const file of [...known]) {
      if ([...modules].some((mod) => file === mod || file.startsWith(`${mod}/`))) {
        boost(file, 6, `colocated:${file}`);
      }
    }
  }
}

function primaryModule(filePath: string): string | null {
  const dirs = filePath.split(/[/\\]/).slice(0, -1);
  for (let i = dirs.length - 1; i >= 0; i--) {
    const raw = dirs[i].toLowerCase();
    const stem = fileStem(dirs[i]);
    if (stem.length < 3 || ROLE_DIRS.has(raw) || ROLE_DIRS.has(stem)) continue;
    return dirs.slice(0, i + 1).join("/");
  }
  return null;
}

/** Mapper, port, schema, or another file whose name belongs to the anchor. */
function isLocalCollaborator(file: string, anchorStem: string): boolean {
  const base = path.posix.basename(file).toLowerCase();
  const stem = fileStem(file);
  const related =
    stem.length >= 3 &&
    anchorStem.length >= 3 &&
    (stem.includes(anchorStem) || anchorStem.includes(stem));
  const role =
    /\.(mapper|port|gateway|interface|dto)\./.test(base) ||
    /\.(mapper|port|gateway)\.tsx?$/.test(base);
  if (role) return true;
  if (/\.schema\./.test(base) || /\.schema\.tsx?$/.test(base)) return related;
  return related;
}

export const DEFAULT_BUNDLE_TOKEN_BUDGET = 4000;
export const DEFAULT_BUNDLE_MAX_FILES = 8;

export function allToolsEnabled(
  argv: readonly string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return env.CONTEXT_KIT_ALL_TOOLS === "1" || argv.includes("--all-tools");
}

/** Default registration is the bundle only. The other tools stay available with --all-tools. */
export function listedTools(
  argv: readonly string[] = process.argv,
  env: NodeJS.ProcessEnv = process.env,
): typeof TOOL_DEFS {
  if (allToolsEnabled(argv, env)) return TOOL_DEFS;
  return TOOL_DEFS.filter((tool) => tool.name === "build_context_bundle");
}
export const CORE_FILE_SCORE = 8;
export const MAX_SCHEMA_FILES = 3;
export const MAX_ACCESS_FILES = 2;

const ACCESS_STEMS = new Set(["permission", "access", "guard", "auth", "role", "scope"]);

export function taskMentionsAccess(task: string): boolean {
  const tokens = foldAccents(task.toLowerCase()).split(/[^a-z0-9]+/);
  return tokens.some((token) => {
    if (!token) return false;
    const stem = token.endsWith("s") ? token.slice(0, -1) : token;
    if (ACCESS_STEMS.has(token) || ACCESS_STEMS.has(stem)) return true;
    return token === "authentication" || token === "authorization" || token === "authorisation";
  });
}

export function isSharedPath(filePath: string): boolean {
  return filePath
    .replace(/\\/g, "/")
    .split("/")
    .some((part) => part === "shared");
}

export function domainKey(filePath: string): string {
  const dirs = filePath.replace(/\\/g, "/").split("/").slice(0, -1);
  let key = "root";
  for (const dir of dirs) {
    const stem = fileStem(dir);
    if (stem.length < 3 || ROLE_DIRS.has(dir.toLowerCase()) || ROLE_DIRS.has(stem)) continue;
    key = stem;
  }
  return key;
}

export function isSchemaFile(filePath: string, schemaFiles?: ReadonlySet<string>): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (normalized.endsWith(".schema.ts")) return true;
  return !!schemaFiles && (schemaFiles.has(normalized) || schemaFiles.has(filePath));
}

function diversifyDomains<T extends { file: string; score: number }>(ranked: T[]): T[] {
  const best = new Map<string, number>();
  for (const entry of ranked) {
    if (entry.score <= 0) continue;
    const key = domainKey(entry.file);
    best.set(key, Math.max(best.get(key) || 0, entry.score));
  }
  const top = Math.max(0, ...best.values());
  if (top <= 0) return ranked;
  const floor = top * 0.7;
  const keys = [...best.entries()]
    .filter(([, score]) => score >= floor)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);
  if (keys.length < 2) return ranked;
  const pools = new Map<string, T[]>(keys.map((key) => [key, []]));
  const rest: T[] = [];
  for (const entry of ranked) {
    const pool = pools.get(domainKey(entry.file));
    if (pool && entry.score >= floor) pool.push(entry);
    else rest.push(entry);
  }
  const mixed: T[] = [];
  let pending = true;
  while (pending) {
    pending = false;
    for (const key of keys) {
      const pool = pools.get(key);
      if (!pool || pool.length === 0) continue;
      mixed.push(pool.shift()!);
      pending = true;
    }
  }
  return [...mixed, ...rest];
}

interface FileSlice {
  file: string;
  score: number;
  schemas: any[];
  routes: any[];
  providers: any[];
  sharedTypes: any[];
}

export function partitionBundleFiles(
  scored: { file: string; score: number }[],
  maxFiles: number,
  options?: { schemaFiles?: ReadonlySet<string> },
): {
  selected: { file: string; score: number }[];
  core: string[];
  alsoRelevant: string[];
  trimmedFiles: number;
} {
  const cap = Math.min(30, Math.max(1, Math.floor(maxFiles) || DEFAULT_BUNDLE_MAX_FILES));
  const best = new Map<string, { file: string; score: number }>();
  for (const entry of scored) {
    if (entry.score <= 0) continue;
    const prev = best.get(entry.file);
    if (!prev || entry.score > prev.score)
      best.set(entry.file, { file: entry.file, score: entry.score });
  }
  const ranked = diversifyDomains([...best.values()].sort((a, b) => b.score - a.score));
  const selected: { file: string; score: number }[] = [];
  let schemas = 0;
  for (const entry of ranked) {
    if (selected.length >= cap) break;
    if (isSchemaFile(entry.file, options?.schemaFiles)) {
      if (schemas >= MAX_SCHEMA_FILES) continue;
      schemas++;
    }
    selected.push(entry);
  }
  return {
    selected,
    core: selected.filter((e) => e.score >= CORE_FILE_SCORE).map((e) => e.file),
    alsoRelevant: selected.filter((e) => e.score < CORE_FILE_SCORE).map((e) => e.file),
    trimmedFiles: ranked.length - selected.length,
  };
}

function providerNameByFile(map: any): Map<string, { name: string; kind?: string }[]> {
  const byFile = new Map<string, { name: string; kind?: string }[]>();
  for (const provider of map.providers || []) {
    const list = byFile.get(provider.file) || [];
    list.push({ name: provider.name, kind: provider.kind });
    byFile.set(provider.file, list);
  }
  return byFile;
}

/** When a port or its concrete class is relevant, keep both sides of the binding. */
export function expandBindings(scored: ScoredFile[], map: any): void {
  const present = new Map<string, number>();
  for (const entry of scored) {
    if (entry.score <= 0) continue;
    present.set(entry.file, Math.max(present.get(entry.file) || 0, entry.score));
  }
  const nameToFile = new Map<string, string>();
  for (const provider of map.providers || []) nameToFile.set(provider.name, provider.file);
  const namesPresent = new Set<string>();
  for (const [file, providers] of providerNameByFile(map)) {
    if ((present.get(file) || 0) <= 0) continue;
    for (const provider of providers) namesPresent.add(provider.name);
  }
  const add = (file: string | undefined, source: string) => {
    if (!file) return;
    scored.push({ file, score: 9, source });
  };
  const bindings = [
    ...(map.bindings || []),
    ...(map.modules || []).flatMap(
      (mod: { bindings?: { token: string; useClass: string; file: string }[] }) =>
        mod.bindings || [],
    ),
  ];
  for (const binding of bindings) {
    const tokenFile = nameToFile.get(binding.token);
    const implFile = nameToFile.get(binding.useClass);
    if (!namesPresent.has(binding.token) && !namesPresent.has(binding.useClass)) continue;
    add(tokenFile, `binding:${binding.token}`);
    add(implFile, `binding:${binding.useClass}`);
  }
  for (const impl of map.implementations || []) {
    const abstractFile = nameToFile.get(impl.abstract);
    const implFile = impl.file || nameToFile.get(impl.implementation);
    const abstractHit =
      namesPresent.has(impl.abstract) || (!!abstractFile && namesPresent.has(impl.abstract));
    const implHit = namesPresent.has(impl.implementation);
    if (!abstractHit && !implHit) continue;
    add(abstractFile, `impl:${impl.abstract}`);
    add(implFile, `impl:${impl.implementation}`);
  }
}

/** Add at most two guard or permission files when the task is about access control. */
export function boostAccessFiles(
  scored: ScoredFile[],
  map: any,
  task: string,
  keywords: string[],
): void {
  if (!taskMentionsAccess(task)) return;
  const candidates: { file: string; rank: number }[] = [];
  const seen = new Set<string>();
  const consider = (file: string, name: string, kind?: string) => {
    if (!file || seen.has(file)) return;
    const blob = `${name} ${file} ${kind || ""}`.toLowerCase();
    const relevant = kind === "guard" || /permission|guard|access/.test(blob);
    if (!relevant) return;
    seen.add(file);
    let rank = kind === "guard" ? 3 : 1;
    if (blob.includes("permission")) rank += 6;
    if (blob.includes("guard")) rank += 1;
    if (blob.includes("access")) rank += 2;
    for (const keyword of keywords) {
      if (keyword.length >= 4 && blob.includes(keyword)) rank += 2;
    }
    candidates.push({ file, rank });
  };
  for (const provider of map.providers || []) consider(provider.file, provider.name, provider.kind);
  for (const shared of map.sharedTypes || []) consider(shared.file, shared.name, shared.kind);
  for (const mod of map.modules || []) consider(mod.file, mod.name, "module");
  candidates.sort((a, b) => b.rank - a.rank);
  for (const hit of candidates.slice(0, MAX_ACCESS_FILES)) {
    scored.push({ file: hit.file, score: 8, source: `access:${hit.file}` });
  }
}

export function attachCoreSnippets(
  bundle: { snippets: Record<string, string> },
  coreFiles: string[],
  tokenBudget: number,
  readContent: (file: string) => string,
  reserve = 250,
): void {
  for (const file of coreFiles) {
    bundle.snippets[file] = readContent(file);
    if (estimateTokens(JSON.stringify(bundle)) > tokenBudget - reserve) {
      delete bundle.snippets[file];
    }
  }
}

function readFileFull(relPath: string, rootDir: string): string {
  const absPath = path.join(rootDir, relPath);
  if (!fs.existsSync(absPath)) return `[file not found: ${relPath}]`;
  return fs.readFileSync(absPath, "utf-8");
}

export function resolveBundleLimits(
  root: string,
  args: any,
): { maxFiles: number; tokenBudget: number } {
  let maxFiles = DEFAULT_BUNDLE_MAX_FILES;
  let tokenBudget = DEFAULT_BUNDLE_TOKEN_BUDGET;
  try {
    const cfgPath = guardConfigPath(root);
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf-8"));
      if (Number.isFinite(cfg?.bundle?.maxFiles)) maxFiles = cfg.bundle.maxFiles;
      if (Number.isFinite(cfg?.bundle?.tokenBudget)) tokenBudget = cfg.bundle.tokenBudget;
    }
  } catch {
    /* keep defaults */
  }
  const cap = maxFiles;
  if (Number.isFinite(args?.maxFiles) && args.maxFiles > 0) maxFiles = Math.min(cap, args.maxFiles);
  if (Number.isFinite(args?.tokenBudget) && args.tokenBudget > 0)
    tokenBudget = Math.min(tokenBudget, args.tokenBudget);
  return {
    maxFiles: Math.min(30, Math.max(1, Math.floor(maxFiles))),
    tokenBudget: Math.max(500, Math.floor(tokenBudget)),
  };
}

function fileSlice(map: any, file: string, score: number): FileSlice {
  const schemas: any[] = [];
  const routes: any[] = [];
  const providers: any[] = [];
  const sharedTypes: any[] = [];
  for (const s of map.schemas || []) {
    if (s.file === file) {
      schemas.push({
        name: s.name,
        collection: s.collection,
        fields: (s.fields || []).map((f: any) => f.name),
      });
    }
  }
  for (const p of map.providers || []) {
    if (p.file === file) providers.push({ name: p.name, kind: p.kind, file: p.file });
  }
  for (const c of map.controllers || []) {
    if (c.file === file) {
      routes.push(
        ...(c.routes || []).map((r: any) => ({
          method: r.method,
          path: c.basePath + (r.path ? "/" + r.path : ""),
          handler: r.handler,
        })),
      );
    }
  }
  for (const t of map.sharedTypes || []) {
    if (t.file === file) sharedTypes.push({ name: t.name, file: t.file });
  }
  return { file, score, schemas, routes, providers, sharedTypes };
}

const MAX_ROUTE_BODY_CHARS = 4000;
const MAX_ROUTE_BATCH = 20;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Locate a method in source and return its decorator span plus body. */
export function readMethodSpan(
  source: string,
  methodName: string,
): { startLine: number; endLine: number; body: string } | null {
  if (!methodName) return null;
  const lines = source.split("\n");
  const decl = new RegExp(
    `^(?:\\s*)(?:(?:public|private|protected|async|static|override|readonly|abstract|get|set)\\s+)*${escapeRegExp(methodName)}\\s*(?:<[^>\\n]*>)?\\s*\\(`,
  );
  let declIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (decl.test(lines[i])) {
      declIndex = i;
      break;
    }
  }
  if (declIndex < 0) return null;
  let start = declIndex;
  while (start > 0 && /^\s*@/.test(lines[start - 1])) start--;
  let depth = 0;
  let started = false;
  let end = declIndex;
  for (let i = declIndex; i < lines.length; i++) {
    const opens = (lines[i].match(/\{/g) || []).length;
    const closes = (lines[i].match(/\}/g) || []).length;
    if (opens > 0) started = true;
    depth += opens - closes;
    end = i;
    if (started && depth <= 0) break;
    if (!started && i - declIndex > 6) break;
  }
  if (!started) end = declIndex;
  let body = lines.slice(start, end + 1).join("\n");
  if (body.length > MAX_ROUTE_BODY_CHARS) {
    body = body.slice(0, MAX_ROUTE_BODY_CHARS) + "\n… [truncated]";
  }
  return { startLine: start + 1, endLine: end + 1, body };
}

const MAX_PROVIDER_SOURCE_CHARS = 6000;
const MAX_PROVIDER_BATCH_CHARS = 3000;

/** Class, function, or type declaration for a name, including the decorators above it. */
export function readNamedSource(
  source: string,
  name: string,
  maxChars: number,
): { startLine: number; endLine: number; body: string } | null {
  if (!name) return null;
  const lines = source.split("\n");
  const decl = new RegExp(
    `^\\s*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:abstract\\s+)?(?:async\\s+)?(?:class|function|const|let|interface|type|enum)\\s+${escapeRegExp(name)}\\b`,
  );
  let declIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (decl.test(lines[i])) {
      declIndex = i;
      break;
    }
  }
  if (declIndex < 0) return null;
  let start = declIndex;
  while (start > 0 && /^\s*@/.test(lines[start - 1])) start--;
  let depth = 0;
  let started = false;
  let end = declIndex;
  for (let i = declIndex; i < lines.length; i++) {
    const opens = (lines[i].match(/\{/g) || []).length;
    const closes = (lines[i].match(/\}/g) || []).length;
    if (opens > 0) started = true;
    depth += opens - closes;
    end = i;
    if (started && depth <= 0) break;
    if (!started && i - declIndex > 6) break;
  }
  if (!started) end = declIndex;
  let body = lines.slice(start, end + 1).join("\n");
  if (body.length > maxChars) body = body.slice(0, maxChars) + "\n… [truncated]";
  return { startLine: start + 1, endLine: end + 1, body };
}

interface RouteQuery {
  method?: string;
  path?: string;
  handler?: string;
}

function fullRoutePath(ctrl: { basePath?: string }, route: { path?: string }): string {
  return (ctrl.basePath || "") + (route.path ? "/" + route.path : "");
}

/** Leading slash, collapsed slashes, no trailing slash, case-insensitive. */
export function normalizeRoutePath(value: string): string {
  let text = value.trim().toLowerCase();
  if (!text.startsWith("/")) text = `/${text}`;
  text = text.replace(/\/+/g, "/");
  if (text.length > 1 && text.endsWith("/")) text = text.slice(0, -1);
  return text;
}

function tokenDistance(haystack: string, needle: string): number | null {
  const at = haystack.indexOf(needle);
  if (at < 0) return null;
  return (haystack.length - needle.length) * 1000 + at;
}

/**
 * Exact method+path, exact path, or exact handler always beat a longer name.
 * Otherwise the shortest extra text wins, not the first substring in the map.
 */
function findBestRoute(map: any, query: RouteQuery, mode: "or" | "and"): any | null {
  let best: { ctrl: any; route: any; fullPath: string; rank: number; distance: number } | null =
    null;
  for (const ctrl of map.controllers || []) {
    for (const route of ctrl.routes || []) {
      const fullPath = fullRoutePath(ctrl, route);
      const methodOk =
        !query.method || String(route.method).toUpperCase() === query.method.toUpperCase();
      if (!methodOk) continue;
      const handler = String(route.handler || "");
      const handlerQuery = (query.handler || "").trim();
      const pathQuery = (query.path || "").trim();
      const exactHandler = !!handlerQuery && handler.toLowerCase() === handlerQuery.toLowerCase();
      const exactPath =
        !!pathQuery && normalizeRoutePath(fullPath) === normalizeRoutePath(pathQuery);
      const pathDistance = pathQuery
        ? tokenDistance(normalizeRoutePath(fullPath), normalizeRoutePath(pathQuery))
        : null;
      const handlerDistance = handlerQuery
        ? tokenDistance(handler.toLowerCase(), handlerQuery.toLowerCase())
        : null;
      const pathOk = pathDistance != null;
      const handlerOk = handlerDistance != null;
      const matched =
        mode === "or"
          ? pathOk || handlerOk
          : (!pathQuery || pathOk) &&
            (!handlerQuery || handlerOk) &&
            !!(query.method || pathQuery || handlerQuery);
      if (!matched) continue;
      let rank = 3;
      if (exactPath && (!handlerQuery || exactHandler)) rank = 0;
      else if (exactPath || exactHandler) rank = 1;
      const distance =
        (pathDistance ?? 0) +
        (handlerDistance ?? 0) +
        (pathQuery || handlerQuery ? 0 : fullPath.length);
      const candidate = { ctrl, route, fullPath, rank, distance };
      if (
        !best ||
        candidate.rank < best.rank ||
        (candidate.rank === best.rank && candidate.distance < best.distance)
      ) {
        best = candidate;
      }
    }
  }
  return best;
}

function enrichRoute(hit: any, root: string, includeBody: boolean): any {
  const file = hit.ctrl.file;
  const result: any = {
    controller: hit.ctrl.name,
    controllerFile: file,
    file,
    basePath: hit.ctrl.basePath,
    guards: [...(hit.ctrl.guards || []), ...(hit.route.guards || [])],
    ...hit.route,
    fullPath: hit.fullPath,
    startLine: null,
    endLine: null,
  };
  try {
    const source = fs.readFileSync(path.join(root, file), "utf-8");
    const span = readMethodSpan(source, String(hit.route.handler || ""));
    if (span) {
      result.startLine = span.startLine;
      result.endLine = span.endLine;
      if (includeBody) result.body = span.body;
    }
  } catch {
    if (includeBody) result.body = null;
  }
  return result;
}

function collectRouteQueries(args: any): RouteQuery[] | null {
  const queries: RouteQuery[] = [];
  if (Array.isArray(args?.routes)) {
    for (const route of args.routes) {
      if (!route || typeof route !== "object") continue;
      queries.push({
        method: typeof route.method === "string" ? route.method : undefined,
        path: typeof route.path === "string" ? route.path : undefined,
        handler: typeof route.handler === "string" ? route.handler : undefined,
      });
    }
  }
  if (Array.isArray(args?.paths)) {
    for (const entry of args.paths) {
      if (typeof entry === "string" && entry) queries.push({ path: entry });
    }
  }
  return queries.length > 0 ? queries.slice(0, MAX_ROUTE_BATCH) : null;
}

export function lookupRoutes(map: any, root: string, args: any): any {
  const includeBody = args?.includeBody !== false;
  const batch = collectRouteQueries(args);
  if (batch) {
    return {
      routes: batch.map((query) => {
        const hit = findBestRoute(map, query, "and");
        if (!hit) return { ...query, error: "Route not found. Use list_routes." };
        return enrichRoute(hit, root, includeBody);
      }),
    };
  }
  const hit = findBestRoute(
    map,
    { handler: args?.handler, path: args?.path, method: args?.method },
    "or",
  );
  if (!hit) return { error: "Route not found. Use list_routes." };
  return enrichRoute(hit, root, includeBody);
}

const MAX_NAME_BATCH = 20;
export const NAME_ARGS_ERROR =
  "Pass name or names. Use name for one symbol, or names for up to 20.";

function collectNames(args: any): string[] | null {
  if (!Array.isArray(args?.names)) return null;
  const names: string[] = [];
  if (typeof args?.name === "string" && args.name.trim()) names.push(args.name.trim());
  for (const entry of args.names) {
    if (typeof entry === "string" && entry.trim()) names.push(entry.trim());
  }
  const unique = [...new Set(names)];
  return unique.length > 0 ? unique.slice(0, MAX_NAME_BATCH) : null;
}

function lookupOneDto(map: any, root: string, name: string): any {
  const key = name.toLowerCase();
  const found = (map.sharedTypes || []).find(
    (item: any) => String(item.name).toLowerCase() === key,
  );
  if (!found) return { name, error: `Type "${name}" not found.` };
  const result: any = { ...found, file: found.file, startLine: null, endLine: null };
  try {
    const source = fs.readFileSync(path.join(root, found.file), "utf-8");
    const span = readNamedSource(source, String(found.name), 12_000);
    if (span) {
      result.startLine = span.startLine;
      result.endLine = span.endLine;
      result.snippet = span.body;
    } else {
      result.snippet = readFileSnippet(found.file, root);
    }
  } catch {
    result.snippet = `[file not found: ${found.file}]`;
  }
  return result;
}

export function lookupDtos(map: any, root: string, args: any): any {
  const batch = collectNames(args);
  if (batch) return { types: batch.map((name) => lookupOneDto(map, root, name)) };
  if (typeof args?.name !== "string" || !args.name.trim()) return { error: NAME_ARGS_ERROR };
  const one = lookupOneDto(map, root, args.name.trim());
  if (one.error) return { error: one.error };
  return one;
}

function lookupOneProvider(
  map: any,
  root: string,
  name: string,
  includeSource: boolean,
  maxChars: number,
): any {
  const key = name.toLowerCase();
  const found = (map.providers || []).find((item: any) => String(item.name).toLowerCase() === key);
  if (!found) return { name, error: `Provider "${name}" not found.` };
  const result: any = {
    ...found,
    file: found.file,
    startLine: null,
    endLine: null,
  };
  try {
    const source = fs.readFileSync(path.join(root, found.file), "utf-8");
    const span = readNamedSource(source, String(found.name), maxChars);
    if (span) {
      result.startLine = span.startLine;
      result.endLine = span.endLine;
      if (includeSource) result.body = span.body;
    } else if (includeSource) {
      result.startLine = 1;
      result.endLine = source.split("\n").length;
      result.body =
        source.length > maxChars ? source.slice(0, maxChars) + "\n… [truncated]" : source;
    }
  } catch {
    if (includeSource) result.body = null;
  }
  return result;
}

export function lookupProviders(map: any, root: string, args: any): any {
  const includeSource = args?.includeSource !== false && args?.includeBody !== false;
  const batch = collectNames(args);
  if (batch) {
    return {
      providers: batch.map((name) =>
        lookupOneProvider(map, root, name, includeSource, MAX_PROVIDER_BATCH_CHARS),
      ),
    };
  }
  if (typeof args?.name !== "string" || !args.name.trim()) return { error: NAME_ARGS_ERROR };
  const one = lookupOneProvider(
    map,
    root,
    args.name.trim(),
    includeSource,
    MAX_PROVIDER_SOURCE_CHARS,
  );
  if (one.error && !one.file) return { error: one.error };
  return one;
}

const SPEC_KINDS = ["spec", "test"];
const SPEC_EXTS = ["ts", "tsx", "js", "jsx"];

/** Sibling and __tests__ specs whose base name matches the source file. Paths only. */
export function findRelatedTests(root: string, sourceFile: string): string[] {
  const match = sourceFile.match(/^(.*)\.(tsx|ts|jsx|js|mts|cts)$/);
  if (!match) return [];
  const stemPath = match[1];
  if (/\.(spec|test)$/.test(stemPath)) return [];
  const dir = path.posix.dirname(stemPath);
  const base = path.posix.basename(stemPath);
  const parent = path.posix.dirname(dir);
  const candidates: string[] = [];
  for (const kind of SPEC_KINDS) {
    for (const ext of SPEC_EXTS) {
      candidates.push(`${dir}/${base}.${kind}.${ext}`);
      candidates.push(`${dir}/__tests__/${base}.${kind}.${ext}`);
      if (parent && parent !== ".") candidates.push(`${parent}/__tests__/${base}.${kind}.${ext}`);
    }
  }
  const found: string[] = [];
  for (const relPath of candidates) {
    const normalized = relPath.replace(/^\.\//, "");
    if (found.includes(normalized)) continue;
    if (fs.existsSync(path.join(root, normalized))) found.push(normalized);
  }
  return found;
}

const MIGRATION_TASK = /\b(migrations?|migrate)\b/i;
const MIGRATION_SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "coverage",
  ".git",
  ".context-kit",
  "tmp",
  ".next",
  "build",
]);

function isMigrationPath(relPath: string): boolean {
  return (
    /(^|\/)(migrations|migrate)(\/|$)/i.test(relPath) ||
    /migration/i.test(path.posix.basename(relPath))
  );
}

/** Up to three migration files when the task mentions migrations. Paths only. */
export function findRelatedMigrations(root: string, task: string, keywords: string[]): string[] {
  if (!MIGRATION_TASK.test(task || "")) return [];
  const found: { file: string; rank: number }[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6 || found.length >= 40) return;
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (MIGRATION_SKIP_DIRS.has(name)) continue;
      const abs = path.join(dir, name);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        walk(abs, depth + 1);
        continue;
      }
      if (!stat.isFile()) continue;
      const relPath = path.relative(root, abs).split(path.sep).join("/");
      if (!isMigrationPath(relPath)) continue;
      const hay = relPath.toLowerCase();
      const focus = keywords.filter((keyword) => keyword !== "migration" && keyword !== "migrate");
      const matched = focus.some((keyword) => keyword.length >= 3 && hay.includes(keyword));
      found.push({ file: relPath, rank: matched ? 0 : 1 });
    }
  };
  walk(root, 0);
  found.sort(
    (a, b) => a.rank - b.rank || a.file.length - b.file.length || a.file.localeCompare(b.file),
  );
  const picked: string[] = [];
  for (const hit of found) {
    if (picked.length >= 3) break;
    if (!picked.includes(hit.file)) picked.push(hit.file);
  }
  return picked;
}

function bundleInstruction(
  task: string,
  files: string[],
  withContent: string[],
  pathOnly: string[],
  symbolCount = 0,
  relatedTestCount = 0,
  relatedMigrationCount = 0,
): string {
  const lines = [
    `CONTEXT BUNDLE for task: "${task}"`,
    `${files.length} files. Work from these files.`,
  ];
  if (withContent.length > 0) {
    lines.push(`Full content is included for: ${withContent.join(", ")}.`);
  }
  if (pathOnly.length > 0) {
    lines.push(`May also be relevant (paths only, no content): ${pathOnly.join(", ")}.`);
  }
  if (symbolCount > 0) {
    lines.push(
      "The symbol index lists exported functions, classes, methods, and types with file:line. Use it instead of Grep.",
    );
  }
  lines.push(
    "signatures lists exported classes, public methods with params and return types, types/DTOs, and Nest routes with guards or permission decorators, plus line ranges. Read only those slices.",
  );
  lines.push(
    "persistence lists schemas, repositories, ports, and modules for the entities involved. template is an analogous existing endpoint (controller + service + shared types) with line ranges.",
  );
  if (relatedTestCount > 0) {
    lines.push(
      "relatedTests lists matching spec files by path only. They are outside the file budget; open one when you need it.",
    );
  }
  if (relatedMigrationCount > 0) {
    lines.push(
      "relatedMigrations lists up to three migration files by path only. They are outside the file budget.",
    );
  }
  lines.push(
    "Trust the included content. Do not re-read a file already included unless it was modified.",
  );
  lines.push(
    "Plan each file's change, then apply it in one complete edit. Do not rewrite the same file in many small steps.",
  );
  lines.push(
    "You may Read a file outside this bundle only when you need a specific symbol that is not here.",
  );
  return lines.join("\n");
}

export interface IndexedSymbol {
  file: string;
  line: number;
  kind: string;
  name: string;
  signature: string;
}

function compactSignature(line: string): string {
  return line
    .replace(/\s+/g, " ")
    .replace(/[{;]\s*$/, "")
    .trim()
    .slice(0, 120);
}

/** Exported symbols and class methods in the bundle files, one compact line each. */
export function collectSymbolIndex(root: string, files: string[], limit = 60): IndexedSymbol[] {
  const found: IndexedSymbol[] = [];
  const skipMethod = new Set(["if", "for", "while", "switch", "catch", "function"]);
  for (const file of files) {
    if (found.length >= limit) break;
    let source = "";
    try {
      source = fs.readFileSync(path.join(root, file), "utf-8");
    } catch {
      continue;
    }
    const lines = source.split("\n");
    let depth = 0;
    let classCloseAt = -1;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const trimmed = raw.trim();
      const comment =
        trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*");
      if (!comment) {
        if (classCloseAt >= 0 && depth <= classCloseAt) classCloseAt = -1;
        if (classCloseAt < 0) {
          const exp = trimmed.match(
            /^export\s+(?:declare\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?(function|class|interface|type|enum)\s+(\w+)/,
          );
          if (exp && found.length < limit) {
            found.push({
              file,
              line: i + 1,
              kind: exp[1],
              name: exp[2],
              signature: compactSignature(trimmed),
            });
            if (exp[1] === "class") classCloseAt = depth;
          }
        } else if (depth === classCloseAt + 1 && found.length < limit) {
          const method = trimmed.match(
            /^(?:public\s+|static\s+|async\s+|readonly\s+|override\s+|abstract\s+|get\s+|set\s+)*(\w+)\s*(?:<[^>]*>)?\s*\(/,
          );
          if (
            method &&
            !trimmed.startsWith("private") &&
            !trimmed.startsWith("protected") &&
            !trimmed.startsWith("#") &&
            !skipMethod.has(method[1])
          ) {
            found.push({
              file,
              line: i + 1,
              kind: "method",
              name: method[1],
              signature: compactSignature(trimmed),
            });
          }
        }
      }
      depth += (raw.match(/\{/g) || []).length - (raw.match(/\}/g) || []).length;
    }
  }
  return found;
}

function metadataTokens(slices: FileSlice[]): number {
  const preview = {
    files: slices.map((s) => s.file),
    schemas: slices.flatMap((s) => s.schemas),
    routes: slices.flatMap((s) => s.routes),
    providers: slices.flatMap((s) => s.providers),
    sharedTypes: slices.flatMap((s) => s.sharedTypes),
    snippets: {},
    alsoRelevant: slices.filter((s) => s.score < CORE_FILE_SCORE).map((s) => s.file),
  };
  return estimateTokens(JSON.stringify(preview)) + 400;
}

export function traceMcpTool(root: string, toolName: string, args: any, result: any): void {
  try {
    ensureDataDir(root);
    const summary: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args || {})) {
      if (key === "projectRoot") continue;
      if (typeof value === "string") summary[key] = value.slice(0, 200);
      else if (typeof value === "number" || typeof value === "boolean") summary[key] = value;
    }
    const timestamp = new Date().toISOString();
    const mcpEvent: Record<string, unknown> = {
      timestamp,
      event: "mcp",
      toolName,
      args: summary,
    };
    if (toolName === "build_context_bundle" && result && Array.isArray(result.files)) {
      mcpEvent.task = typeof args?.task === "string" ? args.task : "";
      mcpEvent.fileCount = result.files.length;
      mcpEvent.tokenEstimate = result.tokenEstimate;
      mcpEvent.files = result.files;
      const markerDir = guardStateDir(root);
      fs.mkdirSync(markerDir, { recursive: true });
      const marker: BundleMarker = {
        timestamp,
        task: typeof args?.task === "string" ? args.task : "",
        files: result.files,
        tokenEstimate: result.tokenEstimate || 0,
      };
      fs.writeFileSync(bundleMarkerPath(root), JSON.stringify(marker));
    }
    fs.appendFileSync(tokenUsagePath(root), JSON.stringify(mcpEvent) + "\n");
  } catch {
    /* best-effort tracing */
  }
}

interface ScoredFile {
  file: string;
  score: number;
  source: string;
}

/**
 * Rare keywords keep their full weight. A term that appears in most indexed
 * files is scaled down so it cannot outrank a specific name.
 */
export function keywordWeights(map: any, keywords: string[]): Map<string, number> {
  const docs: string[] = [];
  const push = (file: string, extra: string) => {
    if (!file && !extra) return;
    docs.push(`${file} ${extra}`.toLowerCase());
  };
  for (const item of map.schemas || [])
    push(item.file, `${item.name || ""} ${item.collection || ""}`);
  for (const item of map.providers || []) push(item.file, item.name || "");
  for (const item of map.controllers || []) push(item.file, item.name || "");
  for (const item of map.sharedTypes || []) push(item.file, item.name || "");
  for (const item of map.modules || []) push(item.file, item.name || "");
  const total = Math.max(docs.length, 1);
  const weights = new Map<string, number>();
  let max = 0;
  for (const keyword of keywords) {
    let df = 0;
    for (const doc of docs) if (doc.includes(keyword)) df++;
    const idf = Math.log((total + 1) / (df + 1)) + 1;
    weights.set(keyword, idf);
    if (idf > max) max = idf;
  }
  if (max > 0) {
    for (const [keyword, weight] of weights) weights.set(keyword, weight / max);
  }
  return weights;
}

function scoreEntityMatch(name: string, keywords: string[], weights?: Map<string, number>): number {
  const lower = name.toLowerCase();
  const baseName = lower.replace(/(document|controller|service|module|mapper|schema)$/i, "");
  let score = 0;
  for (const kw of keywords) {
    const weight = weights?.get(kw) ?? 1;
    if (lower === kw || baseName === kw) score += 10 * weight;
    else if (lower.startsWith(kw) || baseName.startsWith(kw)) score += 5 * weight;
    else if (lower.includes(kw) && kw.length >= 4) score += 1 * weight;
  }
  return score;
}

function scoreTextMatch(text: string, keywords: string[], weights?: Map<string, number>): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    if (!lower.includes(kw)) continue;
    const weight = weights?.get(kw) ?? 1;
    score += (kw.length >= 5 ? 2 : 1) * weight;
  }
  return score;
}

export function searchSymbols(
  map: any,
  args: { query?: string; kind?: string; limit?: number },
  root?: string,
): { matches?: any[]; error?: string } {
  const query = (args.query || "").trim().toLowerCase();
  if (!query) return { error: "query is required" };
  const kind = (args.kind || "").trim().toLowerCase();
  const limit = Math.min(50, Math.max(1, Math.floor(args.limit || 20)));
  const matches: any[] = [];
  const hit = (...parts: string[]) => parts.some((part) => part.toLowerCase().includes(query));
  const push = (item: any) => {
    if (matches.length < limit) matches.push(item);
  };
  const want = (value: string) => !kind || kind === value;

  if (want("module")) {
    for (const mod of map.modules || []) {
      if (!hit(mod.name || "", mod.file || "")) continue;
      push({ name: mod.name, kind: "module", file: mod.file });
    }
  }
  if (want("controller")) {
    for (const ctrl of map.controllers || []) {
      if (!hit(ctrl.name || "", ctrl.file || "", ctrl.basePath || "")) continue;
      push({ name: ctrl.name, kind: "controller", file: ctrl.file, basePath: ctrl.basePath });
    }
  }
  if (want("route") || want("method") || want("handler")) {
    for (const ctrl of map.controllers || []) {
      for (const route of ctrl.routes || []) {
        const fullPath = ctrl.basePath + (route.path ? "/" + route.path : "");
        if (!hit(route.handler || "", fullPath, ctrl.name || "")) continue;
        push({
          name: route.handler,
          kind: "route",
          file: ctrl.file,
          method: route.method,
          path: fullPath,
          permissions: route.permissions || [],
        });
      }
    }
  }
  const providerKinds = new Set([
    "service",
    "port",
    "mapper",
    "guard",
    "interceptor",
    "scheduler",
    "other",
  ]);
  if (want("provider") || providerKinds.has(kind)) {
    for (const provider of map.providers || []) {
      if (kind && kind !== "provider" && provider.kind !== kind) continue;
      if (!hit(provider.name || "", provider.file || "")) continue;
      push({ name: provider.name, kind: provider.kind, file: provider.file });
    }
  }
  if (want("method") || want("provider") || providerKinds.has(kind)) {
    for (const provider of map.providers || []) {
      if (kind && providerKinds.has(kind) && kind !== "provider" && provider.kind !== kind)
        continue;
      for (const method of provider.methods || []) {
        if (!hit(method)) continue;
        push({ name: method, kind: "method", file: provider.file, provider: provider.name });
      }
    }
  }
  if (want("schema") || want("field")) {
    for (const schema of map.schemas || []) {
      const schemaHit = hit(schema.name || "", schema.collection || "", schema.file || "");
      if (schemaHit && want("schema")) {
        push({
          name: schema.name,
          kind: "schema",
          file: schema.file,
          collection: schema.collection,
          fields: (schema.fields || []).slice(0, 8).map((field: { name?: string }) => field.name),
        });
      }
      for (const field of schema.fields || []) {
        if (!hit(field.name || "")) continue;
        push({ name: field.name, kind: "field", file: schema.file, schema: schema.name });
      }
    }
  }
  if (want("type") || want("dto") || want("shared") || want("member")) {
    for (const shared of map.sharedTypes || []) {
      if (
        (want("type") || want("dto") || want("shared")) &&
        hit(shared.name || "", shared.file || "")
      ) {
        push({
          name: shared.name,
          kind: shared.kind || "type",
          file: shared.file,
          members: (shared.members || []).slice(0, 8),
        });
      }
      for (const member of shared.members || []) {
        if (!hit(String(member))) continue;
        push({ name: member, kind: "member", file: shared.file, parent: shared.name });
      }
    }
  }
  if (matches.length === 0 && root) {
    for (const fallback of scanWorkspaceSymbols(root, args.query || "", limit)) {
      push(fallback);
    }
  }
  return { matches };
}

const REFERENCE_SKIP = new Set(["node_modules", "dist", ".next", "coverage", ".context-kit"]);

function symbolPattern(query: string): RegExp {
  const trimmed = query.trim();
  if (/^[A-Za-z_$][\w$]*$/.test(trimmed)) return new RegExp(`\\b${escapeRegExp(trimmed)}\\b`);
  return new RegExp(escapeRegExp(trimmed));
}

function isDeclaredSymbol(line: string, query: string): boolean {
  const name = query.trim();
  if (!/^[A-Za-z_$][\w$]*$/.test(name)) {
    return (
      line.includes(`"${name}"`) || line.includes(`'${name}'`) || line.includes("`" + name + "`")
    );
  }
  const q = escapeRegExp(name);
  return (
    new RegExp(
      `\\b(?:export\\s+)?(?:async\\s+)?(?:function|const|let|class|type|interface|enum)\\s+${q}\\b`,
    ).test(line) ||
    new RegExp(
      `^\\s*(?:(?:public|private|protected|async|static|readonly|override|get|set|abstract)\\s+)*${q}\\s*\\(`,
    ).test(line)
  );
}

/** Capped .ts scan used when the repo map has no hit for the query. */
export function scanWorkspaceSymbols(
  root: string,
  query: string,
  limit: number,
): { name: string; kind: "workspace_match"; file: string; line: number; snippet: string }[] {
  const needle = query.trim();
  if (!needle || limit <= 0) return [];
  const pattern = symbolPattern(needle);
  const rootAbs = path.resolve(root);
  const declared: {
    name: string;
    kind: "workspace_match";
    file: string;
    line: number;
    snippet: string;
  }[] = [];
  const literals: {
    name: string;
    kind: "workspace_match";
    file: string;
    line: number;
    snippet: string;
  }[] = [];
  const record = (file: string, line: number, text: string, declaredHit: boolean) => {
    const item = {
      name: needle,
      kind: "workspace_match" as const,
      file,
      line,
      snippet: text.trim().slice(0, 200),
    };
    if (declaredHit) declared.push(item);
    else if (literals.length < limit) literals.push(item);
  };
  const walk = (dir: string) => {
    if (declared.length >= limit) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (declared.length >= limit) return;
      if (REFERENCE_SKIP.has(entry.name)) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith(".ts") || entry.name.endsWith(".d.ts")) continue;
      let text = "";
      try {
        if (fs.statSync(abs).size > 512 * 1024) continue;
        text = fs.readFileSync(abs, "utf-8");
      } catch {
        continue;
      }
      const lines = text.split("\n");
      const relFile = path.relative(rootAbs, abs).split(path.sep).join("/");
      for (let i = 0; i < lines.length; i++) {
        if (!pattern.test(lines[i])) continue;
        record(relFile, i + 1, lines[i], isDeclaredSymbol(lines[i], needle));
        if (declared.length >= limit) return;
      }
    }
  };
  walk(rootAbs);
  return [...declared, ...literals].slice(0, limit);
}

export function findReferences(
  root: string,
  args: { symbol?: string; scope?: string; limit?: number },
): {
  symbol?: string;
  references?: { file: string; line: number; text: string }[];
  error?: string;
} {
  const symbol = (args.symbol || "").trim();
  if (!symbol) return { error: "symbol is required" };
  const limit = Math.min(100, Math.max(1, Math.floor(args.limit || 25)));
  const scopeRel = (args.scope || "").replace(/\\/g, "/").replace(/^\/+/, "");
  const scopeAbs = path.resolve(root, scopeRel);
  const rootAbs = path.resolve(root);
  if (scopeAbs !== rootAbs && !scopeAbs.startsWith(rootAbs + path.sep)) {
    return { error: "scope must stay inside the project root" };
  }
  const pattern = new RegExp(`\\b${escapeRegExp(symbol)}\\b`);
  const references: { file: string; line: number; text: string }[] = [];

  const walk = (dir: string) => {
    if (references.length >= limit) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (references.length >= limit) return;
      if (REFERENCE_SKIP.has(entry.name)) continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!entry.isFile() || !/\.(tsx?|jsx?|mjs|cjs)$/.test(entry.name)) continue;
      let text = "";
      try {
        text = fs.readFileSync(abs, "utf-8");
      } catch {
        continue;
      }
      const lines = text.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (!pattern.test(lines[i])) continue;
        references.push({
          file: path.relative(rootAbs, abs).split(path.sep).join("/"),
          line: i + 1,
          text: lines[i].trim().slice(0, 200),
        });
        if (references.length >= limit) return;
      }
    }
  };

  walk(scopeAbs);
  return { symbol, references };
}

function dispatch(map: any, root: string, tool: string, args: any): any {
  switch (tool) {
    case "list_modules":
      return map.modules.map((m: any) => ({
        name: m.name,
        controllers: m.controllers.length,
        providers: m.providers.length,
        imports: m.imports.length,
      }));

    case "get_module": {
      const name = (args.name || "").toLowerCase();
      return (
        map.modules.find(
          (m: any) => m.name.toLowerCase() === name || m.name.toLowerCase() === name + "module",
        ) || { error: `Module "${args.name}" not found. Use list_modules.` }
      );
    }

    case "list_routes": {
      const routes: any[] = [];
      for (const ctrl of map.controllers) {
        for (const r of ctrl.routes) {
          const fullPath = ctrl.basePath + (r.path ? "/" + r.path : "");
          if (args.method && r.method !== args.method.toUpperCase()) continue;
          if (args.path && !fullPath.includes(args.path)) continue;
          routes.push({
            method: r.method,
            path: fullPath,
            handler: `${ctrl.name}.${r.handler}`,
            permissions: r.permissions,
          });
        }
      }
      return routes;
    }

    case "get_route":
      return lookupRoutes(map, root, args);

    case "get_schema": {
      const name = (args.name || "").toLowerCase();
      return (
        map.schemas.find(
          (s: any) =>
            s.name.toLowerCase() === name ||
            s.collection.toLowerCase() === name ||
            s.name.toLowerCase() === name + "document",
        ) || { error: `Schema "${args.name}" not found.` }
      );
    }

    case "get_dto":
      return lookupDtos(map, root, args);

    case "get_provider":
      return lookupProviders(map, root, args);

    case "search_symbols":
      return searchSymbols(map, args, root);

    case "find_references":
      return findReferences(root, args);

    case "build_context_bundle": {
      const task = args.task || "";
      const keywords = extractKeywords(task.toLowerCase());
      const weights = keywordWeights(map, keywords);
      const accessQuery = taskMentionsAccess(task);
      if (keywords.length === 0 && !accessQuery)
        return {
          files: [],
          schemas: [],
          routes: [],
          providers: [],
          sharedTypes: [],
          tokenEstimate: 0,
          hint: "No meaningful keywords.",
        };

      const scored: ScoredFile[] = [];

      for (const s of map.schemas) {
        const sc =
          scoreEntityMatch(s.name, keywords, weights) +
          scoreEntityMatch(s.collection, keywords, weights);
        if (sc > 0) scored.push({ file: s.file, score: sc, source: `schema:${s.name}` });
      }
      for (const p of map.providers) {
        const sc = scoreEntityMatch(p.name, keywords, weights);
        if (sc > 0) scored.push({ file: p.file, score: sc, source: `provider:${p.name}` });
      }
      for (const ctrl of map.controllers) {
        const ctrlScore = scoreEntityMatch(ctrl.name, keywords, weights);
        for (const r of ctrl.routes) {
          const rScore = scoreTextMatch(
            `${r.handler} ${r.path} ${(r.permissions || []).join(" ")}`,
            keywords,
            weights,
          );
          if (ctrlScore + rScore > 0)
            scored.push({
              file: ctrl.file,
              score: ctrlScore + rScore,
              source: `route:${ctrl.name}.${r.handler}`,
            });
        }
      }
      for (const t of map.sharedTypes) {
        const nameScore = scoreEntityMatch(t.name, keywords, weights);
        const stemScore = isSharedPath(t.file)
          ? scoreEntityMatch(fileStem(t.file), keywords, weights)
          : 0;
        let sc = Math.max(nameScore, stemScore);
        if (isSharedPath(t.file) && sc >= 5) sc = Math.max(sc, CORE_FILE_SCORE);
        if (sc > 0) scored.push({ file: t.file, score: sc, source: `type:${t.name}` });
      }

      const coreDirs = new Set<string>();
      for (const e of scored) {
        if (e.score >= 5) {
          const parts = e.file.split("/");
          for (let i = 1; i <= Math.min(parts.length - 1, 3); i++)
            coreDirs.add(parts.slice(0, i).join("/"));
        }
      }
      if (coreDirs.size > 0) {
        for (const e of scored) {
          if (e.score <= 2) {
            const parts = e.file.split("/");
            const inCoreSubtree = Array.from({ length: Math.min(parts.length - 1, 3) }, (_, i) =>
              parts.slice(0, i + 1).join("/"),
            ).some((p) => coreDirs.has(p));
            if (!inCoreSubtree) e.score = 0;
          }
        }
      }

      if (keywords.length > 0) expandVerticalSlice(scored, map, root, keywords);
      expandBindings(scored, map);
      boostAccessFiles(scored, map, task, keywords);
      dropToolOwned(
        scored,
        root,
        [...collectMapFiles(map), ...scored.map((entry) => entry.file)],
        keywords,
      );

      scored.sort((a, b) => b.score - a.score);

      const { maxFiles, tokenBudget } = resolveBundleLimits(root, args);
      const schemaFiles = new Set<string>(
        (map.schemas || []).map((schema: { file?: string }) => schema.file || ""),
      );
      const partitioned = partitionBundleFiles(scored, maxFiles, { schemaFiles });
      let trimmedCount = partitioned.trimmedFiles;
      const slices = partitioned.selected.map((entry) => fileSlice(map, entry.file, entry.score));
      const kept: FileSlice[] = [];
      for (const slice of slices) {
        if (kept.length > 0 && metadataTokens([...kept, slice]) > tokenBudget) {
          trimmedCount++;
          continue;
        }
        kept.push(slice);
      }

      const bundle: any = {
        files: kept.map((s) => s.file),
        schemas: kept.flatMap((s) => s.schemas),
        routes: kept.flatMap((s) => s.routes),
        providers: kept.flatMap((s) => s.providers),
        sharedTypes: kept.flatMap((s) => s.sharedTypes),
        snippets: {},
        alsoRelevant: kept.filter((s) => s.score < CORE_FILE_SCORE).map((s) => s.file),
        matchedKeywords: keywords,
        tokenBudget,
        maxFiles,
      };
      const coreKept = kept.filter((s) => s.score >= CORE_FILE_SCORE).map((s) => s.file);
      bundle.symbols = collectSymbolIndex(root, bundle.files);
      bundle.signatures = extractSignaturesFromRoot(root, bundle.files);
      bundle.persistence = collectPersistence(root, map, keywords, bundle.files);
      const template = findAnalogousTemplate(root, map, keywords);
      if (template) bundle.template = template;
      bundle.charCap = BUNDLE_CHAR_CAP;
      bundle.instruction = bundleInstruction(
        args.task,
        bundle.files,
        coreKept,
        bundle.alsoRelevant,
        bundle.symbols.length,
      );
      attachCoreSnippets(bundle, coreKept, tokenBudget, (file) => readFileFull(file, root));
      const refreshInstruction = () => {
        const withContent = Object.keys(bundle.snippets);
        const pathOnly = bundle.files.filter((f: string) => !bundle.snippets[f]);
        bundle.instruction = bundleInstruction(
          args.task,
          bundle.files,
          withContent,
          pathOnly,
          (bundle.symbols || []).length,
          (bundle.relatedTests || []).length,
          (bundle.relatedMigrations || []).length,
        );
      };
      refreshInstruction();
      while (bundle.symbols.length > 0 && estimateTokens(JSON.stringify(bundle)) > tokenBudget) {
        bundle.symbols.pop();
        refreshInstruction();
      }
      while (
        Object.keys(bundle.snippets).length > 0 &&
        estimateTokens(JSON.stringify(bundle)) > tokenBudget
      ) {
        const keys = Object.keys(bundle.snippets);
        delete bundle.snippets[keys[keys.length - 1]];
        refreshInstruction();
      }

      const relatedTests = bundle.files
        .map((file: string) => ({ source: file, tests: findRelatedTests(root, file) }))
        .filter((entry: { tests: string[] }) => entry.tests.length > 0);
      if (relatedTests.length > 0) bundle.relatedTests = relatedTests;
      refreshInstruction();
      while (
        bundle.relatedTests?.length > 0 &&
        estimateTokens(JSON.stringify(bundle)) > tokenBudget
      ) {
        bundle.relatedTests.pop();
        refreshInstruction();
      }
      if (bundle.relatedTests?.length === 0) delete bundle.relatedTests;

      const migrations = findRelatedMigrations(root, args.task || "", keywords);
      if (migrations.length > 0) {
        bundle.relatedMigrations = migrations;
        refreshInstruction();
        while (
          bundle.relatedMigrations.length > 0 &&
          estimateTokens(JSON.stringify(bundle)) > tokenBudget
        ) {
          bundle.relatedMigrations.pop();
          refreshInstruction();
        }
        if (bundle.relatedMigrations.length === 0) delete bundle.relatedMigrations;
      }

      while (bundle.symbols?.length > 0 && estimateTokens(JSON.stringify(bundle)) > tokenBudget) {
        bundle.symbols.pop();
        refreshInstruction();
      }
      const overCap = () =>
        estimateTokens(JSON.stringify(bundle)) > tokenBudget ||
        bundleCharLength(bundle) > BUNDLE_CHAR_CAP;
      while (Object.keys(bundle.snippets).length > 0 && overCap()) {
        const keys = Object.keys(bundle.snippets);
        delete bundle.snippets[keys[keys.length - 1]];
        refreshInstruction();
      }
      while (bundle.signatures?.length > 8 && overCap()) {
        bundle.signatures.pop();
      }
      while (bundle.persistence?.length > 0 && overCap()) {
        const last = bundle.persistence[bundle.persistence.length - 1];
        if (last.signatures?.length > 0) last.signatures.pop();
        else bundle.persistence.pop();
      }
      while (bundle.signatures?.length > 0 && overCap()) {
        bundle.signatures.pop();
      }
      if (bundle.template && overCap()) delete bundle.template;
      if (bundle.persistence?.length === 0) delete bundle.persistence;
      if (bundle.signatures?.length === 0) delete bundle.signatures;
      const refreshSize = () => {
        bundle.tokenEstimate = estimateTokens(JSON.stringify(bundle));
        bundle.charLength = bundleCharLength(bundle);
      };
      refreshSize();
      while (bundle.signatures?.length > 0 && bundleCharLength(bundle) > BUNDLE_CHAR_CAP) {
        bundle.signatures.pop();
      }
      while (bundle.persistence?.length > 0 && bundleCharLength(bundle) > BUNDLE_CHAR_CAP) {
        bundle.persistence.pop();
      }
      refreshSize();
      while (bundleCharLength(bundle) > BUNDLE_CHAR_CAP && bundle.signatures?.length > 0) {
        bundle.signatures.pop();
        refreshSize();
      }
      if (trimmedCount > 0) bundle.trimmedFiles = trimmedCount;
      return bundle;
    }

    default:
      return { error: `Unknown tool: ${tool}` };
  }
}

export function buildContextBundle(map: any, root: string, args: any): any {
  return dispatch(map, root, "build_context_bundle", args);
}

function sendJson(obj: any) {
  process.stdout.write(JSON.stringify(obj) + "\n");
}

function handleMessage(msg: any) {
  const id = msg.id;
  const method: string = msg.method || "";

  if (method === "initialize") {
    if (msg.params?.roots) {
      mcpRoots = msg.params.roots
        .map((r: any) => {
          const uri: string = r.uri || r;
          return uri.startsWith("file://") ? uri.slice(7) : uri;
        })
        .filter((r: string) => r);
    }
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "context-kit", version: "0.1.0" },
      },
    });
  }

  if (method === "notifications/initialized") return;

  if (method === "tools/list") {
    return sendJson({ jsonrpc: "2.0", id, result: { tools: listedTools() } });
  }

  if (method === "tools/call") {
    const toolName = msg.params?.name || "unknown";
    const args = msg.params?.arguments || {};
    const root = resolveRoot(args);
    const result = withMap(args, (map, resolvedRoot) =>
      dispatch(map, resolvedRoot, toolName, args),
    );
    if (root) traceMcpTool(root, toolName, args, result);
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
    });
  }

  sendJson({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}

export function startMcpServer(): void {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line: string) => {
    try {
      handleMessage(JSON.parse(line));
    } catch {
      sendJson({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
  });
}

if (require.main === module) startMcpServer();
