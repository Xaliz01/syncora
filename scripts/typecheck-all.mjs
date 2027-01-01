import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const roots = ["apps", "packages", "tools"];
const workspaces = [];

function addWorkspace(dir) {
  const pkgPath = join(dir, "package.json");
  const tsconfigPath = join(dir, "tsconfig.json");
  if (!existsSync(pkgPath) || !existsSync(tsconfigPath)) return;
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  workspaces.push({ dir, name: pkg.name ?? dir, pkg });
}

if (existsSync("backend")) {
  addWorkspace("backend");
}

for (const root of roots) {
  if (!existsSync(root)) continue;
  for (const name of readdirSync(root, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    addWorkspace(join(root, name.name));
  }
}

workspaces.sort((a, b) => a.name.localeCompare(b.name));

for (const { dir, name, pkg } of workspaces) {
  console.log(`\n>>> Typecheck ${name}`);
  // Next.js : régénère `.next/types` avant tsc (évite TS6053 si le dossier est partiel / en cours de regen).
  if (pkg.dependencies?.next || pkg.devDependencies?.next) {
    execSync("npx next typegen", { cwd: dir, stdio: "inherit" });
  }
  execSync("npx tsc -p tsconfig.json --noEmit", { cwd: dir, stdio: "inherit" });
}

console.log(`\nTypecheck OK (${workspaces.length} workspaces).`);
