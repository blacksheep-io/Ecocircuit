import {mkdir, writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

export function routingConfig(origin) {
  let url;
  try { url = new URL(origin); } catch { throw new Error("Set ECOCIRCUIT_WORKER_ORIGIN to the deployed HTTPS Worker origin."); }
  // This deployment uses the workers.dev origin assigned to the project.
  if (url.protocol !== "https:" || url.origin !== origin || !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/i.test(url.hostname) || url.port) {
    throw new Error("Use the exact https://<worker>.<account>.workers.dev origin without credentials, path, query or trailing slash.");
  }
  return {version:3, routes:[{src:"^/(.*)$",dest:url.origin+"/$1"}]};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = routingConfig(process.env.ECOCIRCUIT_WORKER_ORIGIN);
  const output = new URL("./.vercel/output/", import.meta.url);
  await mkdir(new URL("static/", output), {recursive:true});
  await writeFile(new URL("config.json", output), JSON.stringify(config,null,2)+"\n");
  console.log("EcoCircuit external routing is ready.");
}
