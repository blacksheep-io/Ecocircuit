import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Exercise the actual application core using Node's built-in type stripping.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = resolve(project, specifier.slice(2));
      for (const candidate of [target, `${target}.ts`, `${target}.mts`]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    if (specifier.startsWith(".") && !extname(specifier) && context.parentURL) {
      const target = fileURLToPath(new URL(specifier, context.parentURL));
      for (const suffix of [".ts", ".mts", "/index.ts"]) {
        if (existsSync(`${target}${suffix}`)) return nextResolve(pathToFileURL(`${target}${suffix}`).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { handleApi } = await import("../lib/api.ts");

class SqliteD1 {
  constructor() {
    this.sqlite = new DatabaseSync(":memory:");
    this.sqlite.exec("PRAGMA foreign_keys = ON");
    const migrationDir = resolve(project, "drizzle");
    const migrations = readdirSync(migrationDir).filter((name) => name.endsWith(".sql")).sort();
    assert.ok(migrations.length, "Run npm run db:generate before API/database tests");
    for (const name of migrations) this.sqlite.exec(readFileSync(resolve(migrationDir, name), "utf8"));
  }
  prepare(sql) {
    const db = this.sqlite;
    let values = [];
    const query = {
      bind(...parameters) { values = parameters; return query; },
      first: async (column) => {
        const row = db.prepare(sql).get(...values) ?? null;
        if (this.afterRead) await this.afterRead(sql, values, row);
        return column && row ? row[column] : row;
      },
      all: async () => {
        const results=db.prepare(sql).all(...values);
        if(this.afterRead)await this.afterRead(sql,values,results);
        return {success:true,results,meta:{}};
      },
      execute() {
        const prepared = db.prepare(sql);
        if (prepared.columns().length) {
          const results = prepared.all(...values);
          const changed = db.prepare("SELECT changes() AS n").get();
          return { success: true, results, meta: { changes: /^\s*SELECT\b/i.test(sql) ? 0 : Number(changed.n) } };
        }
        const result = prepared.run(...values);
        return { success: true, results: [], meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } };
      },
      async run() { return query.execute(); },
      async raw() { return db.prepare(sql).all(...values).map((row) => Object.values(row)); },
    };
    return query;
  }
  async batch(statements) {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try {
      const output = [];
      for (const statement of statements) output.push(statement.execute());
      this.sqlite.exec("COMMIT");
      return output;
    } catch (error) {
      this.sqlite.exec("ROLLBACK");
      throw error;
    }
  }
  close() { this.sqlite.close(); }
}

class MemoryBucket {
  objects = new Map();
  async put(key, value, options = {}) {
    const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(await new Response(value).arrayBuffer());
    this.objects.set(key, { bytes, options });
    return { key, size: bytes.length, etag: "test-etag" };
  }
  async get(key) {
    const item = this.objects.get(key);
    if (!item) return null;
    return {
      body: new Blob([item.bytes]).stream(),
      arrayBuffer: async () => item.bytes.slice().buffer,
      size: item.bytes.length,
      httpEtag: '"test-etag"',
      etag: "test-etag",
      httpMetadata: item.options.httpMetadata ?? {},
      writeHttpMetadata(headers) {
        if (item.options.httpMetadata?.contentType) headers.set("content-type", item.options.httpMetadata.contentType);
      },
    };
  }
  async head(key) { return this.get(key); }
  async delete(key) { this.objects.delete(key); }
}

function actor(label) {
  return { userId: `${label}-${crypto.randomUUID()}`, email: `${label}@test.invalid`, displayName: label, fullName: label };
}

function harness(t) {
  const DB = new SqliteD1();
  const BUCKET = new MemoryBucket();
  const admin = actor("admin");
  const alice = actor("alice");
  const bob = actor("bob");
  const env = { DB, BUCKET, ECOCIRCUIT_ADMIN_EMAIL: admin.email };
  t.after(() => DB.close());
  return { DB, BUCKET, admin, alice, bob, env };
}

async function api(h, identity, path, options = {}) {
  const headers = new Headers(options.headers);
  const method = options.method ?? "GET";
  if (method !== "GET" && !headers.has("origin")) headers.set("origin", "https://ecocircuit.test");
  let body = options.body;
  if (body !== undefined && !(body instanceof FormData) && !(body instanceof ArrayBuffer) && !ArrayBuffer.isView(body) && typeof body !== "string") {
    headers.set("content-type", "application/json");
    body = JSON.stringify(body);
  }
  const response = await handleApi(new Request(`https://ecocircuit.test${path}`, { ...options, method, headers, body }), h.env, identity);
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: response.status, headers: response.headers, json, text };
}

const submission = (changes = {}) => ({
  title: "Retired home laptop", category: "computers", condition: "repairable", quantity: 1,
  estimatedWeightKg: 2.4, description: "Battery removed; device ready for assessment.",
  method: "pickup", district: "Dhaka", address: "Private pickup address, Dhaka", ...changes,
});

async function createSubmission(h, identity, changes) {
  const result = await api(h, identity, "/api/submissions", { method: "POST", body: submission(changes) });
  assert.equal(result.status, 201, result.text);
  return result.json.data;
}

test("anonymous and forged-header requests cannot submit or access an account", async (t) => {
  const h = harness(t);
  const me = await api(h, null, "/api/me");
  assert.equal(me.status, 200, me.text);
  assert.equal(me.json.data.user, null);
  const forged = await api(h, null, "/api/submissions", {
    method: "POST", body: submission(),
    headers: { "oai-authenticated-user-id": h.admin.userId, "oai-authenticated-user-email": h.admin.email },
  });
  assert.equal(forged.status, 401, forged.text);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM submissions").get().n, 0);
});

test("new identity receives consumer role and cannot read administration", async (t) => {
  const h = harness(t);
  const me = await api(h, h.alice, "/api/me");
  assert.equal(me.status, 200, me.text);
  assert.equal(me.json.data.user.role, "consumer");
  const forbidden = await api(h, h.alice, "/api/admin");
  assert.equal(forbidden.status, 403, forbidden.text);
  assert.ok(forbidden.json.error?.code);
});

test("cross-origin browser writes fail before creating a submission", async (t) => {
  const h = harness(t);
  const result = await api(h, h.alice, "/api/submissions", {
    method: "POST", body: submission(), headers: { origin: "https://attacker.invalid", "sec-fetch-site": "cross-site" },
  });
  assert.equal(result.status, 403, result.text);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM submissions").get().n, 0);
});

test("submission privacy survives direct ID access and filtered listing", async (t) => {
  const h = harness(t);
  const created = await createSubmission(h, h.alice);
  const owner = await api(h, h.alice, `/api/submissions/${created.id}`);
  assert.equal(owner.status, 200, owner.text);
  assert.equal(owner.json.data.submission.address, submission().address);
  const foreign = await api(h, h.bob, `/api/submissions/${created.id}`);
  assert.ok([403, 404].includes(foreign.status), foreign.text);
  assert.ok(!foreign.text.includes(submission().address));
  const list = await api(h, h.bob, "/api/submissions?search=Retired&page=1&limit=20");
  assert.equal(list.status, 200, list.text);
  assert.equal(list.json.data.total, 0);
  assert.deepEqual(list.json.data.items, []);
});

test("invalid values produce validation errors without persisted operational data", async (t) => {
  const h = harness(t);
  for (const changes of [
    { quantity: -1 }, { quantity: 1.5 }, { estimatedWeightKg: -1 },
    { category: "unrecognized-category" }, { method: "courier" }, { title: "" },
  ]) {
    const result = await api(h, h.alice, "/api/submissions", { method: "POST", body: submission(changes) });
    assert.ok([400, 422].includes(result.status), result.text);
    assert.ok(result.json.error?.message);
    assert.ok(!/SQLITE_|constraint failed|stack trace/i.test(result.text));
  }
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM submissions").get().n, 0);
});

test("SQL-like search is treated as data and pagination is bounded", async (t) => {
  const h = harness(t);
  await createSubmission(h, h.alice);
  const result = await api(h, h.alice, `/api/submissions?search=${encodeURIComponent("' OR 1=1; --")}&page=1&limit=20`);
  assert.equal(result.status, 200, result.text);
  assert.equal(result.json.data.total, 0);
  const hugePage = await api(h, h.alice, "/api/submissions?limit=1000000&page=-1");
  assert.ok([200, 400, 422].includes(hugePage.status), hugePage.text);
  if (hugePage.status === 200) {
    assert.ok(hugePage.json.data.limit <= 100);
    assert.ok(hugePage.json.data.page >= 1);
  }
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM submissions").get().n, 1);
});

test("dashboard starts at zero and counts only the current consumer's records", async (t) => {
  const h = harness(t);
  let result = await api(h, h.alice, "/api/dashboard");
  assert.equal(result.status, 200, result.text);
  assert.equal(result.json.data.metrics.submitted, 0);
  assert.equal(result.json.data.metrics.processedKg, 0);
  await createSubmission(h, h.alice);
  await createSubmission(h, h.bob, { title: "Other person's phone", category: "phones" });
  result = await api(h, h.alice, "/api/dashboard");
  assert.equal(result.status, 200, result.text);
  assert.equal(result.json.data.metrics.submitted, 1);
  assert.equal(result.json.data.metrics.active, 1);
  assert.equal(result.json.data.metrics.processedKg, 0);
  assert.ok(!result.text.includes("Other person's phone"));
});

test("malformed JSON is a consistent bounded client error", async (t) => {
  const h = harness(t);
  const result = await api(h, h.alice, "/api/submissions", { method: "POST", body: "{bad", headers: { "content-type": "application/json" } });
  assert.ok([400, 422].includes(result.status), result.text);
  assert.ok(result.json.error?.code);
  assert.ok(!/SyntaxError|SQLITE_| at .*\(/.test(result.text));
});

async function approvedCenter(h, owner, kind = "collection") {
  const created = await api(h, owner, "/api/centers", {
    method: "POST", body: {
      name: `Test ${kind} facility`, kind, district: "Dhaka", address: "Test facility address, Dhaka",
      phone: "+8801700000000", email: owner.email, hours: "Sunday–Thursday, 09:00–17:00",
      categories: ["computers", "phones"], capacityKg: 100,
    },
  });
  assert.equal(created.status, 201, created.text);
  const id = created.json.data.id;
  const role = await api(h, h.admin, `/api/admin/users/${owner.userId}`, { method: "PATCH", body: { role: kind === "collection" ? "collector" : "recycler" } });
  assert.equal(role.status, 200, role.text);
  const approved = await api(h, h.admin, `/api/admin/centers/${id}`, { method: "PATCH", body: { status: "approved" } });
  assert.equal(approved.status, 200, approved.text);
  return { ...created.json.data, status: "approved" };
}

async function assign(h, item, center, stage = "collection") {
  const result = await api(h, h.admin, "/api/assignments", {
    method: "POST", body: { submissionId: item.id, centerId: center.id, stage, note: "QA lifecycle assignment" },
  });
  assert.equal(result.status, 201, result.text);
  return result.json.data;
}

async function advance(h, owner, assignment, action) {
  const result = await api(h, owner, `/api/assignments/${assignment.id}`, { method: "PATCH", body: { action } });
  assert.equal(result.status, 200, result.text);
  return result.json.data;
}

test("admin bootstrap requires allowlisted identity and consumers cannot grant roles", async (t) => {
  const h = harness(t);
  const first = await api(h, h.alice, "/api/me");
  assert.equal(first.json.data.user.role, "consumer");
  const admin = await api(h, h.admin, "/api/me");
  assert.equal(admin.json.data.user.role, "admin");
  const escalation = await api(h, h.alice, `/api/admin/users/${h.alice.userId}`, { method: "PATCH", body: { role: "admin" } });
  assert.equal(escalation.status, 403, escalation.text);
  const profileAttempt = await api(h, h.alice, "/api/me", { method: "PATCH", body: { name: "Alice", phone: "", district: "Dhaka", role: "admin" } });
  assert.ok([200, 400, 422].includes(profileAttempt.status), profileAttempt.text);
  assert.equal((await api(h, h.alice, "/api/me")).json.data.user.role, "consumer");
});

test("pending facilities are not presented as public approved centers", async (t) => {
  const h = harness(t);
  const result = await api(h, h.alice, "/api/centers", { method: "POST", body: {
    name: "Unreviewed applicant", kind: "collection", district: "Dhaka", address: "Pending facility address",
    phone: "+8801700000000", email: h.alice.email, hours: "By appointment", categories: ["computers"], capacityKg: 20,
  } });
  assert.equal(result.status, 201, result.text);
  const discovery = await api(h, null, "/api/centers");
  assert.equal(discovery.status, 200, discovery.text);
  assert.ok(!discovery.text.includes("Unreviewed applicant"));
  assert.ok(!discovery.text.includes(submission().address));
  const deny = await api(h, h.alice, `/api/admin/centers/${result.json.data.id}`, { method: "PATCH", body: { status: "approved" } });
  assert.equal(deny.status, 403, deny.text);
});

test("assignment actions enforce facility ownership and valid collection transitions", async (t) => {
  const h = harness(t);
  const operator = actor("collector");
  const outsider = actor("othercollector");
  const center = await approvedCenter(h, operator);
  await approvedCenter(h, outsider);
  const item = await createSubmission(h, h.alice);
  const assignment = await assign(h, item, center);
  const foreign = await api(h, outsider, `/api/assignments/${assignment.id}`, { method: "PATCH", body: { action: "accept" } });
  assert.ok([403, 404].includes(foreign.status), foreign.text);
  const premature = await api(h, operator, `/api/assignments/${assignment.id}`, { method: "PATCH", body: { action: "collect" } });
  assert.ok([400, 409, 422].includes(premature.status), premature.text);
  await advance(h, operator, assignment, "accept");
  await advance(h, operator, assignment, "collect");
  const repeated = await api(h, operator, `/api/assignments/${assignment.id}`, { method: "PATCH", body: { action: "collect" } });
  assert.ok([400, 409, 422].includes(repeated.status), repeated.text);
  const owner = await api(h, h.alice, `/api/submissions/${item.id}`);
  assert.equal(owner.json.data.submission.status, "collected");
});

test("owner cancellation closes an active assignment and prevents later collection", async (t) => {
  const h = harness(t);
  const operator = actor("cancelcollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  const assignment = await assign(h, item, center);
  const foreign = await api(h, h.bob, `/api/submissions/${item.id}`, { method: "PATCH", body: { action: "cancel" } });
  assert.ok([403, 404].includes(foreign.status), foreign.text);
  const cancelled = await api(h, h.alice, `/api/submissions/${item.id}`, { method: "PATCH", body: { action: "cancel" } });
  assert.equal(cancelled.status, 200, cancelled.text);
  assert.equal((await api(h, h.alice, `/api/submissions/${item.id}`)).json.data.submission.status, "cancelled");
  const stale = await api(h, operator, `/api/assignments/${assignment.id}`, { method: "PATCH", body: { action: "accept" } });
  assert.equal(stale.status, 404, stale.text);
});

test("declining an assignment revokes operator access to private request data and images", async (t) => {
  const h = harness(t);
  const operator = actor("private-decline-collector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=", "base64"));
  const uploaded = await api(h, h.alice, `/api/submissions/${item.id}/images`, {method:"POST", body:png, headers:{"content-type":"image/png"}});
  assert.equal(uploaded.status, 201, uploaded.text);
  const assignment = await assign(h, item, center);
  assert.equal((await api(h, operator, `/api/submissions/${item.id}`)).status, 200);
  assert.equal((await api(h, operator, uploaded.json.data.url)).status, 200);

  const declined = await api(h, operator, `/api/assignments/${assignment.id}`, {method:"PATCH", body:{action:"reject"}});
  assert.equal(declined.status, 200, "A successful rejection must not fail its post-commit read");
  assert.equal(declined.json.data.status, "rejected");
  assert.equal((await api(h, operator, `/api/submissions/${item.id}`)).status, 404);
  assert.equal((await api(h, operator, uploaded.json.data.url)).status, 404);
  const requests = await api(h, operator, "/api/submissions");
  assert.equal(requests.json.data.total, 0);
  assert.ok(!requests.text.includes(item.address));
  const work = await api(h, operator, "/api/assignments");
  assert.equal(work.json.data.length, 0);
  assert.ok(!work.text.includes(item.address));
  assert.equal((await api(h, operator, `/api/assignments/${assignment.id}`, {method:"PATCH",body:{action:"accept"}})).status, 404);

  const owner = await api(h, h.alice, `/api/submissions/${item.id}`);
  assert.equal(owner.status, 200, owner.text);
  assert.equal(owner.json.data.assignments[0].status, "rejected");
  const oversight = await api(h, h.admin, "/api/assignments");
  assert.ok(oversight.json.data.some(row => row.id === assignment.id && row.status === "rejected"));
});

test("concurrent facility applications cannot exceed three pending requests", {timeout:3000}, async (t) => {
  const h = harness(t);
  const facility = {
    name:"Pending review facility",kind:"collection",district:"Dhaka",address:"Test facility address, Dhaka",
    phone:"+8801700000000",email:h.alice.email,hours:"By appointment",categories:["computers"],capacityKg:10,
  };
  for(let i=0;i<2;i++) assert.equal((await api(h,h.alice,"/api/centers",{method:"POST",body:facility})).status,201);
  let reachedRead, releaseRead;
  const reached = new Promise(resolveRead => {reachedRead=resolveRead;});
  const released = new Promise(resolveRead => {releaseRead=resolveRead;});
  let paused=false;
  h.DB.afterRead=async(sql,_values,row)=>{
    if(!paused && /SELECT count\(\*\) AS n FROM centers WHERE owner_id=\? AND status='pending'/.test(sql)){
      assert.equal(row.n,2);paused=true;reachedRead();await released;
    }
  };
  const stale=api(h,h.alice,"/api/centers",{method:"POST",body:{...facility,name:"Stale pending applicant"}});
  await reached;
  const winning=await api(h,h.alice,"/api/centers",{method:"POST",body:{...facility,name:"Current pending applicant"}});
  releaseRead();
  const denied=await stale;
  assert.equal(winning.status,201,winning.text);
  assert.equal(denied.status,409,denied.text);
  assert.equal(denied.json.error.code,"APPLICATION_LIMIT");
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM centers WHERE owner_id=? AND status='pending'").get(h.alice.userId).n,3);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='center.applied'").get().n,3);
});

test("collection racing an image upload leaves neither image nor false image audit", async (t) => {
  const h = harness(t);
  const operator = actor("upload-race-collector");
  const center = await approvedCenter(h,operator);
  const item = await createSubmission(h,h.alice);
  const assignment = await assign(h,item,center);
  await advance(h,operator,assignment,"accept");
  const put=h.BUCKET.put.bind(h.BUCKET);
  h.BUCKET.put=async(...args)=>{
    await put(...args);
    await advance(h,operator,assignment,"collect");
  };
  const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=","base64"));
  const upload=await api(h,h.alice,`/api/submissions/${item.id}/images`,{method:"POST",body:png,headers:{"content-type":"image/png"}});
  assert.equal(upload.status,409,upload.text);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM submission_images WHERE submission_id=?").get(item.id).n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE entity_id=? AND action='submission.image-added'").get(item.id).n,0);
  assert.equal(h.BUCKET.objects.size,0,"The unsuccessful upload object must be removed");
  assert.equal((await api(h,h.alice,`/api/submissions/${item.id}`)).json.data.submission.status,"collected");
});

test("processing enforces mass and units, persists once, and drives measured analytics", async (t) => {
  const h = harness(t);
  const collector = actor("masscollector");
  const recycler = actor("massrecycler");
  const collection = await approvedCenter(h, collector);
  const recycling = await approvedCenter(h, recycler, "recycling");
  const item = await createSubmission(h, h.alice, { quantity: 2, estimatedWeightKg: 8 });
  const pickup = await assign(h, item, collection);
  await advance(h, collector, pickup, "accept");
  await advance(h, collector, pickup, "collect");
  const processing = await assign(h, item, recycling, "recycling");
  await advance(h, recycler, processing, "accept");
  await advance(h, recycler, processing, "start-processing");
  const record = { assignmentId: processing.id, measuredWeightKg: 5, reusedUnits: 1, refurbishedUnits: 0, reusedKg: 2, refurbishedKg: 0, recycledKg: 2.5, disposedKg: 0.5, note: "Measured on a scale for QA" };
  for (const changes of [{ recycledKg: 9 }, { disposedKg: -1 }, { reusedUnits: 3 }, { measuredWeightKg: 0 }]) {
    const invalid = await api(h, recycler, "/api/processing", { method: "POST", body: { ...record, ...changes } });
    assert.ok([400, 409, 422].includes(invalid.status), invalid.text);
  }
  const foreign = await api(h, h.bob, "/api/processing", { method: "POST", body: record });
  assert.ok([403, 404].includes(foreign.status), foreign.text);
  const done = await api(h, recycler, "/api/processing", { method: "POST", body: record });
  assert.equal(done.status, 201, done.text);
  const duplicate = await api(h, recycler, "/api/processing", { method: "POST", body: record });
  assert.ok([400, 409, 422].includes(duplicate.status), duplicate.text);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM processing_records").get().n, 1);
  const dashboard = await api(h, h.alice, "/api/dashboard");
  assert.equal(dashboard.json.data.metrics.completed, 1);
  assert.equal(dashboard.json.data.metrics.processedKg, 5);
  assert.equal(dashboard.json.data.metrics.recycledKg, 2.5);
  assert.equal(dashboard.json.data.metrics.reused, 1);
  assert.equal(dashboard.json.data.metrics.disposedKg, 0.5);
});

test("private images reject MIME disguises, excessive size/count, and cross-user retrieval", async (t) => {
  const h = harness(t);
  const item = await createSubmission(h, h.alice);
  const path = `/api/submissions/${item.id}/images`;
  for (const [body, mime] of [
    [new TextEncoder().encode("<html><script>alert(1)</script></html>"), "image/png"],
    [new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), "image/svg+xml"],
    [new Uint8Array(), "image/jpeg"],
  ]) {
    const rejected = await api(h, h.alice, path, { method: "POST", body, headers: { "content-type": mime } });
    assert.ok([400, 413, 415, 422].includes(rejected.status), rejected.text);
  }
  const tooLarge = new Uint8Array(5 * 1024 * 1024 + 1);
  tooLarge.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const excessive = await api(h, h.alice, path, { method: "POST", body: tooLarge, headers: { "content-type": "image/png" } });
  assert.equal(excessive.status, 413, excessive.text);
  const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=", "base64"));
  const foreignUpload = await api(h, h.bob, path, { method: "POST", body: png, headers: { "content-type": "image/png" } });
  assert.ok([403, 404].includes(foreignUpload.status), foreignUpload.text);
  const uploaded = await api(h, h.alice, path, { method: "POST", body: png, headers: { "content-type": "image/png" } });
  assert.equal(uploaded.status, 201, uploaded.text);
  const imagePath = uploaded.json.data.url ?? `/api/images/${uploaded.json.data.id}`;
  const allowed = await api(h, h.alice, imagePath);
  assert.equal(allowed.status, 200, allowed.text);
  assert.equal(allowed.headers.get("content-type"), "image/png");
  assert.equal(allowed.headers.get("x-content-type-options"), "nosniff");
  const denied = await api(h, h.bob, imagePath);
  assert.ok([403, 404].includes(denied.status), denied.text);
  assert.equal((await api(h, null, imagePath)).status, 401);
  for (let index = 1; index < 5; index += 1) {
    const next = await api(h, h.alice, path, { method: "POST", body: png, headers: { "content-type": "image/png" } });
    assert.equal(next.status, 201, next.text);
  }
  const sixth = await api(h, h.alice, path, { method: "POST", body: png, headers: { "content-type": "image/png" } });
  assert.ok([400, 409, 422].includes(sixth.status), sixth.text);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM submission_images").get().n, 5);
  assert.equal(h.BUCKET.objects.size, 5);
});

test("notification acknowledgement cannot change another user's notification", async (t) => {
  const h = harness(t);
  await createSubmission(h, h.alice);
  const list = await api(h, h.alice, "/api/notifications");
  assert.equal(list.status, 200, list.text);
  assert.ok(list.json.data.items.length >= 1);
  const notification = list.json.data.items[0];
  const foreign = await api(h, h.bob, "/api/notifications", { method: "PATCH", body: { id: notification.id } });
  assert.ok([200, 403, 404].includes(foreign.status), foreign.text);
  const stillUnread = await api(h, h.alice, "/api/notifications");
  assert.equal(stillUnread.json.data.items.find((item) => item.id === notification.id).readAt, null);
  const acknowledged = await api(h, h.alice, "/api/notifications", { method: "PATCH", body: { id: notification.id } });
  assert.equal(acknowledged.status, 200, acknowledged.text);
  const read = await api(h, h.alice, "/api/notifications");
  assert.ok(read.json.data.items.find((item) => item.id === notification.id).readAt);
});

test("write throttling is persisted per identity and does not block another account", async (t) => {
  const h = harness(t);
  let limited;
  for (let count = 0; count < 45; count += 1) {
    const result = await api(h, h.alice, "/api/me", { method: "PATCH", body: { name: "Alice", district: "Dhaka", phone: "" } });
    if (result.status === 429) { limited = result; break; }
    assert.equal(result.status, 200, result.text);
  }
  assert.ok(limited, "A rapid burst of account writes must be throttled");
  assert.equal(limited.json.error.code, "RATE_LIMIT");
  const other = await api(h, h.bob, "/api/me", { method: "PATCH", body: { name: "Bob", district: "Dhaka", phone: "" } });
  assert.equal(other.status, 200, other.text);
  assert.equal((await api(h, h.alice, "/api/me")).status, 200, "Read-only account access remains available");
});

test("assignment rejection reopens the submission without duplicate active work", async (t) => {
  const h = harness(t);
  const operator = actor("rejectcollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  const first = await assign(h, item, center);
  const concurrent = await api(h, h.admin, "/api/assignments", { method: "POST", body: { submissionId: item.id, centerId: center.id, stage: "collection" } });
  assert.equal(concurrent.status, 409, concurrent.text);
  await advance(h, operator, first, "reject");
  assert.equal((await api(h, h.alice, `/api/submissions/${item.id}`)).json.data.submission.status, "submitted");
  const second = await assign(h, item, center);
  assert.notEqual(second.id, first.id);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM assignments WHERE status IN ('pending','accepted')").get().n, 1);
});

test("public impact contains aggregates without consumer pickup data", async (t) => {
  const h = harness(t);
  await createSubmission(h, h.alice, { title: "Private device title" });
  const impact = await api(h, null, "/api/impact");
  assert.equal(impact.status, 200, impact.text);
  assert.equal(impact.json.data.metrics.submitted, 1);
  for (const privateValue of [submission().address, h.alice.email, h.alice.userId, "Private device title"]) {
    assert.ok(!impact.text.includes(privateValue), `Public impact exposed ${privateValue}`);
  }
  const exportResult = await api(h, h.alice, "/api/research/export");
  assert.equal(exportResult.status, 403, exportResult.text);
});

test("database constraints protect record integrity even below request validation", (t) => {
  const h = harness(t);
  assert.throws(() => h.DB.sqlite.prepare("INSERT INTO users (id,email,name,role,created_at,updated_at) VALUES (?,?,?,?,?,?)")
    .run("invalid-role", "invalid@test.invalid", "Invalid", "superuser", "2026-11-05", "2026-11-05"), /constraint/i);
  assert.throws(() => h.DB.sqlite.prepare("INSERT INTO notifications (id,user_id,title,message,created_at) VALUES (?,?,?,?,?)")
    .run("orphan", "missing-user", "No owner", "Must not persist", "2026-11-05"), /foreign key/i);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM notifications").get().n, 0);
});

test("competing assignment requests produce one active assignment and one conflict", async (t) => {
  const h = harness(t);
  const operator = actor("racecollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  const options = { method: "POST", body: { submissionId: item.id, centerId: center.id, stage: "collection" } };
  const attempts = await Promise.all([
    api(h, h.admin, "/api/assignments", options),
    api(h, h.admin, "/api/assignments", options),
  ]);
  assert.deepEqual(attempts.map((attempt) => attempt.status).sort(), [201, 409], attempts.map((attempt) => attempt.text).join("\n"));
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM assignments WHERE status IN ('pending','accepted')").get().n, 1);
  assert.equal(h.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='assignment.created'").get().n, 1);
});

test("facility suspension cannot race with creation of active work", { timeout: 3000 }, async (t) => {
  const h = harness(t);
  const operator = actor("suspendcollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  let readReached;
  let releaseRead;
  const reached = new Promise((resolveRead) => { readReached = resolveRead; });
  const released = new Promise((resolveRead) => { releaseRead = resolveRead; });
  let paused = false;
  h.DB.afterRead = async (sql, _values, row) => {
    if (!paused && /SELECT count\(\*\) AS n FROM assignments WHERE center_id=\?/.test(sql)) {
      assert.equal(row.n, 0);
      paused = true;
      readReached();
      await released;
    }
  };
  const suspend = api(h, h.admin, `/api/admin/centers/${center.id}`, { method: "PATCH", body: { status: "rejected" } });
  await reached;
  const created = await api(h, h.admin, "/api/assignments", { method: "POST", body: { submissionId: item.id, centerId: center.id, stage: "collection" } });
  releaseRead();
  const suspended = await suspend;
  assert.equal(created.status, 201, created.text);
  assert.equal(suspended.status, 409, "A facility with newly assigned active work must remain approved");
  assert.equal(h.DB.sqlite.prepare("SELECT status FROM centers WHERE id=?").get(center.id).status, "approved");
});

test("stale facility approval cannot create work after suspension commits", { timeout: 3000 }, async (t) => {
  const h = harness(t);
  const operator = actor("stalecollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  let readReached;
  let releaseRead;
  const reached = new Promise((resolveRead) => { readReached = resolveRead; });
  const released = new Promise((resolveRead) => { releaseRead = resolveRead; });
  let paused = false;
  h.DB.afterRead = async (sql) => {
    if (!paused && /FROM centers WHERE id=\? AND status='approved'/.test(sql)) {
      paused = true;
      readReached();
      await released;
    }
  };
  const assignment = api(h, h.admin, "/api/assignments", { method: "POST", body: { submissionId: item.id, centerId: center.id, stage: "collection" } });
  await reached;
  const suspend = await api(h, h.admin, `/api/admin/centers/${center.id}`, { method: "PATCH", body: { status: "rejected" } });
  releaseRead();
  const stale = await assignment;
  assert.equal(suspend.status, 200, suspend.text);
  assert.equal(stale.status, 409, stale.text);
  assert.equal(h.DB.sqlite.prepare("SELECT status FROM submissions WHERE id=?").get(item.id).status, "submitted");
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM assignments").get().n, 0);
});

test("operator demotion cannot race with creation of active work", { timeout: 3000 }, async (t) => {
  const h = harness(t);
  const operator = actor("rolecollector");
  const center = await approvedCenter(h, operator);
  const item = await createSubmission(h, h.alice);
  let readReached;
  let releaseRead;
  const reached = new Promise((resolveRead) => { readReached = resolveRead; });
  const released = new Promise((resolveRead) => { releaseRead = resolveRead; });
  let paused = false;
  h.DB.afterRead = async (sql, _values, row) => {
    if (!paused && /SELECT count\(\*\) AS n FROM assignments a JOIN centers c/.test(sql)) {
      assert.equal(row.n, 0);
      paused = true;
      readReached();
      await released;
    }
  };
  const demotion = api(h, h.admin, `/api/admin/users/${operator.userId}`, { method: "PATCH", body: { role: "consumer" } });
  await reached;
  const created = await api(h, h.admin, "/api/assignments", { method: "POST", body: { submissionId: item.id, centerId: center.id, stage: "collection" } });
  releaseRead();
  const demoted = await demotion;
  assert.equal(created.status, 201, created.text);
  assert.equal(demoted.status, 409, demoted.text);
  assert.equal(h.DB.sqlite.prepare("SELECT role FROM users WHERE id=?").get(operator.userId).role, "collector");
});

test("the administrator cannot transfer or delegate the configured owner role", async (t) => {
  const h = harness(t);
  const second = actor("secondadmin");
  await api(h, second, "/api/me");
  const results = await Promise.all([
    api(h, h.admin, `/api/admin/users/${second.userId}`, { method: "PATCH", body: { role: "admin", email: h.admin.email } }),
    api(h, h.admin, `/api/admin/users/${h.admin.userId}`, { method: "PATCH", body: { role: "collector" } }),
  ]);
  assert.deepEqual(results.map(result=>result.status),[403,409]);
  assert.equal((await api(h,second,"/api/admin",{headers:{"oai-authenticated-user-email":h.admin.email}})).status,403);
  assert.deepEqual(h.DB.sqlite.prepare("SELECT id FROM users WHERE role='admin'").all().map(row=>row.id),[h.admin.userId]);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='user.role-changed'").get().n,0);
});

test("the configured gateway email promotes an existing account and revokes legacy administrators",async t=>{
  const h=harness(t);
  await api(h,h.admin,"/api/me");
  await api(h,h.alice,"/api/me");
  await api(h,h.bob,"/api/me");
  h.DB.sqlite.prepare("UPDATE users SET role='admin' WHERE id=?").run(h.bob.userId);
  h.env.ECOCIRCUIT_ADMIN_EMAIL=`  ${h.alice.email.toUpperCase()}  `;
  const overview=await api(h,h.alice,"/api/admin");
  assert.equal(overview.status,200,overview.text);
  assert.deepEqual(overview.json.data.users.filter(user=>user.role==="admin").map(user=>user.id),[h.alice.userId]);
  for(const former of [h.admin,h.bob]){
    assert.equal((await api(h,former,"/api/admin")).status,403);
    assert.equal((await api(h,former,"/api/me")).json.data.user.role,"consumer");
  }
});

test("an authenticated subject loses administrator access if its verified email or the configuration changes",async t=>{
  const h=harness(t);
  assert.equal((await api(h,h.admin,"/api/admin")).status,200);
  const changed={...h.admin,email:"changed@test.invalid"};
  assert.equal((await api(h,changed,"/api/research/export")).status,403);
  const updated=await api(h,changed,"/api/me");
  assert.equal(updated.json.data.user.email,changed.email);
  assert.equal(updated.json.data.user.role,"consumer");
  assert.equal((await api(h,h.admin,"/api/admin")).status,200);
  delete h.env.ECOCIRCUIT_ADMIN_EMAIL;
  assert.equal((await api(h,h.admin,"/api/admin")).status,403);
  assert.equal((await api(h,h.admin,"/api/me")).json.data.user.role,"consumer");
});

test("only one gateway subject can hold the configured administrator mailbox",async t=>{
  const h=harness(t),duplicate={...actor("duplicate"),email:h.admin.email.toUpperCase()};
  const competing=await Promise.all([api(h,h.admin,"/api/me"),api(h,duplicate,"/api/me")]);
  const roles=competing.map(result=>result.json.data.user.role);
  assert.deepEqual(roles.sort(),["admin","consumer"]);
  const [owner,other]=competing[0].json.data.user.role==="admin"?[h.admin,duplicate]:[duplicate,h.admin];
  assert.equal((await api(h,other,"/api/admin")).status,403);
  assert.equal((await api(h,owner,"/api/admin")).status,200);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").get().n,1);
});

test("public discovery redacts facility account identifiers", async (t) => {
  const h = harness(t);
  const operator = actor("publiccollector");
  const center = await approvedCenter(h, operator);
  const publicResult = await api(h, null, "/api/centers");
  assert.equal(publicResult.status, 200, publicResult.text);
  assert.equal(publicResult.json.data.find((row) => row.id === center.id).ownerId, "");
  assert.ok(!publicResult.text.includes(operator.userId));
  const ownResult = await api(h, operator, "/api/centers");
  assert.equal(ownResult.json.data.find((row) => row.id === center.id).ownerId, operator.userId);
});

const article = (changes = {}) => ({
  slug: "device-care-guide", title: "Device care for a longer useful life", category: "Reuse & repair",
  excerpt: "A practical editorial guide to caring for devices before responsible handover.", readMinutes: 3,
  body: ["Keep a device in use when it remains suitable. Confirm condition and acceptance before handover."],
  sources: [{label:"US EPA — Electronics donation and recycling",url:"https://www.epa.gov/recycle/electronics-donation-and-recycling"}],
  published: false, ...changes,
});

test("builtin taxonomy and sourced articles are metadata without operational seeds", async (t) => {
  const h=harness(t);
  const categories=await api(h,null,"/api/categories");
  assert.equal(categories.status,200,categories.text);
  assert.equal(categories.json.data.length,8);
  assert.ok(categories.json.data.every(category=>category.enabled===true&&category.name));
  const guides=await api(h,null,"/api/articles");
  assert.equal(guides.status,200,guides.text);
  assert.equal(guides.json.data.length,7);
  assert.ok(guides.json.data.every(guide=>guide.published&&Array.isArray(guide.body)&&guide.sources.length));
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM categories").get().n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM educational_articles").get().n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM submissions").get().n,0);
});

test("taxonomy and editorial writes require a server-authorized administrator", async (t) => {
  const h=harness(t);
  for(const identity of [null,h.alice]){
    const expected=identity?403:401;
    const category=await api(h,identity,"/api/admin/categories",{method:"POST",body:{id:"audio",name:"Audio equipment",enabled:true}});
    assert.equal(category.status,expected,category.text);
    const guide=await api(h,identity,"/api/admin/articles",{method:"POST",body:article()});
    assert.equal(guide.status,expected,guide.text);
    assert.equal((await api(h,identity,"/api/admin/articles")).status,expected);
    assert.equal((await api(h,identity,"/api/admin/categories/computers",{method:"PATCH",body:{name:"Changed",enabled:false}})).status,expected);
  }
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM educational_articles").get().n,0);
});

test("disabled categories reject new submissions and preserve historical requests", async (t) => {
  const h=harness(t),existing=await createSubmission(h,h.alice);
  const disabled=await api(h,h.admin,"/api/admin/categories/computers",{method:"PATCH",body:{name:"Computers & laptops",enabled:false}});
  assert.equal(disabled.status,200,disabled.text);
  const publicList=await api(h,null,"/api/categories");
  assert.ok(!publicList.json.data.some(category=>category.id==="computers"));
  const adminList=await api(h,h.admin,"/api/categories");
  assert.equal(adminList.json.data.find(category=>category.id==="computers").enabled,false);
  const denied=await api(h,h.alice,"/api/submissions",{method:"POST",body:submission()});
  assert.equal(denied.status,422,denied.text);
  const history=await api(h,h.alice,`/api/submissions/${existing.id}`);
  assert.equal(history.status,200,history.text);
  assert.equal(history.json.data.submission.category,"computers");
  const restored=await api(h,h.admin,"/api/admin/categories/computers",{method:"PATCH",body:{name:"Laptops and computers",enabled:true}});
  assert.equal(restored.status,200,restored.text);
  assert.equal((await api(h,null,"/api/categories")).json.data.find(category=>category.id==="computers").name,"Laptops and computers");
  await createSubmission(h,h.alice);
});

test("custom enabled taxonomy is accepted by submission and facility validation", async (t) => {
  const h=harness(t);
  const created=await api(h,h.admin,"/api/admin/categories",{method:"POST",body:{id:"audio-equipment",name:"Audio equipment",enabled:true}});
  assert.equal(created.status,201,created.text);
  await createSubmission(h,h.alice,{category:"audio-equipment"});
  const facility={name:"Audio collection applicant",kind:"collection",district:"Dhaka",address:"Applicant address, Dhaka",phone:"+8801700000000",email:h.bob.email,hours:"By appointment",categories:["audio-equipment"],capacityKg:25};
  const accepted=await api(h,h.bob,"/api/centers",{method:"POST",body:facility});
  assert.equal(accepted.status,201,accepted.text);
  assert.deepEqual(accepted.json.data.categories,["audio-equipment"]);
  assert.equal((await api(h,h.admin,"/api/admin/categories/audio-equipment",{method:"PATCH",body:{name:"Audio equipment",enabled:false}})).status,200);
  const disabled=await api(h,h.alice,"/api/centers",{method:"POST",body:facility});
  assert.equal(disabled.status,422,disabled.text);
  for(const body of [{id:"Bad Slug",name:"Bad",enabled:true},{id:"audio",name:"A",enabled:true},{id:"audio",name:"Audio",enabled:1}]){
    const invalid=await api(h,h.admin,"/api/admin/categories",{method:"POST",body});
    assert.equal(invalid.status,422,invalid.text);
  }
});

test("article drafts remain private until publication and can be unpublished", async (t) => {
  const h=harness(t),value=article();
  const created=await api(h,h.admin,"/api/admin/articles",{method:"POST",body:value});
  assert.equal(created.status,201,created.text);
  assert.equal(created.json.data.id,value.slug);
  assert.equal(created.json.data.published,false);
  assert.ok(Number.isFinite(Date.parse(created.json.data.updatedAt)));
  for(const identity of [null,h.alice,h.admin])assert.ok(!(await api(h,identity,"/api/articles")).json.data.some(guide=>guide.id===value.slug));
  const drafts=await api(h,h.admin,"/api/admin/articles");
  assert.ok(drafts.json.data.some(guide=>guide.id===value.slug&&!guide.published));
  const published=await api(h,h.admin,`/api/admin/articles/${value.slug}`,{method:"PATCH",body:{...value,published:true}});
  assert.equal(published.status,200,published.text);
  assert.ok((await api(h,null,"/api/articles")).json.data.some(guide=>guide.id===value.slug&&guide.published));
  const unpublished=await api(h,h.admin,`/api/admin/articles/${value.slug}`,{method:"PATCH",body:value});
  assert.equal(unpublished.status,200,unpublished.text);
  assert.ok(!(await api(h,null,"/api/articles")).json.data.some(guide=>guide.id===value.slug));
});

test("builtin editorial overrides preserve identity and slug while managing publication", async (t) => {
  const h=harness(t),baseline=(await api(h,null,"/api/articles")).json.data;
  const original=baseline[0],override={...original,title:"An updated guide to device reuse",published:false};
  const saved=await api(h,h.admin,`/api/admin/articles/${original.id}`,{method:"PATCH",body:override});
  assert.equal(saved.status,200,saved.text);
  assert.equal(saved.json.data.id,original.id);
  assert.equal(saved.json.data.slug,original.slug);
  assert.ok(!(await api(h,null,"/api/articles")).json.data.some(guide=>guide.id===original.id));
  assert.equal((await api(h,h.admin,"/api/admin/articles")).json.data.find(guide=>guide.id===original.id).title,override.title);
  assert.equal((await api(h,null,"/api/articles")).json.data.length,baseline.length-1);
  const changedSlug=await api(h,h.admin,`/api/admin/articles/${original.id}`,{method:"PATCH",body:{...override,slug:"different-slug"}});
  assert.equal(changedSlug.status,422,changedSlug.text);
  const duplicate=await api(h,h.admin,"/api/admin/articles",{method:"POST",body:{...article(),slug:original.slug}});
  assert.equal(duplicate.status,409,duplicate.text);
  const republished=await api(h,h.admin,`/api/admin/articles/${original.id}`,{method:"PATCH",body:{...override,published:true}});
  assert.equal(republished.status,200,republished.text);
  assert.equal((await api(h,null,"/api/articles")).json.data.find(guide=>guide.id===original.id).title,override.title);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM educational_articles").get().n,1);
});

test("article validation rejects unsafe source schemes, credentials, and malformed text", async (t) => {
  const h=harness(t);
  for(const changes of [
    {sources:[]},{sources:[{label:"Unsafe",url:"javascript:alert(1)"}]},{sources:[{label:"Insecure",url:"http://example.com/guide"}]},
    {sources:[{label:"Credentials",url:"https://user:password@example.com/guide"}]},{body:"Not an array"},{body:[]},
    {body:[42]},{body:[""]},{body:["x".repeat(4001)]},{body:Array.from({length:51},()=>"Paragraph")},
    {title:""},{slug:"Bad Slug"},{readMinutes:1.5},{readMinutes:61},{published:"true"},
  ]){
    const invalid=await api(h,h.admin,"/api/admin/articles",{method:"POST",body:article(changes)});
    assert.equal(invalid.status,422,invalid.text);
    assert.ok(!/SQLITE_|constraint failed|stack trace/i.test(invalid.text));
  }
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM educational_articles").get().n,0);
  const text="A literal <script>example</script> remains plain text in the React reader.";
  const plain=await api(h,h.admin,"/api/admin/articles",{method:"POST",body:article({body:[text],published:true})});
  assert.equal(plain.status,201,plain.text);
  assert.equal(plain.json.data.body[0],text);
  const duplicate=await api(h,h.admin,"/api/admin/articles",{method:"POST",body:article()});
  assert.equal(duplicate.status,409,duplicate.text);
});

test("category deactivation racing submission validation cannot create disabled-category work", {timeout:3000}, async (t) => {
  const h=harness(t);
  let readReached;
  let releaseRead;
  const reached=new Promise(resolveRead=>{readReached=resolveRead;});
  const released=new Promise(resolveRead=>{releaseRead=resolveRead;});
  let paused=false;
  h.DB.afterRead=async sql=>{
    if(!paused&&/SELECT id,name,active FROM categories/.test(sql)){
      paused=true;readReached();await released;
    }
  };
  const submit=api(h,h.alice,"/api/submissions",{method:"POST",body:submission()});
  await reached;
  const disable=await api(h,h.admin,"/api/admin/categories/computers",{method:"PATCH",body:{name:"Computers",enabled:false}});
  releaseRead();
  const stale=await submit;
  assert.equal(disable.status,200,disable.text);
  assert.equal(stale.status,409,stale.text);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM submissions").get().n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM notifications").get().n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='submission.created'").get().n,0);
});
