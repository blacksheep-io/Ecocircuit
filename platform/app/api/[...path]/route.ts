import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { handleApi } from "../../../lib/api";
import type { ApiEnv } from "../../../lib/api";

export const dynamic = "force-dynamic";
async function route(request:Request){return handleApi(request,env as unknown as ApiEnv,await getChatGPTUser());}
export const GET=route;
export const POST=route;
export const PATCH=route;
export const PUT=route;
export const DELETE=route;
