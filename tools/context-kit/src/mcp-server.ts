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
  ensureDataDir,
  type BundleMarker,
} from "./project";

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
      "Get details of a specific route by handler name or path pattern. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        handler: { type: "string", description: "Handler method name" },
        path: { type: "string", description: "Path pattern to match" },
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
    description: "Get a shared DTO/type/interface definition. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Type/interface/enum name" },
        ...PROJECT_ROOT_PROP,
      },
      required: ["name"],
    },
  },
  {
    name: "get_provider",
    description: "Get info about a service, port, mapper, or other provider. Pass projectRoot.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Provider class or function name" },
        ...PROJECT_ROOT_PROP,
      },
      required: ["name"],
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
  "each",
  "into",
  "also",
  "need",
  "want",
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

export function extractKeywords(task: string): string[] {
  return task
    .toLowerCase()
    .replace(FRENCH_ELISION, " ")
    .split(/[\s,;.!?()«»"'`]+/)
    .map((w) => w.replace(/^[ldjnsmcq]'/, ""))
    .map((w) => w.replace(/s$/, ""))
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

const DEFAULT_BUNDLE_TOKEN_BUDGET = 7000;

interface ScoredFile {
  file: string;
  score: number;
  source: string;
}

function scoreEntityMatch(name: string, keywords: string[]): number {
  const lower = name.toLowerCase();
  const baseName = lower.replace(/(document|controller|service|module|mapper|schema)$/i, "");
  let score = 0;
  for (const kw of keywords) {
    if (lower === kw || baseName === kw) score += 10;
    else if (lower.startsWith(kw) || baseName.startsWith(kw)) score += 5;
    else if (lower.includes(kw) && kw.length >= 4) score += 1;
  }
  return score;
}

function scoreTextMatch(text: string, keywords: string[]): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const kw of keywords) {
    if (lower.includes(kw)) score += kw.length >= 5 ? 2 : 1;
  }
  return score;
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

    case "get_route": {
      for (const ctrl of map.controllers) {
        for (const r of ctrl.routes) {
          const fullPath = ctrl.basePath + (r.path ? "/" + r.path : "");
          if (
            (args.handler && r.handler.toLowerCase().includes(args.handler.toLowerCase())) ||
            (args.path && fullPath.includes(args.path))
          ) {
            return {
              controller: ctrl.name,
              controllerFile: ctrl.file,
              basePath: ctrl.basePath,
              guards: [...ctrl.guards, ...r.guards],
              ...r,
              fullPath,
            };
          }
        }
      }
      return { error: "Route not found. Use list_routes." };
    }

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

    case "get_dto": {
      const name = (args.name || "").toLowerCase();
      const dt = map.sharedTypes.find((t: any) => t.name.toLowerCase() === name);
      if (!dt) return { error: `Type "${args.name}" not found.` };
      return { ...dt, snippet: readFileSnippet(dt.file, root) };
    }

    case "get_provider": {
      const name = (args.name || "").toLowerCase();
      return (
        map.providers.find((p: any) => p.name.toLowerCase() === name) || {
          error: `Provider "${args.name}" not found.`,
        }
      );
    }

    case "build_context_bundle": {
      const keywords = extractKeywords((args.task || "").toLowerCase());
      if (keywords.length === 0)
        return {
          files: [],
          schemas: [],
          routes: [],
          providers: [],
          sharedTypes: [],
          tokenEstimate: 0,
          hint: "No meaningful keywords.",
        };

      const tokenBudget = args.tokenBudget || DEFAULT_BUNDLE_TOKEN_BUDGET;
      const scored: ScoredFile[] = [];

      for (const s of map.schemas) {
        const sc = scoreEntityMatch(s.name, keywords) + scoreEntityMatch(s.collection, keywords);
        if (sc > 0) scored.push({ file: s.file, score: sc, source: `schema:${s.name}` });
      }
      for (const p of map.providers) {
        const sc = scoreEntityMatch(p.name, keywords);
        if (sc > 0) scored.push({ file: p.file, score: sc, source: `provider:${p.name}` });
      }
      for (const ctrl of map.controllers) {
        const ctrlScore = scoreEntityMatch(ctrl.name, keywords);
        for (const r of ctrl.routes) {
          const rScore = scoreTextMatch(
            `${r.handler} ${r.path} ${r.permissions.join(" ")}`,
            keywords,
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
        const sc = scoreEntityMatch(t.name, keywords);
        if (sc > 0) scored.push({ file: t.file, score: sc, source: `type:${t.name}` });
      }

      const coreFiles = new Set(scored.filter((e) => e.score >= 5).map((e) => e.file));
      for (const p of map.providers) {
        if (coreFiles.has(p.file)) continue;
        const fp = p.file.toLowerCase();
        const isChainFile =
          fp.includes("/ports/") ||
          fp.includes(".port.") ||
          fp.endsWith(".api.ts") ||
          fp.includes("/mappers/");
        if (isChainFile) {
          const dir = path.dirname(fp);
          if (
            scored.some(
              (e) =>
                e.score >= 5 &&
                path.dirname(e.file.toLowerCase()).startsWith(dir.replace(/\/ports$/, "")),
            )
          ) {
            scored.push({ file: p.file, score: 8, source: `chain:${p.name}` });
          }
        }
      }
      for (const t of map.sharedTypes) {
        if (coreFiles.has(t.file)) continue;
        for (const kw of keywords) {
          if (t.file.toLowerCase().includes(kw) && t.file.endsWith(".ts")) {
            scored.push({ file: t.file, score: 6, source: `shared:${t.name}` });
            break;
          }
        }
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

      scored.sort((a, b) => b.score - a.score);

      const bundle: any = {
        files: [],
        schemas: [],
        routes: [],
        providers: [],
        sharedTypes: [],
        snippets: {},
      };
      const includedFiles = new Set<string>();
      let trimmedCount = 0;

      const metaBudget = Math.floor(tokenBudget * 0.5);

      for (const entry of scored) {
        if (includedFiles.has(entry.file)) continue;
        const file = entry.file;

        const trial: any = {
          schemas: [...bundle.schemas],
          routes: [...bundle.routes],
          providers: [...bundle.providers],
          sharedTypes: [...bundle.sharedTypes],
        };
        for (const s of map.schemas)
          if (s.file === file)
            trial.schemas.push({
              name: s.name,
              collection: s.collection,
              fields: s.fields.map((f: any) => f.name),
            });
        for (const p of map.providers)
          if (p.file === file) trial.providers.push({ name: p.name, kind: p.kind, file: p.file });
        for (const c of map.controllers)
          if (c.file === file)
            trial.routes.push(
              ...c.routes.map((r: any) => ({
                method: r.method,
                path: c.basePath + (r.path ? "/" + r.path : ""),
                handler: r.handler,
              })),
            );
        for (const t of map.sharedTypes)
          if (t.file === file) trial.sharedTypes.push({ name: t.name, file: t.file });

        const trialBundle = {
          ...bundle,
          schemas: trial.schemas,
          routes: trial.routes,
          providers: trial.providers,
          sharedTypes: trial.sharedTypes,
          files: [...Array.from(includedFiles), file],
        };
        if (estimateTokens(JSON.stringify(trialBundle)) > metaBudget && includedFiles.size > 0) {
          trimmedCount++;
          continue;
        }

        bundle.schemas = trial.schemas;
        bundle.routes = trial.routes;
        bundle.providers = trial.providers;
        bundle.sharedTypes = trial.sharedTypes;
        includedFiles.add(file);
      }

      bundle.files = Array.from(includedFiles).sort();

      bundle.instruction = `CONTEXT BUNDLE for task: "${args.task}"\n${bundle.files.length} files. Work ONLY from these files.\nFiles: ${bundle.files.join(", ")}`;
      bundle.matchedKeywords = keywords;
      bundle.tokenBudget = tokenBudget;
      const snippets: Record<string, string> = {};
      bundle.snippets = snippets;
      const topCoreFiles = new Set(scored.filter((e) => e.score >= 8).map((e) => e.file));
      for (const file of bundle.files) {
        const preSize = estimateTokens(JSON.stringify(bundle));
        if (preSize >= tokenBudget - 300) break;
        const content = readFileSnippet(file, root);
        const remaining = tokenBudget - preSize - 300;
        if (remaining <= 50) break;
        const isCore = topCoreFiles.has(file);
        const maxSnippet = isCore ? 3000 : 1000;
        if (content.length <= 500 && estimateTokens(content) <= remaining) {
          snippets[file] = content;
        } else {
          const maxChars = Math.min(Math.floor(remaining * 3.5), maxSnippet);
          if (maxChars > 80) snippets[file] = content.slice(0, maxChars) + "\n… [Read full file]";
        }
        if (estimateTokens(JSON.stringify(bundle)) >= tokenBudget - 100) {
          delete snippets[file];
          break;
        }
      }

      bundle.tokenEstimate = estimateTokens(JSON.stringify(bundle));
      if (trimmedCount > 0) bundle.trimmedFiles = trimmedCount;

      bundle.instruction +=
        "\nYou may Read files outside this bundle if you need a specific symbol, but start with the bundle files.";

      try {
        ensureDataDir(root);
        const jsonlPath = tokenUsagePath(root);
        const mcpEvent = {
          timestamp: new Date().toISOString(),
          event: "mcp",
          toolName: "build_context_bundle",
          task: args.task,
          fileCount: bundle.files.length,
          tokenEstimate: bundle.tokenEstimate,
          files: bundle.files,
        };
        fs.appendFileSync(jsonlPath, JSON.stringify(mcpEvent) + "\n");

        const markerDir = guardStateDir(root);
        fs.mkdirSync(markerDir, { recursive: true });
        const marker: BundleMarker = {
          timestamp: new Date().toISOString(),
          task: args.task || "",
          files: bundle.files,
          tokenEstimate: bundle.tokenEstimate,
        };
        fs.writeFileSync(bundleMarkerPath(root), JSON.stringify(marker));
      } catch {
        /* best-effort tracing */
      }

      return bundle;
    }

    default:
      return { error: `Unknown tool: ${tool}` };
  }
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
    return sendJson({ jsonrpc: "2.0", id, result: { tools: TOOL_DEFS } });
  }

  if (method === "tools/call") {
    const toolName = msg.params?.name;
    const args = msg.params?.arguments || {};
    const result = withMap(args, (map, root) => dispatch(map, root, toolName, args));
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
    });
  }

  sendJson({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
}

function main() {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line: string) => {
    try {
      handleMessage(JSON.parse(line));
    } catch {
      sendJson({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
  });
}

main();
