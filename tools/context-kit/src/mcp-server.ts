/**
 * Minimal MCP (Model Context Protocol) stdio server.
 *
 * Exposes tools on top of the generated repo-map.json:
 *   get_module, get_route, get_dto, get_schema, list_modules,
 *   list_routes, build_context_bundle
 *
 * Protocol: JSON-RPC 2.0 over stdin/stdout (one JSON object per line).
 */

import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";

const MAP_PATH = path.join(__dirname, "..", "output", "repo-map.json");

function loadMap() {
  if (!fs.existsSync(MAP_PATH)) {
    throw new Error(`Repo map not found at ${MAP_PATH}. Run "npm run generate-map" first.`);
  }
  return JSON.parse(fs.readFileSync(MAP_PATH, "utf-8"));
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

function readFileSnippet(relPath: string, rootDir: string): string {
  const absPath = path.join(rootDir, relPath);
  if (!fs.existsSync(absPath)) return `[file not found: ${relPath}]`;
  const content = fs.readFileSync(absPath, "utf-8");
  if (content.length > 12_000) {
    return content.slice(0, 12_000) + "\n… [truncated]";
  }
  return content;
}

const TOOL_DEFS = [
  {
    name: "list_modules",
    description: "List all NestJS modules with their controller/provider counts.",
    inputSchema: { type: "object" as const, properties: {}, required: [] as string[] },
  },
  {
    name: "get_module",
    description: "Get detailed info about a NestJS module: imports, controllers, providers.",
    inputSchema: {
      type: "object" as const,
      properties: { name: { type: "string", description: "Module class name, e.g. CasesModule" } },
      required: ["name"],
    },
  },
  {
    name: "list_routes",
    description:
      "List all HTTP routes across all controllers. Optionally filter by method or path substring.",
    inputSchema: {
      type: "object" as const,
      properties: {
        method: { type: "string", description: "HTTP method filter (GET, POST, …)" },
        path: { type: "string", description: "Path substring filter" },
      },
      required: [] as string[],
    },
  },
  {
    name: "get_route",
    description: "Get details of a specific route by handler name or path pattern.",
    inputSchema: {
      type: "object" as const,
      properties: {
        handler: { type: "string", description: "Handler method name" },
        path: { type: "string", description: "Path pattern to match" },
      },
      required: [] as string[],
    },
  },
  {
    name: "get_schema",
    description: "Get a Mongoose schema (entity) definition with all fields.",
    inputSchema: {
      type: "object" as const,
      properties: { name: { type: "string", description: "Schema class name or collection name" } },
      required: ["name"],
    },
  },
  {
    name: "get_dto",
    description: "Get a shared DTO/type/interface definition.",
    inputSchema: {
      type: "object" as const,
      properties: {
        name: { type: "string", description: "Type/interface/enum name from @planwise/shared" },
      },
      required: ["name"],
    },
  },
  {
    name: "get_provider",
    description: "Get info about a service, port, mapper, or other provider.",
    inputSchema: {
      type: "object" as const,
      properties: { name: { type: "string", description: "Provider class or function name" } },
      required: ["name"],
    },
  },
  {
    name: "build_context_bundle",
    description:
      "Given a task description, return only the minimal files, signatures, and schema info needed. Includes a token estimate.",
    inputSchema: {
      type: "object" as const,
      properties: { task: { type: "string", description: "Natural-language task description" } },
      required: ["task"],
    },
  },
];

function handleListModules(map: ReturnType<typeof loadMap>) {
  return map.modules.map((m: any) => ({
    name: m.name,
    controllers: m.controllers.length,
    providers: m.providers.length,
    imports: m.imports.length,
  }));
}

function handleGetModule(map: ReturnType<typeof loadMap>, args: any) {
  const name = (args.name || "").toLowerCase();
  const mod = map.modules.find(
    (m: any) => m.name.toLowerCase() === name || m.name.toLowerCase() === name + "module",
  );
  if (!mod)
    return { error: `Module "${args.name}" not found. Use list_modules to see available modules.` };
  return mod;
}

function handleListRoutes(map: ReturnType<typeof loadMap>, args: any) {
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

function handleGetRoute(map: ReturnType<typeof loadMap>, args: any) {
  for (const ctrl of map.controllers) {
    for (const r of ctrl.routes) {
      const fullPath = ctrl.basePath + (r.path ? "/" + r.path : "");
      const matchHandler =
        args.handler && r.handler.toLowerCase().includes(args.handler.toLowerCase());
      const matchPath = args.path && fullPath.includes(args.path);
      if (matchHandler || matchPath) {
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
  return { error: "Route not found. Use list_routes to browse." };
}

function handleGetSchema(map: ReturnType<typeof loadMap>, args: any) {
  const name = (args.name || "").toLowerCase();
  const schema = map.schemas.find(
    (s: any) =>
      s.name.toLowerCase() === name ||
      s.collection.toLowerCase() === name ||
      s.name.toLowerCase() === name + "document",
  );
  if (!schema) return { error: `Schema "${args.name}" not found.` };
  return schema;
}

function handleGetDto(map: ReturnType<typeof loadMap>, args: any) {
  const name = (args.name || "").toLowerCase();
  const dt = map.sharedTypes.find((t: any) => t.name.toLowerCase() === name);
  if (!dt) return { error: `Type "${args.name}" not found in shared types.` };

  const snippet = readFileSnippet(dt.file, map.root);
  return { ...dt, snippet };
}

function handleGetProvider(map: ReturnType<typeof loadMap>, args: any) {
  const name = (args.name || "").toLowerCase();
  const prov = map.providers.find((p: any) => p.name.toLowerCase() === name);
  if (!prov) return { error: `Provider "${args.name}" not found.` };
  return prov;
}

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
  for (const kw of keywords) {
    if (lower.includes(kw)) score++;
  }
  return score;
}

function handleBuildContextBundle(map: ReturnType<typeof loadMap>, args: any) {
  const task = (args.task || "").toLowerCase();
  const bundle: {
    files: string[];
    schemas: any[];
    routes: any[];
    providers: any[];
    sharedTypes: any[];
  } = {
    files: [],
    schemas: [],
    routes: [],
    providers: [],
    sharedTypes: [],
  };

  const keywords = extractKeywords(task);
  if (keywords.length === 0) {
    return {
      ...bundle,
      tokenEstimate: 0,
      hint: "No meaningful keywords found in task description.",
    };
  }

  const threshold = Math.max(1, Math.floor(keywords.length * 0.3));
  const fileSet = new Set<string>();

  for (const ctrl of map.controllers) {
    for (const r of ctrl.routes) {
      const text = `${ctrl.name} ${ctrl.basePath} ${r.handler} ${r.path} ${r.permissions.join(" ")}`;
      if (scoreMatch(text, keywords) >= threshold) {
        const fullPath = ctrl.basePath + (r.path ? "/" + r.path : "");
        bundle.routes.push({
          method: r.method,
          path: fullPath,
          handler: `${ctrl.name}.${r.handler}`,
          permissions: r.permissions,
        });
        fileSet.add(ctrl.file);
      }
    }
  }

  for (const schema of map.schemas) {
    const text = `${schema.name} ${schema.collection} ${schema.fields.map((f: any) => f.name).join(" ")}`;
    if (scoreMatch(text, keywords) >= threshold) {
      bundle.schemas.push({
        name: schema.name,
        collection: schema.collection,
        fields: schema.fields,
      });
      fileSet.add(schema.file);
    }
  }

  for (const prov of map.providers) {
    if (scoreMatch(prov.name, keywords) >= threshold) {
      bundle.providers.push(prov);
      fileSet.add(prov.file);
    }
  }

  for (const st of map.sharedTypes) {
    const text = `${st.name} ${st.members.join(" ")}`;
    if (scoreMatch(text, keywords) >= threshold) {
      bundle.sharedTypes.push({ name: st.name, kind: st.kind, file: st.file });
      fileSet.add(st.file);
    }
  }

  bundle.files = Array.from(fileSet).sort();

  const bundleJson = JSON.stringify(bundle, null, 2);
  const tokenEstimate = estimateTokens(bundleJson);

  return { ...bundle, tokenEstimate, matchedKeywords: keywords, threshold };
}

function dispatch(map: ReturnType<typeof loadMap>, tool: string, args: any): any {
  switch (tool) {
    case "list_modules":
      return handleListModules(map);
    case "get_module":
      return handleGetModule(map, args);
    case "list_routes":
      return handleListRoutes(map, args);
    case "get_route":
      return handleGetRoute(map, args);
    case "get_schema":
      return handleGetSchema(map, args);
    case "get_dto":
      return handleGetDto(map, args);
    case "get_provider":
      return handleGetProvider(map, args);
    case "build_context_bundle":
      return handleBuildContextBundle(map, args);
    default:
      return { error: `Unknown tool: ${tool}` };
  }
}

function sendJson(obj: any) {
  const line = JSON.stringify(obj);
  process.stdout.write(line + "\n");
}

function handleMessage(map: ReturnType<typeof loadMap>, msg: any) {
  const id = msg.id;
  const method: string = msg.method || "";

  if (method === "initialize") {
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "planwise-context-kit", version: "0.1.0" },
      },
    });
  }

  if (method === "notifications/initialized") {
    return; // no response needed for notifications
  }

  if (method === "tools/list") {
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: { tools: TOOL_DEFS },
    });
  }

  if (method === "tools/call") {
    const toolName = msg.params?.name;
    const args = msg.params?.arguments || {};
    const result = dispatch(map, toolName, args);
    return sendJson({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      },
    });
  }

  sendJson({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

function main() {
  const map = loadMap();

  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on("line", (line: string) => {
    try {
      const msg = JSON.parse(line);
      handleMessage(map, msg);
    } catch {
      sendJson({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
  });
}

main();
