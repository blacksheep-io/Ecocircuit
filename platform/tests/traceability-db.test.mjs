import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,readdirSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {applyMigrations} from "../../tools/portable/migrations.mjs";

const migrationDirectory=fileURLToPath(new URL("../drizzle/",import.meta.url));
const migrationNames=readdirSync(migrationDirectory).filter(name=>name.endsWith(".sql")).sort();
const stamp="2026-11-17T00:00:00.000Z";
const token=character=>character.repeat(64);

function database(t,{legacy=false}={}){
  const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON");
  t.after(()=>db.close());
  for(const name of migrationNames.filter(name=>!legacy||name<"0002_"))db.exec(readFileSync(new URL(`../drizzle/${name}`,import.meta.url),"utf8"));
  return db;
}
function user(db,id="operator"){
  db.prepare("INSERT INTO users(id,email,name,role,created_at,updated_at) VALUES (?,?,?,'admin',?,?)").run(id,`${id}@test.invalid`,id,stamp,stamp);
}
function submission(db,id="batch-a",quantity=2){
  db.prepare("INSERT INTO submissions(id,user_id,title,category,condition,quantity,estimated_weight_kg,description,method,district,address,created_at,updated_at) VALUES (?,'operator','Synthetic database fixture','computers','repairable',?,4,'Private fixture note','pickup','Dhaka','Private fixture address',?,?)").run(id,quantity,stamp,stamp);
}
function device(db,id="device-a",batch="batch-a",publicToken=token("a")){
  db.prepare("INSERT INTO tracked_devices(id,submission_id,public_token,label,serial_number,created_by,created_at) VALUES (?,?,?,'Tracked fixture','PRIVATE-SERIAL','operator',?)").run(id,batch,publicToken,stamp);
}
function event(db,id="event-a",batch="batch-a",deviceId=null,kind="inspection"){
  db.prepare("INSERT INTO lifecycle_events(id,submission_id,device_id,kind,status_snapshot,actor_id,note,occurred_at,recorded_at) VALUES (?,?,?,?,'collected','operator','Private inspection notes',?,?)").run(id,batch,deviceId,kind,stamp,stamp);
}
function evidence(db,{id="evidence-a",eventId="event-a",slot=0,key=id,mime="image/png",size=100}={}){
  db.prepare("INSERT INTO trace_evidence(id,event_id,slot,object_key,mime,size,uploaded_by,created_at) VALUES (?,?,?,?,?,?,'operator',?)").run(id,eventId,slot,key,mime,size,stamp);
}
function centerAndAssignment(db,{id="assignment-a",batch="batch-a",stage="recycling"}={}){
  db.prepare("INSERT OR IGNORE INTO centers(id,owner_id,name,kind,district,address,phone,email,hours,categories,capacity_kg,status,created_at,updated_at) VALUES ('facility','operator','Synthetic facility','recycling','Dhaka','Private address','0','fixture@test.invalid','By arrangement','[\"computers\"]',10,'approved',?,?)").run(stamp,stamp);
  db.prepare("INSERT INTO assignments(id,submission_id,center_id,stage,status,created_by,created_at,updated_at) VALUES (?,?,'facility',?,'accepted','operator',?,?)").run(id,batch,stage,stamp,stamp);
}
function processing(db,{id="processing-a",batch="batch-a",assignment="assignment-a",units=0,reusedKg=0,recycledKg=1}={}){
  db.prepare("INSERT INTO processing_records(id,submission_id,assignment_id,actor_id,measured_weight_kg,reused_units,refurbished_units,reused_kg,refurbished_kg,recycled_kg,disposed_kg,note,created_at) VALUES (?,?,?,'operator',1,?,0,?,0,?,0,'Measured fixture outcome',?)").run(id,batch,assignment,units,reusedKg,recycledKg,stamp);
}

test("traceability upgrade preserves legacy records and creates private identities without inventing events",t=>{
  const db=database(t,{legacy:true});user(db);submission(db,"batch-a",1.5);
  const before=db.prepare("SELECT * FROM submissions").get();
  const oldMigrationSql=migrationNames.filter(name=>name<"0002_").map(name=>readFileSync(new URL(`../drizzle/${name}`,import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../drizzle/0002_traceability.sql",import.meta.url),"utf8"));
  assert.deepEqual(db.prepare("SELECT * FROM submissions").get(),before);
  const identity=db.prepare("SELECT * FROM trace_batches WHERE submission_id='batch-a'").get();
  assert.equal(identity.public_enabled,0);assert.match(identity.public_token,/^[0-9a-f]{64}$/);assert.match(identity.batch_code,/^ECB-[0-9a-f]{20}$/);
  assert.equal(identity.created_at,before.created_at);
  assert.equal(db.prepare("SELECT count(*) AS n FROM lifecycle_events").get().n,0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM tracked_devices").get().n,0);
  assert.equal(oldMigrationSql.length,2,"The upgrade adds a third migration rather than replacing history");
  assert.throws(()=>submission(db,"new-fractional",1.5),/integer/);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
});

test("new batch identities are unique, private, and atomic with the submission",t=>{
  const db=database(t);user(db);submission(db);submission(db,"batch-b");
  const identities=db.prepare("SELECT * FROM trace_batches ORDER BY submission_id").all();
  assert.equal(identities.length,2);assert.notEqual(identities[0].public_token,identities[1].public_token);assert.notEqual(identities[0].batch_code,identities[1].batch_code);
  assert.ok(identities.every(row=>row.public_enabled===0&&/^[0-9a-f]{64}$/.test(row.public_token)));
  assert.throws(()=>db.prepare("UPDATE trace_batches SET public_token='guessable' WHERE submission_id='batch-a'").run(),/constraint/i);
  assert.throws(()=>db.prepare("UPDATE trace_batches SET public_enabled=2 WHERE submission_id='batch-a'").run(),/constraint/i);
  db.exec("BEGIN");submission(db,"rolled-back");assert.equal(db.prepare("SELECT count(*) AS n FROM trace_batches WHERE submission_id='rolled-back'").get().n,1);db.exec("ROLLBACK");
  assert.equal(db.prepare("SELECT count(*) AS n FROM trace_batches WHERE submission_id='rolled-back'").get().n,0);
});

test("individual identities remain optional and cannot exceed or move outside their batch",t=>{
  const db=database(t);user(db);submission(db);submission(db,"batch-b",1);
  assert.equal(db.prepare("SELECT count(*) AS n FROM tracked_devices").get().n,0);
  device(db);device(db,"device-b","batch-a",token("b"));
  assert.throws(()=>device(db,"overflow","batch-a",token("c")),/exceeds/);
  assert.throws(()=>db.prepare("UPDATE submissions SET quantity=1 WHERE id='batch-a'").run(),/retain tracked devices/);
  assert.throws(()=>db.prepare("UPDATE tracked_devices SET submission_id='batch-b' WHERE id='device-a'").run(),/cannot be reassigned/);
  assert.throws(()=>db.prepare("DELETE FROM submissions WHERE id='batch-a'").run(),/foreign key/i);
  assert.equal(db.prepare("SELECT count(*) AS n FROM tracked_devices WHERE submission_id='batch-a'").get().n,2);
});

test("batch and device tokens share one collision-free lookup namespace",t=>{
  const db=database(t);user(db);submission(db);submission(db,"batch-b");
  const batchToken=db.prepare("SELECT public_token FROM trace_batches WHERE submission_id='batch-a'").get().public_token;
  assert.throws(()=>device(db,"collision","batch-a",batchToken),/token already exists/);
  device(db);
  assert.throws(()=>db.prepare("UPDATE trace_batches SET public_token=? WHERE submission_id='batch-b'").run(token("a")),/token already exists/);
  assert.throws(()=>device(db,"duplicate","batch-b",token("a")),/unique/i);
});

test("lifecycle facts require a real actor and keep device and batch parents consistent",t=>{
  const db=database(t);user(db);submission(db);submission(db,"batch-b");device(db);
  event(db);event(db,"device-event","batch-a","device-a","received");
  assert.throws(()=>event(db,"cross-batch","batch-b","device-a"),/does not belong/);
  assert.throws(()=>event(db,"invented","batch-a",null,"automatically-safe"),/constraint/i);
  assert.throws(()=>db.prepare("UPDATE lifecycle_events SET submission_id='batch-b' WHERE id='device-event'").run(),/does not belong/);
  assert.throws(()=>db.prepare("UPDATE lifecycle_events SET actor_id='missing-user' WHERE id='event-a'").run(),/foreign key/i);
  const row=db.prepare("SELECT note,occurred_at,recorded_at FROM lifecycle_events WHERE id='event-a'").get();
  assert.equal(row.note,"Private inspection notes");assert.equal(row.occurred_at,stamp);assert.equal(row.recorded_at,stamp);
});

test("private evidence requires a parent event, bounded file metadata, and unique five-slot storage",t=>{
  const db=database(t);user(db);submission(db);event(db);
  for(let slot=0;slot<5;slot++)evidence(db,{id:`evidence-${slot}`,slot});
  assert.throws(()=>evidence(db,{id:"slot-six",slot:5}),/constraint/i);
  assert.throws(()=>evidence(db,{id:"fractional-slot",slot:1.5}),/constraint/i);
  assert.throws(()=>evidence(db,{id:"duplicate-slot",slot:0}),/unique/i);
  assert.throws(()=>evidence(db,{id:"missing-event",eventId:"not-real"}),/foreign key/i);
  db.prepare("DELETE FROM trace_evidence WHERE id='evidence-0'").run();
  for(const invalid of [{mime:"image/svg+xml"},{mime:"text/html"},{size:0},{size:5242881},{size:1.5}])assert.throws(()=>evidence(db,{id:"bad-file",...invalid}),/constraint/i);
  assert.throws(()=>evidence(db,{id:"duplicate-object",slot:0,key:"evidence-1"}),/unique/i);
  assert.equal(db.prepare("SELECT count(*) AS n FROM trace_evidence").get().n,4);
});

test("processing integrity rejects cross-batch assignments, wrong stages, fractions, and unearned reuse counts",t=>{
  const db=database(t);user(db);submission(db);submission(db,"batch-b");centerAndAssignment(db);centerAndAssignment(db,{id:"collection-only",batch:"batch-b",stage:"collection"});
  assert.throws(()=>processing(db,{batch:"batch-b"}),/must match/);
  assert.throws(()=>processing(db,{batch:"batch-b",assignment:"collection-only"}),/must match/);
  assert.throws(()=>processing(db,{units:.5,reusedKg:1,recycledKg:0}),/must match/);
  assert.throws(()=>processing(db,{units:3,reusedKg:1,recycledKg:0}),/must match/);
  assert.throws(()=>processing(db,{units:1}),/must match/);
  processing(db);
  assert.throws(()=>db.prepare("UPDATE processing_records SET submission_id='batch-b' WHERE id='processing-a'").run(),/must match/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM processing_records").get().n,1);
});

test("the portable migration ledger applies the traceability upgrade once and leaves identities stable",async t=>{
  const sqlite=new DatabaseSync(":memory:");sqlite.exec("PRAGMA foreign_keys=ON");t.after(()=>sqlite.close());
  const db={
    prepare(sql){let values=[];const statement={bind(...parameters){values=parameters;return statement;},async run(){const result=sqlite.prepare(sql).run(...values);return {success:true,meta:{changes:Number(result.changes)}};},async all(){return {success:true,results:sqlite.prepare(sql).all(...values)};}};return statement;},
    async batch(statements){sqlite.exec("BEGIN IMMEDIATE");try{const result=[];for(const statement of statements)result.push(await statement.run());sqlite.exec("COMMIT");return result;}catch(error){sqlite.exec("ROLLBACK");throw error;}},
  };
  const first=await applyMigrations(db,migrationDirectory);assert.equal(first.applied.length,migrationNames.length);assert.equal(first.total,migrationNames.length);
  user(sqlite);submission(sqlite);const identity=sqlite.prepare("SELECT * FROM trace_batches").get();
  const second=await applyMigrations(db,migrationDirectory);assert.deepEqual(second.applied,[]);assert.deepEqual(sqlite.prepare("SELECT * FROM trace_batches").get(),identity);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM __ecocircuit_portable_migrations").get().n,migrationNames.length);
});
