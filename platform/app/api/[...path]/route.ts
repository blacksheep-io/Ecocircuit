import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { handleApi } from "../../../lib/api";
import type { ApiEnv } from "../../../lib/api";
import {hostedFileStore} from "../../../lib/hosted-file-store";

export const dynamic = "force-dynamic";
async function route(request:Request) {
  const bindings = env as unknown as ApiEnv & {ECOCIRCUIT_HOSTED?:string; ECOCIRCUIT_FILE_STORE?:string};
  let runtime: ApiEnv = bindings;
  if (!bindings.BUCKET && bindings.DB && bindings.ECOCIRCUIT_HOSTED === "true" && bindings.ECOCIRCUIT_FILE_STORE === "d1") {
    runtime = {DB:bindings.DB, ECOCIRCUIT_ADMIN_EMAIL:bindings.ECOCIRCUIT_ADMIN_EMAIL, BUCKET:hostedFileStore(bindings.DB)};
  }
  return handleApi(request, runtime, await getChatGPTUser());
}
export const GET=route;
export const POST=route;
export const PATCH=route;
export const PUT=route;
export const DELETE=route;
