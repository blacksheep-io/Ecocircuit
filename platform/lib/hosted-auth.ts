import {createHash, randomBytes, randomUUID} from "node:crypto";
import type {Database, Identity} from "./api.ts";
import {ApiError} from "./api-errors.ts";
import {boundedBody} from "./request-body.ts";
import {authPage, JOIN, SIGN_IN, SIGN_OUT, type AuthPath} from "./hosted-auth-page.ts";
import {makeVerifier, validVerifier, verifyPassword} from "./hosted-password.ts";

export type HostedAuthEnv = {
  DB?: Database;
  ECOCIRCUIT_HOSTED?: string;
  ECOCIRCUIT_PUBLIC_ORIGIN?: string;
  ECOCIRCUIT_ADMIN_EMAIL?: string;
  ECOCIRCUIT_ADMIN_PASSWORD_HASH?: string;
};

type Config = {db: Database; origin: string; ownerEmail: string; verifier: string};
type Account = {id: string; name: string; password_hash: string};
const MEMBER_DOMAIN = "members.ecocircuit.invalid";
const COOKIE = "__Host-ecocircuit_session";
const COOKIE_FLAGS = "; Path=/; Secure; HttpOnly; SameSite=Lax";
const SESSION_SECONDS = 8 * 60 * 60;
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const normalizeEmail = (value: string) => value.trim().toLowerCase();
const validEmail = (value: string) => value.length <= 254 && /^[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(value);

function config(env: HostedAuthEnv): Config | null {
  const ownerEmail = normalizeEmail(env.ECOCIRCUIT_ADMIN_EMAIL ?? "");
  if (env.ECOCIRCUIT_HOSTED !== "true" || !env.DB || !validEmail(ownerEmail) ||
      ownerEmail.endsWith("@"+MEMBER_DOMAIN) || !validVerifier(env.ECOCIRCUIT_ADMIN_PASSWORD_HASH)) return null;
  const url = new URL(env.ECOCIRCUIT_PUBLIC_ORIGIN ?? "");
  if (url.protocol !== "https:" || url.origin !== env.ECOCIRCUIT_PUBLIC_ORIGIN) return null;
  return {db: env.DB, origin: url.origin, ownerEmail, verifier: env.ECOCIRCUIT_ADMIN_PASSWORD_HASH};
}

function refusal(message: string, status: number) {
  return new Response(message, {status, headers: {
    "Content-Type":"text/plain; charset=utf-8", "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
  }});
}

function returnPath(value: string | null, origin: string, fallback: string) {
  if (!value?.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  const url = new URL(value, origin);
  if (url.origin !== origin || [SIGN_IN,SIGN_OUT,JOIN,"/callback"].includes(url.pathname)) return fallback;
  // A relative Location beginning // is an authority on the redirected request.
  if (url.pathname.startsWith("//")) return fallback;
  return url.pathname + url.search + url.hash;
}

function ownerMarker(cfg: Config) { return sha256(cfg.ownerEmail + "\0" + cfg.verifier); }
function cookieToken(request: Request) {
  const match = request.headers.get("cookie")?.match(/(?:^|;\s*)__Host-ecocircuit_session=([0-9a-f]{64})(?=;|$)/);
  return match?.[1];
}

async function sessionIdentity(request: Request, cfg: Config): Promise<Identity | null> {
  const token = cookieToken(request);
  if (!token) return null;
  const row = await cfg.db.prepare(
    "SELECT s.owner_marker, a.id, a.name FROM hosted_sessions s LEFT JOIN hosted_accounts a ON a.id=s.member_id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(sha256(token), Date.now()).first<{owner_marker:string|null; id:string|null; name:string|null}>();
  if (!row) return null;
  if (row.owner_marker === ownerMarker(cfg)) {
    return {userId:"host-owner-"+sha256(cfg.ownerEmail), email:cfg.ownerEmail, displayName:"Administrator"};
  }
  if (!row.id || !row.name) return null;
  return {userId:"host-member-"+row.id, email:row.id+"@"+MEMBER_DOMAIN, displayName:row.name};
}

function redirected(path: string, token: string | null) {
  return new Response(null, {status:303, headers:{
    Location:path, "Cache-Control":"private, no-store",
    "Set-Cookie":COOKIE+"="+(token ?? "")+"; Max-Age="+(token ? SESSION_SECONDS : 0)+COOKIE_FLAGS,
  }});
}

async function consumeAttempt(db: Database, key: string, maximum: number) {
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const result = await db.prepare(
    "INSERT INTO rate_limits(key,window,count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count"
  ).bind("hostauth:"+key, window).first<{count:number}>();
  return result !== null && result.count <= maximum;
}

async function processForm(request: Request, cfg: Config, path: AuthPath, form: URLSearchParams) {
  const back = returnPath(form.get("return_to"), cfg.origin, path === JOIN ? "/centers" : path === SIGN_OUT ? "/" : "/dashboard");
  const prior = cookieToken(request);
  if (path === SIGN_OUT) {
    if (prior) await cfg.db.prepare("DELETE FROM hosted_sessions WHERE token_hash=?").bind(sha256(prior)).run();
    return redirected(back, null);
  }
  const email = normalizeEmail(form.get("email") ?? "");
  const password = form.get("password") ?? "";
  const joining = path === JOIN;
  const name = form.get("name")?.trim() ?? "";
  if (!validEmail(email) || password.length < 1 || password.length > 256 ||
      (joining && (name.length < 1 || name.length > 100 || password.length < 12))) {
    return authPage(path, back, 400, joining ? "Enter a name, a valid email and a password of 12 to 256 characters." : "Enter a valid email and password.");
  }
  // Cloudflare sets this transport header. Vercel edges may share an upstream IP.
  const peer = request.headers.get("cf-connecting-ip") || "unknown";
  if (!await consumeAttempt(cfg.db, "peer:"+sha256(peer), 100) ||
      !await consumeAttempt(cfg.db, "email:"+sha256(email), 10)) {
    return authPage(path, back, 429, "Too many attempts. Please try again after 15 minutes.");
  }
  const isOwner = email === cfg.ownerEmail;
  const memberOnly = joining && (isOwner || email.endsWith("@"+MEMBER_DOMAIN));
  if (memberOnly) return authPage(path, back, 409, "This email is unavailable for a new membership.");
  const token = randomBytes(32).toString("hex");
  const expires = Date.now() + SESSION_SECONDS * 1000;
  const statements = [];
  if (joining) {
    const id = randomUUID();
    const passwordHash = await makeVerifier(password);
    statements.push(
      cfg.db.prepare("INSERT INTO hosted_accounts(id,email,name,password_hash,created_at) VALUES (?,?,?,?,?) ON CONFLICT(email) DO NOTHING")
        .bind(id, email, name, passwordHash, Date.now()),
      cfg.db.prepare("INSERT INTO hosted_sessions(token_hash,member_id,expires_at) SELECT ?,id,? FROM hosted_accounts WHERE id=?")
        .bind(sha256(token), expires, id),
    );
  } else {
    const account = isOwner ? null : await cfg.db.prepare("SELECT id,name,password_hash FROM hosted_accounts WHERE email=?").bind(email).first<Account>();
    // Unknown accounts undergo the same KDF as a real account.
    const valid = await verifyPassword(password, account?.password_hash ?? cfg.verifier);
    if (!valid || (!isOwner && !account)) return authPage(path, back, 401, "The email or password is incorrect.");
    statements.push(cfg.db.prepare("INSERT INTO hosted_sessions(token_hash,member_id,owner_marker,expires_at) VALUES (?,?,?,?)")
      .bind(sha256(token), account?.id ?? null, isOwner ? ownerMarker(cfg) : null, expires));
  }
  // Revoke this browser's old session only if a replacement was actually issued.
  if (prior) statements.push(cfg.db.prepare("DELETE FROM hosted_sessions WHERE token_hash=? AND EXISTS(SELECT 1 FROM hosted_sessions WHERE token_hash=?)")
    .bind(sha256(prior),sha256(token)));
  statements.push(
    cfg.db.prepare("DELETE FROM hosted_sessions WHERE expires_at <= ?").bind(Date.now()),
    cfg.db.prepare("DELETE FROM rate_limits WHERE key GLOB 'hostauth:*' AND window < ?").bind(Math.floor(Date.now() / 900000) - 1),
  );
  const results = await cfg.db.batch(statements);
  if (joining && !results[0].meta?.changes) return authPage(path, back, 409, "This email is unavailable for a new membership.");
  return redirected(back,token);
}

export async function authorizeHostedRequest(request: Request, env: HostedAuthEnv): Promise<Request | Response> {
  try {
    const cfg = config(env);
    if (!cfg) return refusal("EcoCircuit hosted authentication is not configured.",503);
    const url = new URL(request.url);
    const path = url.pathname;
    const mutable = !["GET","HEAD","OPTIONS"].includes(request.method);
    if (mutable && (request.headers.get("origin") !== cfg.origin || request.headers.get("sec-fetch-site") === "cross-site")) {
      return refusal("Use the EcoCircuit website to submit this request.",403);
    }
    if (path === SIGN_IN || path === SIGN_OUT || path === JOIN) {
      const back = returnPath(url.searchParams.get("return_to"), cfg.origin, path === JOIN ? "/centers" : path === SIGN_OUT ? "/" : "/dashboard");
      if (request.method === "GET") return authPage(path,back);
      if (request.method !== "POST") return refusal("Method not allowed.",405);
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") {
        return refusal("Use the account form to submit this request.",415);
      }
      const bytes = await boundedBody(request, 4096);
      return await processForm(request,cfg,path,new URLSearchParams(new TextDecoder().decode(bytes)));
    }
    if (path === "/callback" || path.startsWith("/__ecocircuit/")) return refusal("Not found.",404);
    const headers = new Headers(request.headers);
    for (const key of [...headers.keys()]) {
      if (/^(?:oai-|x-ecocircuit-|cf-access-|x-forwarded-|x-middleware-|x-invoke-|x-mf-|mf-)/i.test(key) ||
          ["authorization","cookie","forwarded","host","proxy-authorization"].includes(key)) headers.delete(key);
    }
    // The original browser Origin was verified before translating to the private Worker's URL.
    if (mutable) headers.set("origin",url.origin);
    const identity = await sessionIdentity(request,cfg);
    if (identity) {
      headers.set("oai-authenticated-user-id",identity.userId);
      headers.set("oai-authenticated-user-email",identity.email);
      headers.set("oai-authenticated-user-full-name",encodeURIComponent(identity.displayName));
      headers.set("oai-authenticated-user-full-name-encoding","percent-encoded-utf-8");
    }
    return new Request(request,{headers});
  } catch (error) {
    if (error instanceof ApiError) return refusal(error.message,error.status);
    return refusal("The EcoCircuit account service is unavailable.",503);
  }
}
