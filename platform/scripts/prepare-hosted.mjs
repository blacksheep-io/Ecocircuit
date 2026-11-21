import {cp, mkdir, mkdtemp, readFile, writeFile} from "node:fs/promises";
import {dirname, join, relative, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {isIP} from "node:net";
import {build} from "esbuild";

const platform = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
if (args.some(arg => arg !== "--local")) throw new Error("The only optional flag is --local.");
const local = args.includes("--local");
const databaseId = local ? "00000000-0000-4000-8000-000000000000" : process.env.ECOCIRCUIT_D1_ID;
const bucket = local ? "ecocircuit-local-images" : process.env.ECOCIRCUIT_R2_BUCKET;
const d1Files = process.env.ECOCIRCUIT_FILE_STORE === "d1";
const canonical = new URL(local ? "https://ecocircuit.test" : (process.env.ECOCIRCUIT_PUBLIC_ORIGIN || "https://ecocircuit-amber.vercel.app"));
if (!local && (canonical.protocol !== "https:" || canonical.username || canonical.password || isIP(canonical.hostname) || canonical.hostname === "localhost" || canonical.pathname !== "/" || canonical.search || canonical.hash)) {
  throw new Error("ECOCIRCUIT_PUBLIC_ORIGIN must be a public HTTPS origin without a path.");
}
if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(databaseId || "") || (!local && databaseId.startsWith("00000000-0000-"))) {
  throw new Error("Set ECOCIRCUIT_D1_ID to the ID of the hosted D1 database.");
}
if (!d1Files && !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket || "")) throw new Error("Set ECOCIRCUIT_R2_BUCKET or select ECOCIRCUIT_FILE_STORE=d1.");
const built = join(platform, "dist");
const compiled = JSON.parse(await readFile(join(built, "server", "wrangler.json"), "utf8"));
if (compiled.main !== "index.js" || !compiled.no_bundle || compiled.assets?.directory !== "../client") {
  throw new Error("Unexpected application build layout. Run npm run build before preparing the origin.");
}
const workspace = join(platform, ".hosted-build");
await mkdir(workspace, {recursive:true});
const stage = await mkdtemp(join(workspace, local ? "local-" : "origin-"));
await cp(built, stage, {recursive:true,filter:file=>!file.endsWith(".map")});
const configFile = join(stage, "server", "wrangler.json");
await build({
  entryPoints:[join(platform, "worker", "hosted.ts")],
  outfile:join(dirname(configFile), "hosted.js"),
  bundle:true, format:"esm", platform:"neutral", target:"es2022",
  external:["./index.js","node:*"],
});
const config = {
  name: local ? "ecocircuit-local-auth-test" : "ecocircuit-amber-origin",
  main:"hosted.js", no_bundle:true, find_additional_modules:true,
  compatibility_date:compiled.compatibility_date, compatibility_flags:compiled.compatibility_flags,
  rules:compiled.rules,
  assets:{directory:"../client"},
  vars:{ECOCIRCUIT_HOSTED:"true",ECOCIRCUIT_PUBLIC_ORIGIN:canonical.origin,...(d1Files ? {ECOCIRCUIT_FILE_STORE:"d1"} : {})},
  d1_databases:[{binding:"DB", database_name:local ? "ecocircuit-local" : "ecocircuit-amber", database_id:databaseId,
    migrations_dir:relative(dirname(configFile), resolve(platform,"drizzle")).replaceAll("\\","/")}],
  r2_buckets: d1Files ? [] : [{binding:"BUCKET",bucket_name:bucket}],
};
await writeFile(configFile, JSON.stringify(config,null,2)+"\n");
console.log(configFile);
