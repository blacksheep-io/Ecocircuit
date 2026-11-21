import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {test} from "node:test";
import {SqliteD1} from "./helpers/api-harness.mjs";
import {makeVerifier} from "../lib/hosted-password.ts";
import {authorizeHostedRequest} from "../lib/hosted-auth.ts";
import {handleApi} from "../lib/api.ts";
import {routingConfig} from "../../hosting/vercel/build.mjs";

const publicOrigin = "https://app.test.invalid";
const worker = "https://worker.test.invalid";
const admin = "owner@test.invalid";
const password = randomUUID();
const memberPassword = randomUUID();
const verifier = await makeVerifier(password);

function fixture(t) {
  const db = new SqliteD1();
  t.after(() => db.close());
  const env = {DB:db, ECOCIRCUIT_HOSTED:"true", ECOCIRCUIT_PUBLIC_ORIGIN:publicOrigin,
    ECOCIRCUIT_ADMIN_EMAIL:admin, ECOCIRCUIT_ADMIN_PASSWORD_HASH:verifier};
  const send = (path, options={}) => authorizeHostedRequest(new Request(worker+path,options),env);
  const form = (path, values, cookie="") => send(path,{method:"POST",
    headers:{origin:publicOrigin, "content-type":"application/x-www-form-urlencoded",cookie},body:new URLSearchParams(values)});
  const login = (email, pass, extra={}) => form("/signin-with-chatgpt",{email,password:pass,...extra});
  const cookieOf = response => response.headers.get("set-cookie").split(";")[0];
  const me = async cookie => {
    const request = await send("/api/me",{headers:{cookie}});
    assert.ok(request instanceof Request);
    const userId = request.headers.get("oai-authenticated-user-id");
    const identity = userId ? {userId,email:request.headers.get("oai-authenticated-user-email"),
      displayName:decodeURIComponent(request.headers.get("oai-authenticated-user-full-name"))} : null;
    const response = await handleApi(request,env,identity);
    assert.equal(response.status,200);
    return (await response.json()).data.user;
  };
  return {db,env,send,form,login,cookieOf,me};
}

test("hosted owner sign-in is password-only, revocable, origin-bound and privately cached", async t => {
  const h = fixture(t);
  const page = await h.send("/signin-with-chatgpt?return_to=%2Fadmin");
  assert.equal(page.status,200);
  assert.equal(page.headers.get("cache-control"),"private, no-store");
  assert.equal(page.headers.get("set-cookie"),null);
  assert.match(await page.text(),/Join the network/);
  assert.equal((await h.login(admin,randomUUID())).status,401);
  const success = await h.login(admin.toUpperCase(),password,{return_to:"/admin"});
  assert.equal(success.status,303);
  assert.equal(success.headers.get("location"),"/admin");
  assert.match(success.headers.get("set-cookie"),/Secure; HttpOnly; SameSite=Lax/);
  const cookie = h.cookieOf(success);
  assert.equal((await h.me(cookie)).role,"admin");
  assert.ok(!h.db.sqlite.prepare("SELECT token_hash FROM hosted_sessions").get().token_hash.includes(cookie.split("=")[1]));
  await h.send("/signout-with-chatgpt",{headers:{cookie}});
  assert.equal((await h.me(cookie)).role,"admin");
  const signout = await h.form("/signout-with-chatgpt",{},cookie);
  assert.equal(signout.status,303);
  assert.equal(await h.me(cookie),null);
});

test("native member registration, repeat login and signup contention preserve a distinct non-admin principal", async t => {
  const h = fixture(t);
  const registration = {name:"Synthetic Operator",email:"member@test.invalid",password:memberPassword};
  assert.equal((await h.form("/join-network",{...registration,email:admin.toUpperCase()})).status,409);
  const [a,b] = await Promise.all([h.form("/join-network",registration),h.form("/join-network",registration)]);
  const results = [a,b].sort((x,y)=>x.status-y.status);
  assert.deepEqual(results.map(item=>item.status),[303,409]);
  assert.equal(results[0].headers.get("location"),"/centers");
  assert.equal(results[1].headers.get("set-cookie"),null);
  const cookie = h.cookieOf(results[0]);
  const user = await h.me(cookie);
  assert.equal(user.role,"consumer");
  assert.equal(user.name,registration.name);
  assert.match(user.email,/@members\.ecocircuit\.invalid$/);
  const stored = h.db.sqlite.prepare("SELECT email,password_hash FROM hosted_accounts").get();
  assert.equal(stored.email,registration.email);
  assert.notEqual(stored.password_hash,memberPassword);
  const signed = await h.login(registration.email,memberPassword);
  assert.equal((await h.me(h.cookieOf(signed))).id,user.id);
  h.env.ECOCIRCUIT_ADMIN_EMAIL = registration.email;
  assert.equal((await h.me(cookie)).role,"consumer");
  assert.equal((await h.login(registration.email,memberPassword)).status,401);
});

test("hosted gateway strips client identity, enforces same-origin form writes and expires old sessions", async t => {
  const h = fixture(t);
  const raw = await h.send("/api/me",{headers:{"oai-authenticated-user-id":"fixture","oai-authenticated-user-email":admin,authorization:"fixture","x-ecocircuit-internal":"fixture"}});
  for (const key of ["oai-authenticated-user-id","oai-authenticated-user-email","authorization","x-ecocircuit-internal"]) assert.equal(raw.headers.get(key),null);
  const body = new URLSearchParams({email:admin,password});
  assert.equal((await h.send("/signin-with-chatgpt",{method:"POST",headers:{origin:"https://elsewhere.test.invalid"},body})).status,403);
  assert.equal((await h.send("/api/submissions",{method:"POST",body:"{}"})).status,403);
  const write = await h.send("/api/submissions",{method:"POST",headers:{origin:publicOrigin},body:"{}"});
  assert.equal(write.headers.get("origin"),worker);
  const login = await h.login(admin,password,{return_to:"//elsewhere.test.invalid"});
  assert.equal(login.headers.get("location"),"/dashboard");
  const cookie = h.cookieOf(login);
  h.env.ECOCIRCUIT_ADMIN_PASSWORD_HASH = await makeVerifier(randomUUID());
  assert.equal(await h.me(cookie),null);
  h.env.ECOCIRCUIT_ADMIN_PASSWORD_HASH = verifier;
  h.db.sqlite.exec("UPDATE hosted_sessions SET expires_at=0");
  assert.equal(await h.me(cookie),null);
  delete h.env.ECOCIRCUIT_ADMIN_PASSWORD_HASH;
  assert.equal((await h.send("/")).status,503);
});

test("persistent login limits are enforced before password verification", async t => {
  const h = fixture(t);
  // Seed a completed attempt window to exercise the next request without doing repeated KDF work.
  const {createHash} = await import("node:crypto");
  const key = "hostauth:email:"+createHash("sha256").update(admin).digest("hex");
  h.db.sqlite.prepare("INSERT INTO rate_limits(key,window,count) VALUES (?,?,10)").run(key,Math.floor(Date.now()/900000));
  const response = await h.login(admin,password);
  assert.equal(response.status,429);
  assert.equal(response.headers.get("set-cookie"),null);
});

test("Vercel produces only an external Worker route and requires an assigned Worker origin", () => {
  for (const invalid of [undefined,"http://fixture.account.workers.dev","https://example.org","https://fixture.account.workers.dev/extra"]) {
    assert.throws(()=>routingConfig(invalid));
  }
  assert.deepEqual(routingConfig("https://fixture.account.workers.dev"),{
    version:3,routes:[{src:"^/(.*)$",dest:"https://fixture.account.workers.dev/$1"}],
  });
});
