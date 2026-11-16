import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { configureToolEnvironment } from "./tool-environment.mjs";

// Use Wrangler's migration ledger; never replay applied files or use --remote.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
configureToolEnvironment(root);
const builtPath = join(root, "dist", "server", "wrangler.json");

try {
  const manifest = JSON.parse(await readFile(join(root, ".openai", "hosting.json"), "utf8"));
  if (typeof manifest.d1 !== "string" || !manifest.d1) throw new Error("No D1 binding is declared in .openai/hosting.json.");
  let built;
  try { built = JSON.parse(await readFile(builtPath, "utf8")); }
  catch (error) {
    if (error.code === "ENOENT") throw new Error("Build first with npm run build; dist/server/wrangler.json is required.");
    throw error;
  }
  const database = built.d1_databases?.find((entry) => entry.binding === manifest.d1);
  if (!database) throw new Error("The build is missing the declared D1 binding. Rebuild after changing the hosting manifest.");
  const migrationDir = join(root, "drizzle");
  const names = (await readdir(migrationDir)).filter((name) => name.endsWith(".sql"));
  if (!names.length) throw new Error("No generated SQL migrations exist. Run npm run db:generate first.");
  if (names.some((name) => !/^\d+_[a-z0-9_-]+\.sql$/i.test(name))) throw new Error("Migration filenames must use a numeric prefix and only letters, digits, underscores, and hyphens.");

  // The generated binding identity plus the shared state path selects the same
  // local D1 database as npm run dev and npm start. Keep this config untracked.
  const runtimeDir = join(root, ".sites-runtime");
  await mkdir(runtimeDir, { recursive: true });
  const configPath = join(runtimeDir, "wrangler-migrations.json");
  await writeFile(configPath, `${JSON.stringify({
    name: "ecocircuit-local-migrations",
    compatibility_date: built.compatibility_date ?? "2026-05-15",
    d1_databases: [{
      binding: database.binding,
      database_name: database.database_name,
      database_id: database.database_id,
      ...(database.preview_database_id ? { preview_database_id: database.preview_database_id } : {}),
      migrations_dir: migrationDir,
      migrations_table: "d1_migrations",
    }],
  }, null, 2)}\n`, "utf8");
  const child = spawn(process.execPath, [
    "--import", pathToFileURL(join(root, "scripts", "sites-env.mjs")).href,
    join(root, "node_modules", "wrangler", "bin", "wrangler.js"),
    "d1", "migrations", "apply", database.binding,
    "--local", "--config", configPath,
    "--persist-to", join(root, ".wrangler", "state"),
  ], { cwd: root, env: process.env, stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
  process.exitCode = await new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => signal ? reject(new Error(`Local migration stopped by ${signal}.`)) : resolveExit(code ?? 1));
  });
} catch (error) {
  console.error(`Local migration failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
