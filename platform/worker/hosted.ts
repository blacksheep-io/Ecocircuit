import application from "./index.js";
import {authorizeHostedRequest, type HostedAuthEnv} from "../lib/hosted-auth";
import type {ConnectorBinding} from "../lib/connector-contract.mjs";

// This is the public Workers entry point. Its sibling index.js is the compiled
// EcoCircuit app and is reached only after authentication normalizes the request.
const hostedWorker = {
  async fetch(request: Request, env: Cloudflare.Env & HostedAuthEnv, ctx: ExecutionContext<{CONNECTORS?: ConnectorBinding}>) {
    if (env.ECOCIRCUIT_HOSTED !== "true") {
      return new Response("Hosted configuration is incomplete.", {status:503,headers:{"Cache-Control":"no-store"}});
    }
    const authorized = await authorizeHostedRequest(request, env);
    if (authorized instanceof Response) return authorized;
    const response = await application.fetch(authorized, env, ctx);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
  },
};

export default hostedWorker;
