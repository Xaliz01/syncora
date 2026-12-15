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
import { resolveProjectRoot, mapPath } from "./project";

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
]);

function extractKeywords(task: string): string[] {
  return task
    .toLowerCase()
    .split(/[\s,;.!?()]+/)
    .map((w) => w.replace(/s$/, ""))
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function scoreMatch(text: string, keywords: string[]): number {
  let score = 0;
  const lower = text.toLowerCase();
  for (const kw of keywords) if (lower.includes(kw)) score++;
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
      const threshold = Math.max(1, Math.floor(keywords.length * 0.3));
      const fileSet = new Set<string>();
      const bundle: any = { files: [], schemas: [], routes: [], providers: [], sharedTypes: [] };
      for (const ctrl of map.controllers)
        for (const r of ctrl.routes) {
          if (
            scoreMatch(
              `${ctrl.name} ${ctrl.basePath} ${r.handler} ${r.path} ${r.permissions.join(" ")}`,
              keywords,
            ) >= threshold
          ) {
            bundle.routes.push({
              method: r.method,
              path: ctrl.basePath + (r.path ? "/" + r.path : ""),
              handler: `${ctrl.name}.${r.handler}`,
              permissions: r.permissions,
            });
            fileSet.add(ctrl.file);
          }
        }
      for (const s of map.schemas)
        if (
          scoreMatch(
            `${s.name} ${s.collection} ${s.fields.map((f: any) => f.name).join(" ")}`,
            keywords,
          ) >= threshold
        ) {
          bundle.schemas.push({ name: s.name, collection: s.collection, fields: s.fields });
          fileSet.add(s.file);
        }
      for (const p of map.providers)
        if (scoreMatch(p.name, keywords) >= threshold) {
          bundle.providers.push(p);
          fileSet.add(p.file);
        }
      for (const t of map.sharedTypes)
        if (scoreMatch(`${t.name} ${t.members.join(" ")}`, keywords) >= threshold) {
          bundle.sharedTypes.push({ name: t.name, kind: t.kind, file: t.file });
          fileSet.add(t.file);
        }
      bundle.files = Array.from(fileSet).sort();
      bundle.tokenEstimate = estimateTokens(JSON.stringify(bundle, null, 2));
      bundle.matchedKeywords = keywords;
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
