import { createHash, randomUUID } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

// Source-only release helper. It never builds, installs, downloads, seeds, or
// reads the development database/environment. Invoke only after final QA.
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NODE_VERSION = "24.22.3";
const NODE_SHA256 = "e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f";
const NODE_ARCHIVE = `node-v${NODE_VERSION}-win-x64.zip`;
const REQUIRED_CHECKS = ["tests", "typecheck", "lint", "build", "portableRuntime"];
const PLATFORM_DIRECTORIES = ["app", "components", "content", "db", "drizzle", "examples", "hooks", "lib", "public", "scripts", "tests", "types", "vendor", "worker"];
const PLATFORM_FILES = ["package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", "next.config.ts", "next-env.d.ts", "drizzle.config.ts", "eslint.config.mjs", "postcss.config.mjs", "cloudflare-env.d.ts", "components.json", "README.md", ".gitignore", ".npmrc", ".dev.vars.example", ".env.example"];
const OMIT_PARTS = new Set([".git", "node_modules", ".wrangler", ".sites-runtime", ".vinext", ".next", "dist", "out", "outputs", "coverage", "tmp", "temp", "logs", "data", "backups"]);
const NOTICE_NAME = /^(licen[cs]e|copying|notice|copyright|authors)([.-]|$)/i;

function invariant(condition, message) { if (!condition) throw new Error(message); }
function slash(value) { return value.split(path.sep).join("/"); }
function inside(parent, target) { const rel = path.relative(parent, target); return rel === "" || (!rel.startsWith(`..${path.sep}`) && rel !== ".." && !path.isAbsolute(rel)); }
function allowedSource(relative) {
  const parts = slash(relative).split("/");
  if (parts.some(part => OMIT_PARTS.has(part) || part === ".vercel" || part === ".hosted-build")) return false;
  const name = parts.at(-1);
  if (/^(\.env|\.dev\.vars)/i.test(name) && !name.endsWith(".example")) return false;
  return !/\.(?:pem|key|pfx|p12|sqlite|sqlite3|db|log|tsbuildinfo)$/i.test(name) && !/-wal$|-shm$/.test(name);
}
async function exists(file) { try { await stat(file); return true; } catch (error) { if (error.code === "ENOENT") return false; throw error; } }
async function filesUnder(root, filter = () => true) {
  if (!(await exists(root))) return [];
  const output = [];
  async function walk(dir) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, item.name), relative = path.relative(root, full);
      invariant(!item.isSymbolicLink(), `Refusing a symbolic link in release input: ${slash(relative)}`);
      if (!filter(relative, item.isDirectory())) continue;
      if (item.isDirectory()) await walk(full);
      else if (item.isFile()) output.push(full);
    }
  }
  await walk(root);
  return output.sort((a, b) => slash(a).localeCompare(slash(b), "en"));
}
async function copy(file, destination) { invariant(!(await lstat(file)).isSymbolicLink(), "Refusing to copy a symbolic-link release input."); await mkdir(path.dirname(destination), { recursive: true }); await copyFile(file, destination); }
async function canonicalFuture(directory) {
  let current = directory; const missing = [];
  while (!(await exists(current))) { const parent = path.dirname(current); invariant(parent !== current, "Cannot resolve the release output parent."); missing.unshift(path.basename(current)); current = parent; }
  return path.resolve(await realpath(current), ...missing);
}
async function copyTree(source, destination, filter = () => true) {
  for (const file of await filesUnder(source, filter)) await copy(file, path.join(destination, path.relative(source, file)));
}
async function hashFile(file) { const hash = createHash("sha256"); for await (const chunk of createReadStream(file)) hash.update(chunk); return hash.digest("hex"); }
async function hashFiles(base, files) {
  const hash = createHash("sha256");
  for (const file of files) { hash.update(slash(path.relative(base, file))); hash.update("\0"); hash.update(await readFile(file)); hash.update("\0"); }
  return hash.digest("hex");
}
async function sourceFiles(root) {
  const output = [];
  for (const name of ["README.md", ...PLATFORM_FILES.map(name => `platform/${name}`), "platform/.openai/hosting.json"]) {
    const file = path.join(root, name); if (await exists(file)) output.push(file);
  }
  for (const directory of ["docs", "tools", "tests", "hosting", ...PLATFORM_DIRECTORIES.map(name => `platform/${name}`)]) {
    output.push(...await filesUnder(path.join(root, directory), relative => allowedSource(relative)));
  }
  return [...new Set(output)].sort((a, b) => slash(a).localeCompare(slash(b), "en"));
}
export async function fingerprints(root = DEFAULT_ROOT) {
  const source = path.resolve(root), built = path.join(source, "platform", "dist");
  const buildFiles = [...await filesUnder(path.join(built, "server")), ...await filesUnder(path.join(built, "client"))].sort();
  invariant(buildFiles.length && await exists(path.join(built, "server", "wrangler.json")), "Run the final production build before fingerprinting.");
  return { sourceSha256: await hashFiles(source, await sourceFiles(source)), buildSha256: await hashFiles(built, buildFiles) };
}

function packageAt(name, from) {
  const require = createRequire(path.join(from, "__ecocircuit_release_resolver__.cjs"));
  // Native optional packages may expose only subpaths, so resolving their main
  // entry is insufficient. Use Node's own package lookup directories instead.
  for (const directory of require.resolve.paths(name) || []) {
    const manifest = path.join(directory, ...name.split("/"), "package.json");
    if (existsSync(manifest)) return { directory: path.dirname(manifest), manifest };
  }
  throw new Error(`Required installed dependency is missing: ${name}`);
}
function platformAllowed(list, value) { return !list || (!list.includes(`!${value}`) && (!list.some(item => !item.startsWith("!")) || list.includes(value))); }
async function dependencyGraph(names, platformRoot) {
  const packages = new Map(), nodeModules = await realpath(path.join(platformRoot, "node_modules"));
  async function visit(name, from, optional = false) {
    let found;
    try { found = packageAt(name, from); } catch (error) { if (optional) return; throw error; }
    const directory = await realpath(found.directory), manifest = JSON.parse(await readFile(path.join(directory, "package.json"), "utf8"));
    if (!platformAllowed(manifest.os, "win32") || !platformAllowed(manifest.cpu, "x64")) { invariant(optional, `Required dependency targets another platform: ${name}`); return; }
    invariant(inside(nodeModules, directory), `Dependency ${name} resolves outside the selected node_modules. Use a normal local npm installation.`);
    if (packages.has(directory)) return;
    const relative = path.relative(nodeModules, directory);
    invariant(!relative.split(path.sep).includes(".pnpm"), "This release helper expects the project's npm-lockfile installation layout.");
    packages.set(directory, { directory, manifest, relative });
    for (const dependency of Object.keys(manifest.dependencies || {})) await visit(dependency, directory);
    for (const dependency of Object.keys(manifest.optionalDependencies || {})) await visit(dependency, directory, true);
  }
  for (const name of names) await visit(name, platformRoot);
  return packages;
}
function packageFilter(relative) { return !slash(relative).split("/").some(part => part === "node_modules" || part === ".git" || part === ".cache"); }
async function noticeFiles(item) { return (await filesUnder(item.directory, packageFilter)).filter(file => NOTICE_NAME.test(path.basename(file))); }
function fallbackNotice(name, licenseDirectory) {
  if (name === "miniflare") return path.join(licenseDirectory, "miniflare-LICENSE-MIT.txt");
  if (name === "workerd" || name === "@cloudflare/workerd-windows-64") return path.join(licenseDirectory, "workerd-LICENSE.txt");
  return path.join(licenseDirectory, `${name.replace(/^@/, "").replaceAll("/", "__")}-LICENSE.txt`);
}
async function noticesFor(item, licenseDirectory, required) {
  const files = await noticeFiles(item), fallback = fallbackNotice(item.manifest.name, licenseDirectory);
  if (!files.length && await exists(fallback)) files.push(fallback);
  invariant(!required || files.length, `No full license/notice found for copied runtime package ${item.manifest.name}. Cache its official text as ${path.basename(fallback)}.`);
  return files;
}
async function writeNotices(packages, runtimeDirectories, licenseDirectory, vendorDirectory, destination) {
  const inventory = [];
  for (const item of packages.values()) {
    const name = item.manifest.name, version = item.manifest.version;
    const id = `${name.replace(/^@/, "").replaceAll("/", "__")}@${version}`;
    const files = await noticesFor(item, licenseDirectory, runtimeDirectories.has(item.directory)), noticePaths = [];
    if (name === "qrcode-generator" && files.length === 0) {
      const qrNotice = path.join(vendorDirectory, `qrcode-generator-${version}.LICENSE.txt`);
      invariant(await exists(qrNotice), "The bundled QR encoder requires its versioned MIT notice.");
      files.push(qrNotice);
    }
    for (const file of files) {
      const relative = inside(item.directory, file) ? path.relative(item.directory, file) : path.basename(file);
      const target = path.join(destination, id, relative); await copy(file, target); noticePaths.push(slash(path.relative(destination, target)));
    }
    const versionsFile = path.join(item.directory, "versions.json"), readme = path.join(item.directory, "README.md");
    let nativeVersions, sourceUrls;
    if (await exists(versionsFile)) { nativeVersions = JSON.parse(await readFile(versionsFile, "utf8")); await copy(versionsFile, path.join(destination, id, "versions.json")); }
    if (name.startsWith("@img/sharp-") && await exists(readme)) {
      const text = await readFile(readme, "utf8");
      sourceUrls = [...new Set(text.match(/https?:\/\/[^\s<>\])]+/g) || [])];
      await copy(readme, path.join(destination, id, "README.md"));
    }
    inventory.push({ name, version, license: item.manifest.license || "See upstream notices", copiedRuntime: runtimeDirectories.has(item.directory), notices: noticePaths, ...(nativeVersions ? { nativeVersions } : {}), ...(sourceUrls ? { sourceUrls } : {}), ...(noticePaths.length ? {} : { notCopiedAsRuntimePackage: true, noticeStatus: "Metadata for an installed source/build dependency; no standalone package code is copied into the portable runtime." }) });
  }
  await writeFile(path.join(destination, "inventory.json"), `${JSON.stringify(inventory, null, 2)}\n`);
  await writeFile(path.join(destination, "THIRD-PARTY-NOTICES.txt"), ["EcoCircuit dependency notices", "", "Full texts are in the per-package directories; inventory.json records exact versions and native metadata.", "Every copied runtime package has a full notice. Extra installed source/build dependency metadata is conservative; packages marked notCopiedAsRuntimePackage are not distributed as standalone portable runtime modules.", "The runtime includes native code with LGPL terms; this collection is not a claim that every dependency is MIT/Apache only.", "The native/ directory includes GPL/LGPL texts and upstream source/build information. Native DLLs and their notices remain replaceable files, not embedded into Node.exe.", "", ...inventory.map(item => `${item.name}@${item.version} — ${typeof item.license === "string" ? item.license : JSON.stringify(item.license)}${item.notCopiedAsRuntimePackage ? " [METADATA ONLY; NO STANDALONE RUNTIME PACKAGE COPIED]" : ""}`), ""].join("\r\n"));
  return inventory;
}

function powershell(command, environment) {
  const result = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; ${command}`], { env: { ...process.env, ...environment }, encoding: "utf8", windowsHide: true });
  invariant(result.status === 0, `Windows archive operation failed: ${result.error?.message || result.stderr?.trim() || `exit ${result.status}`}`);
}
async function installNode(nodeZip, destination) {
  invariant(await hashFile(nodeZip) === NODE_SHA256, "Official Node ZIP SHA256 mismatch; packaging refused.");
  await mkdir(destination, { recursive: true });
  powershell("$zip=[IO.Compression.ZipFile]::OpenRead($env:ECOCIRCUIT_RELEASE_NODE_ZIP); try { foreach($name in @('node.exe','LICENSE')) { $entry=$zip.GetEntry($env:ECOCIRCUIT_RELEASE_NODE_PREFIX+'/'+$name); if($null -eq $entry){throw ('Missing Node archive entry: '+$name)}; [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,[IO.Path]::Combine($env:ECOCIRCUIT_RELEASE_NODE_DIR,$name),$false) } } finally { $zip.Dispose() }", { ECOCIRCUIT_RELEASE_NODE_ZIP: nodeZip, ECOCIRCUIT_RELEASE_NODE_DIR: destination, ECOCIRCUIT_RELEASE_NODE_PREFIX: `node-v${NODE_VERSION}-win-x64` });
}
async function runtimeLock(graph, platformRoot, runtimeRoot) {
  const original = JSON.parse(await readFile(path.join(platformRoot, "package-lock.json"), "utf8"));
  const project = JSON.parse(await readFile(path.join(platformRoot, "package.json"), "utf8"));
  const miniflare = [...graph.values()].find(item => item.manifest.name === "miniflare");
  const rootPackage = { name: "ecocircuit-portable-runtime", version: "0.1.0", private: true, type: "module", engines: { node: ">=24.0.0" }, dependencies: { miniflare: miniflare.manifest.version }, overrides: project.overrides || {} };
  const packages = { "": { name: rootPackage.name, version: rootPackage.version, dependencies: rootPackage.dependencies, engines: rootPackage.engines } };
  for (const item of graph.values()) {
    const key = `node_modules/${slash(item.relative)}`, record = structuredClone(original.packages?.[key]);
    invariant(record && record.version === item.manifest.version, `Lockfile/installed version mismatch for ${item.manifest.name}.`);
    delete record.dev; delete record.devOptional;
    for (const property of ["dependencies", "optionalDependencies"]) {
      if (!record[property]) continue;
      const filtered = {};
      for (const [name, range] of Object.entries(record[property])) {
        try { const resolved = await realpath(packageAt(name, item.directory).directory); if (graph.has(resolved)) filtered[name] = range; } catch { /* absent/incompatible optional packages are not bundled */ }
      }
      record[property] = filtered;
    }
    if (record.resolved) { const url = new URL(record.resolved); invariant(!url.username && !url.password, "A dependency URL contains embedded credentials; packaging refused."); }
    packages[key] = record;
  }
  await writeFile(path.join(runtimeRoot, "package.json"), `${JSON.stringify(rootPackage, null, 2)}\n`);
  await writeFile(path.join(runtimeRoot, "package-lock.json"), `${JSON.stringify({ name: rootPackage.name, version: rootPackage.version, lockfileVersion: 3, requires: true, packages }, null, 2)}\n`);
}
function batch(command) {
  return ["@echo off", "setlocal", "cd /d \"%~dp0\"", "if not exist \"%~dp0runtime\\node\\node.exe\" (", "  echo Bundled Node runtime is missing. Extract the complete archive before starting.", "  pause", "  exit /b 1", ")", `\"%~dp0runtime\\node\\node.exe\" \"%~dp0runtime\\cli.mjs\" ${command} --root \"%~dp0.\" %*`, "if errorlevel 1 (", "  echo EcoCircuit could not complete this operation. Read the message above.", "  pause", "  exit /b 1", ")", "endlocal", ""].join("\r\n");
}
async function directoryBytes(directory) { let bytes = 0; for (const file of await filesUnder(directory)) bytes += (await stat(file)).size; return bytes; }

export async function packageRelease(options = {}) {
  invariant(process.platform === "win32" && process.arch === "x64", "Build this Windows x64 package on Windows x64 with the selected npm installation.");
  const root = await realpath(path.resolve(options.sourceRoot || DEFAULT_ROOT)), platformRoot = path.join(root, "platform");
  const output = await canonicalFuture(path.resolve(options.outputDir || path.join(root, "release")));
  invariant(!inside(platformRoot, output) && !inside(path.join(root, "docs"), output) && !inside(path.join(root, "tools"), output), "Release outputs must not be placed inside source subdirectories.");
  invariant(options.verification, "Pass --verification with successful final-check evidence; packaging is never an implicit build step.");
  const verified = JSON.parse(await readFile(path.resolve(options.verification), "utf8")), digest = await fingerprints(root);
  invariant(typeof verified.verifiedAt === "string" && !Number.isNaN(Date.parse(verified.verifiedAt)), "Verification evidence needs a valid verifiedAt timestamp.");
  for (const check of REQUIRED_CHECKS) invariant(verified.checks?.[check] === 0, `Final verification has no successful exit-code evidence for ${check}.`);
  invariant(verified.sourceSha256 === digest.sourceSha256 && verified.buildSha256 === digest.buildSha256, "Source/build changed since final verification. Rerun the required gates and record matching fingerprints.");
  const nodeZip = path.resolve(options.nodeZip || path.join(root, "tmp", "release-cache", NODE_ARCHIVE));
  const licenseDirectory = path.resolve(options.licenseDir || path.join(root, "tmp", "release-cache", "licenses"));
  invariant(await exists(nodeZip) && await hashFile(nodeZip) === NODE_SHA256, "A checksum-verified official Node ZIP is required in the selected cache.");
  for (const file of ["native-LGPL-3.0.txt", "native-GPL-3.0.txt"]) invariant(await exists(path.join(licenseDirectory, file)), `Required native license text is missing from the cache: ${file}`);
  const source = await sourceFiles(root), runtimeGraph = await dependencyGraph(["miniflare"], platformRoot);
  for (const required of ["workerd", "@cloudflare/workerd-windows-64", "sharp", "@img/sharp-win32-x64"]) invariant([...runtimeGraph.values()].some(item => item.manifest.name === required), `Runtime closure is missing ${required}.`);
  for (const item of runtimeGraph.values()) await noticesFor(item, licenseDirectory, true);
  const application = JSON.parse(await readFile(path.join(platformRoot, "package.json"), "utf8"));
  const appGraph = await dependencyGraph([...Object.keys(application.dependencies || {}), "vinext", "react-server-dom-webpack", "tailwindcss", "tw-animate-css"], platformRoot);
  const allPackages = new Map([...appGraph, ...runtimeGraph]);
  const names = ["EcoCircuit-Development", "EcoCircuit-Portable", "EcoCircuit-Portable.zip"];
  for (const name of names) invariant(!(await exists(path.join(output, name))), `Existing release target will not be overwritten: ${name}`);
  for (const required of ["tools/portable/server.mjs", "tools/portable/cli.mjs", "docs/README-PORTABLE-DRAFT.txt", "platform/dist/server/wrangler.json"]) invariant(await exists(path.join(root, required)), `Required release input is missing: ${required}`);

  await mkdir(output, { recursive: true });
  const stage = path.join(output, `.ecocircuit-stage-${randomUUID()}`);
  await mkdir(stage);
  try {
    const development = path.join(stage, names[0]), portable = path.join(stage, names[1]), runtime = path.join(portable, "runtime");
    for (const file of source) {
      if (path.basename(file) === ".npmrc") invariant(!/(?:_auth|token|password|username)\s*=/i.test(await readFile(file, "utf8")), "Private npm configuration cannot be distributed.");
      await copy(file, path.join(development, path.relative(root, file)));
    }
    const runtimeBuildFile = relative => !relative.endsWith(".map") && !slash(relative).split("/").includes(".vite");
    await copyTree(path.join(platformRoot, "dist", "server"), path.join(portable, "app", "dist", "server"), runtimeBuildFile);
    await copyTree(path.join(platformRoot, "dist", "client"), path.join(portable, "app", "dist", "client"), runtimeBuildFile);
    await copyTree(path.join(platformRoot, "drizzle"), path.join(portable, "app", "drizzle"), relative => relative.endsWith(".sql"));
    const configPath = path.join(portable, "app", "dist", "server", "wrangler.json"), config = JSON.parse(await readFile(configPath, "utf8"));
    invariant(!Object.keys(config.vars || {}).length, "The compiled config contains runtime variable values. Rebuild without private variables before packaging.");
    invariant(!config.services?.length && !config.secrets_store_secrets?.length, "Portable core cannot depend on hosted service/secret bindings.");
    invariant(!path.isAbsolute(config.main) && !path.isAbsolute(config.assets?.directory || ""), "Compiled configuration contains an absolute runtime path.");
    await copyTree(path.join(root, "tools", "portable"), runtime, relative => !relative.endsWith(".test.mjs") && allowedSource(relative));
    for (const item of runtimeGraph.values()) await copyTree(item.directory, path.join(runtime, "node_modules", item.relative), packageFilter);
    await runtimeLock(runtimeGraph, platformRoot, runtime);
    await installNode(nodeZip, path.join(runtime, "node"));
    const inventory = await writeNotices(allPackages, new Set(runtimeGraph.keys()), licenseDirectory, path.join(platformRoot, "vendor"), path.join(portable, "licenses"));
    await copy(path.join(runtime, "node", "LICENSE"), path.join(portable, "licenses", "Node-LICENSE.txt"));
    for (const file of ["native-LGPL-3.0.txt", "native-GPL-3.0.txt"]) await copy(path.join(licenseDirectory, file), path.join(portable, "licenses", "native", file));
    await writeFile(path.join(portable, "licenses", "native", "SOURCES.txt"), ["Native image library source/build information", "", "The exact installed native library versions are recorded in inventory.json and the @img/sharp-win32-x64 versions.json copied beside its README and LICENSE.", "Upstream Sharp code: https://github.com/lovell/sharp", "Upstream Windows/native dependency build recipes and dependency source references: https://github.com/lovell/sharp-libvips", "Upstream libvips code: https://github.com/libvips/libvips", "The upstream package README records per-library license/source links. Retain those links and full local notices with the DLLs.", "GNU license text sources: https://www.gnu.org/licenses/lgpl-3.0.txt and https://www.gnu.org/licenses/gpl-3.0.txt", "Cached identical texts obtained from the GCC project's source mirror: https://raw.githubusercontent.com/gcc-mirror/gcc/master/COPYING3.LIB and https://raw.githubusercontent.com/gcc-mirror/gcc/master/COPYING3", ""].join("\r\n"));
    for (const [filename, command] of [["Start-EcoCircuit.bat", "start"], ["Stop-EcoCircuit.bat", "stop"], ["Status-EcoCircuit.bat", "status"], ["Initialize-Demo.bat", "init-demo"], ["Use-Demo-Data.bat", "mode demo"], ["Use-Live-Data.bat", "mode live"], ["Backup-EcoCircuit.bat", "backup"]]) await writeFile(path.join(portable, filename), batch(command));
    await copy(path.join(root, "docs", "README-PORTABLE-DRAFT.txt"), path.join(portable, "README-PORTABLE.txt"));
    const metadata = { generatedAt: new Date().toISOString(), verifiedAt: verified.verifiedAt, ...digest, checks: verified.checks, node: { version: NODE_VERSION, architecture: "win-x64", officialZipSha256: NODE_SHA256 }, buildEnvironment: { platform: process.platform, architecture: process.arch, node: process.version, osVersion: os.version(), osRelease: os.release() }, runtimePackages: [...runtimeGraph.values()].map(item => ({ name: item.manifest.name, version: item.manifest.version })), prerequisites: ["Windows x64; upstream workerd support baseline Windows 11", "Microsoft Visual C++ v14 x64 Redistributable", "Modern browser", "Writable extracted folder"], verificationLimits: ["Same-PC relocation does not establish physical second-PC/clean-machine testing.", "Build-machine OS metadata does not certify every Windows edition or a separately tested Windows 11 PC; see the final acceptance report."], additionalBuildDependencyMetadata: inventory.filter(item => item.notCopiedAsRuntimePackage).map(item => `${item.name}@${item.version}`) };
    await writeFile(path.join(portable, "release-manifest.json"), `${JSON.stringify(metadata, null, 2)}\n`);
    await copyTree(path.join(portable, "licenses"), path.join(development, "licenses"));
    // No data or session key is shipped. Runtime initialization owns data/live
    // and data/demo, separately from the development database.
    invariant(!(await exists(path.join(portable, "data"))), "Portable data must not be shipped from a developer session.");
    const portableBytes = await directoryBytes(portable), developmentBytes = await directoryBytes(development), zip = path.join(stage, names[2]);
    powershell("[IO.Compression.ZipFile]::CreateFromDirectory($env:ECOCIRCUIT_RELEASE_PORTABLE_DIR,$env:ECOCIRCUIT_RELEASE_ZIP,[IO.Compression.CompressionLevel]::Optimal,$true)", { ECOCIRCUIT_RELEASE_PORTABLE_DIR: portable, ECOCIRCUIT_RELEASE_ZIP: zip });
    const zipBytes = (await stat(zip)).size, zipSha256 = await hashFile(zip);
    for (const name of names) await rename(path.join(stage, name), path.join(output, name));
    return { development: path.join(output, names[0]), portable: path.join(output, names[1]), zip: path.join(output, names[2]), developmentBytes, portableBytes, zipBytes, zipSha256, ...digest, additionalBuildDependencyMetadata: metadata.additionalBuildDependencyMetadata };
  } finally {
    // Cleanup is restricted to this new, uniquely named generated staging tree.
    invariant(inside(output, stage) && path.basename(stage).startsWith(".ecocircuit-stage-"), "Unsafe staging cleanup target.");
    await rm(stage, { recursive: true, force: true });
  }
}

function parseArguments(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--print-fingerprints") { options.printFingerprints = true; continue; }
    const key = { "--source-root": "sourceRoot", "--output-dir": "outputDir", "--verification": "verification", "--node-zip": "nodeZip", "--license-dir": "licenseDir" }[argument];
    invariant(key && argv[index + 1] && !argv[index + 1].startsWith("--"), `Unknown or incomplete argument: ${argument}`);
    invariant(options[key] === undefined, `Repeated argument: ${argument}`); options[key] = argv[++index];
  }
  return options;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { const options = parseArguments(process.argv.slice(2)); console.log(JSON.stringify(options.printFingerprints ? await fingerprints(options.sourceRoot) : await packageRelease(options), null, 2)); }
  catch (error) { console.error(`Release packaging refused: ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; }
}
