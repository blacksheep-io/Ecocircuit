import assert from "node:assert/strict";
import {test} from "node:test";
import {api,harness,actor,createSubmission,approvedCenter,assign,advance,png,SqliteD1} from "./helpers/api-harness.mjs";

const tracePath=item=>`/api/submissions/${item.id}/trace`;
async function trace(h,item,identity=h.alice,query=""){
  const response=await api(h,identity,tracePath(item)+query);
  assert.equal(response.status,200,response.text);return response.json.data;
}
async function addDevice(h,item,identity=h.alice,changes={}){
  const response=await api(h,identity,`/api/submissions/${item.id}/devices`,{method:"POST",body:{label:"PRIVATE identified laptop",serialNumber:"PRIVATE-SERIAL-001",...changes}});
  assert.equal(response.status,201,response.text);assert.ok(response.json.data.id);return response.json.data;
}
async function event(h,item,identity,kind="transport",changes={}){
  const response=await api(h,identity,`/api/submissions/${item.id}/events`,{method:"POST",body:{kind,note:"PRIVATE operational note",occurredAt:new Date().toISOString(),...changes}});
  assert.equal(response.status,201,response.text);assert.ok(response.json.data.id);return response.json.data;
}
async function share(h,item,enabled,identity=h.alice){const response=await api(h,identity,tracePath(item),{method:"PATCH",body:{publicEnabled:enabled}});assert.equal(response.status,200,response.text);return response.json.data;}
async function collectFixture(t,{collect=false}={}){
  const h=harness(t),collector=actor("collector"),collection=await approvedCenter(h,collector),item=await createSubmission(h),assignment=await assign(h,item,collection);
  await advance(h,collector,assignment,"accept");if(collect)await advance(h,collector,assignment,"collect");
  return {...h,collector,collection,item,assignment};
}
async function upload(h,identity,record,body=png(),mime="image/png"){return api(h,identity,`/api/trace/events/${record.id}/evidence`,{method:"POST",body,headers:{"content-type":mime}});}

test("trace migration adds identities to existing batches without changing operational facts", t=>{
  const DB=new SqliteD1({migrationCount:2});t.after(()=>DB.close());
  DB.sqlite.prepare("INSERT INTO users(id,email,name,role,created_at,updated_at)VALUES(?,?,?,?,?,?)").run("legacy-owner","private@legacy.invalid","Legacy owner","consumer","2026-01-02T10:00:00.000Z","2026-01-02T10:00:00.000Z");
  DB.sqlite.prepare("INSERT INTO submissions(id,user_id,title,category,condition,quantity,estimated_weight_kg,description,method,district,address,status,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run("legacy-batch","legacy-owner","PRIVATE legacy title","computers","unknown",6,12,"PRIVATE legacy description","pickup","Dhaka","PRIVATE legacy address","submitted","2026-01-02T10:00:00.000Z","2026-01-02T10:00:00.000Z");
  const before=DB.sqlite.prepare("SELECT * FROM submissions").all();
  DB.apply(DB.migrations.find(name=>name.startsWith("0002_")));
  assert.deepEqual(DB.sqlite.prepare("SELECT * FROM submissions").all(),before);
  const batch=DB.sqlite.prepare("SELECT * FROM trace_batches WHERE submission_id='legacy-batch'").get();
  assert.equal(batch.public_enabled,0);assert.match(batch.public_token,/^[a-f0-9]{64}$/);assert.match(batch.batch_code,/^ECB-/);assert.equal(batch.created_at,before[0].created_at);
  assert.equal(DB.sqlite.prepare("SELECT count(*) AS n FROM lifecycle_events").get().n,0,"Migration must not invent inspections or custody facts");
  assert.equal(DB.sqlite.prepare("SELECT count(*) AS n FROM tracked_devices").get().n,0,"Bulk records must not expand into assumed individual devices");
});

test("new batch identities are random and private by default with authorized token resolution",async t=>{
  const h=harness(t),item=await createSubmission(h),other=await createSubmission(h,h.alice,{title:"Another private device"});
  const detail=await trace(h,item),second=await trace(h,other);
  assert.equal(detail.scope,"private");assert.equal(detail.batch.publicEnabled,false);assert.match(detail.batch.publicToken,/^[a-f0-9]{64}$/);assert.notEqual(detail.batch.publicToken,second.batch.publicToken);assert.notEqual(detail.batch.batchCode,second.batch.batchCode);
  assert.equal(detail.submission.address,item.address);assert.equal(detail.devices.length,0);
  assert.equal((await api(h,null,tracePath(item))).status,401);
  assert.equal((await api(h,h.bob,tracePath(item))).status,404);
  assert.equal((await api(h,null,`/api/track/${detail.batch.publicToken}`)).status,404);
  assert.equal((await api(h,h.bob,`/api/track/${detail.batch.publicToken}`)).status,404);
  for(const identity of [h.alice,h.admin]){
    const allowed=await api(h,identity,`/api/track/${detail.batch.publicToken}`);assert.equal(allowed.status,200,allowed.text);assert.equal(allowed.json.data.scope,"private");
  }
});

test("opt-in public batch and device views expose only controlled non-sensitive projections",async t=>{
  const h=await collectFixture(t),device=await addDevice(h,h.item),record=await event(h,h.item,h.collector,"transport",{deviceId:device.id,facilityId:h.collection.id});
  const evidence=await upload(h,h.collector,record);assert.equal(evidence.status,201,evidence.text);
  await share(h,h.item,true);
  const privateTrace=await trace(h,h.item),sensitive=[h.item.title,h.item.address,h.item.description,h.alice.email,h.collector.email,h.alice.userId,h.collector.userId,device.id,device.label,device.serialNumber,"PRIVATE operational note",evidence.json.data.url];
  for(const identity of [null,h.bob]){
    const result=await api(h,identity,`/api/track/${privateTrace.batch.publicToken}`);assert.equal(result.status,200,result.text);const data=result.json.data;
    assert.equal(data.scope,"public");assert.deepEqual(Object.keys(data).sort(),["scope","batchCode","status","category","quantity","individuallyTracked","events","eventPage"].sort());
    assert.ok(data.events.length);for(const row of data.events)assert.deepEqual(Object.keys(row).sort(),["kind","label","occurredAt","provenance"].sort());
    for(const value of sensitive)if(value)assert.ok(!result.text.includes(value),`Public tracking leaked ${value}`);
    assert.ok(!result.text.includes("/api/trace/evidence/"));
    const selected=await api(h,identity,`/api/track/${device.publicToken}`);assert.equal(selected.status,200,selected.text);assert.equal(selected.json.data.individuallyTracked,true);assert.ok(!selected.text.includes(device.serialNumber));
  }
  const selected=await api(h,h.alice,`/api/track/${device.publicToken}`);assert.equal(selected.status,200,selected.text);assert.equal(selected.json.data.scope,"private");assert.equal(selected.json.data.selectedDeviceId,device.id);
});

test("only the owner or administrator can publish or revoke a batch",async t=>{
  const h=await collectFixture(t),initial=await trace(h,h.item);
  for(const identity of [h.bob,h.collector]){
    const denied=await api(h,identity,tracePath(h.item),{method:"PATCH",body:{publicEnabled:true}});assert.ok([403,404].includes(denied.status),denied.text);
  }
  const invalid=await api(h,h.alice,tracePath(h.item),{method:"PATCH",body:{publicEnabled:"true"}});assert.equal(invalid.status,422,invalid.text);
  await share(h,h.item,true,h.admin);assert.equal((await api(h,null,`/api/track/${initial.batch.publicToken}`)).status,200);
  await share(h,h.item,false);assert.equal((await api(h,null,`/api/track/${initial.batch.publicToken}`)).status,404);assert.equal((await api(h,h.bob,`/api/track/${initial.batch.publicToken}`)).status,404);
  assert.equal((await trace(h,h.item)).batch.publicEnabled,false);
});

test("optional individual identifiers respect ownership and the batch quantity under concurrent writes",async t=>{
  const h=harness(t),item=await createSubmission(h,h.alice,{quantity:1});
  const writes=await Promise.all(["First","Second"].map(label=>api(h,h.alice,`/api/submissions/${item.id}/devices`,{method:"POST",body:{label,serialNumber:""}})));
  assert.equal(writes.filter(row=>row.status===201).length,1,writes.map(row=>row.text).join("\n"));assert.equal(writes.filter(row=>row.status===409).length,1);
  const saved=await trace(h,item);assert.equal(saved.devices.length,1);assert.match(saved.devices[0].publicToken,/^[a-f0-9]{64}$/);
  assert.equal(saved.permissions.addDevice,false);
  const overflow=await api(h,h.alice,`/api/submissions/${item.id}/devices`,{method:"POST",body:{label:"Extra unit"}});
  assert.equal(overflow.status,409,overflow.text);
  assert.equal((await api(h,h.bob,`/api/submissions/${item.id}/devices`,{method:"POST",body:{label:"Unauthorized",serialNumber:""}})).status,404);
  const another=await createSubmission(h,h.alice,{quantity:2});
  for(const body of [{label:"",serialNumber:""},{label:"Valid label",serialNumber:"x".repeat(121)}]){
    const invalid=await api(h,h.alice,`/api/submissions/${another.id}/devices`,{method:"POST",body});assert.equal(invalid.status,422,invalid.text);
  }
});

test("owners identify devices before collection and an administrator can identify later units",async t=>{
  const h=await collectFixture(t);await addDevice(h,h.item);
  await advance(h,h.collector,h.assignment,"collect");
  const denied=await api(h,h.alice,`/api/submissions/${h.item.id}/devices`,{method:"POST",body:{label:"Late owner addition",serialNumber:""}});assert.ok([403,409].includes(denied.status),denied.text);
  await addDevice(h,h.item,h.admin,{label:"Administrator verified late identity",serialNumber:""});
  const cancelled=await createSubmission(h,h.alice);assert.equal((await api(h,h.alice,`/api/submissions/${cancelled.id}`,{method:"PATCH",body:{action:"cancel"}})).status,200);
  const blocked=await api(h,h.admin,`/api/submissions/${cancelled.id}/devices`,{method:"POST",body:{label:"Cancelled identity",serialNumber:""}});assert.ok([403,409].includes(blocked.status),blocked.text);
});

test("device identification does not load the event timeline or evidence",async t=>{
  const h=await collectFixture(t);
  await event(h,h.item,h.collector);
  const reads=[];
  h.DB.afterRead=sql=>{reads.push(sql);};
  await addDevice(h,h.item,h.collector);
  assert.ok(reads.length>0);
  assert.ok(reads.every(sql=>!/(?:FROM|JOIN)\s+(?:lifecycle_events|trace_evidence|audit_logs)\b/i.test(sql)));
});

test("operator device identification rechecks the selected assignment when saving",async t=>{
  const h=await collectFixture(t);
  let revoked=false;
  h.DB.afterRead=sql=>{
    if(!revoked && sql.includes("a.status AS assignmentStatus")){
      h.DB.sqlite.prepare("UPDATE centers SET status='rejected' WHERE id=?").run(h.collection.id);
      revoked=true;
    }
  };
  const result=await api(h,h.collector,`/api/submissions/${h.item.id}/devices`,{method:"POST",body:{label:"Device awaiting identification"}});
  assert.equal(revoked,true);
  assert.equal(result.status,409,result.text);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM tracked_devices WHERE submission_id=?").get(h.item.id).n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE entity_id=? AND action='trace.device-created'").get(h.item.id).n,0);
});

test("manual lifecycle records enforce operator stage, acceptance and recorded state",async t=>{
  const h=harness(t),collector=actor("collector"),recycler=actor("recycler"),collection=await approvedCenter(h,collector),recycling=await approvedCenter(h,recycler,"recycling"),item=await createSubmission(h),pickup=await assign(h,item,collection);
  const request=(identity,kind)=>api(h,identity,`/api/submissions/${item.id}/events`,{method:"POST",body:{kind,note:"PRIVATE inspection finding",occurredAt:new Date().toISOString()}});
  assert.equal((await request(h.alice,"transport")).status,403);
  assert.ok([403,409].includes((await request(collector,"transport")).status));
  assert.equal((await request(h.admin,"inspection")).status,409);
  await advance(h,collector,pickup,"accept");await event(h,item,collector,"transport");
  assert.ok([403,409].includes((await request(collector,"inspection")).status));
  await advance(h,collector,pickup,"collect");
  const treatment=await assign(h,item,recycling,"recycling");
  assert.ok([403,409].includes((await request(recycler,"received")).status));
  await advance(h,recycler,treatment,"accept");await event(h,item,recycler,"received");
  const recyclingTrace=await trace(h,item,recycler);
  assert.deepEqual(recyclingTrace.permissions.allowedEventKinds,["received","inspection","decision"]);
  assert.deepEqual(recyclingTrace.facilities.find(row=>row.id===recycling.id).allowedEventKinds,recyclingTrace.permissions.allowedEventKinds);
  await advance(h,recycler,treatment,"start-processing");await event(h,item,recycler,"inspection");await event(h,item,recycler,"decision");
  assert.equal((await request(recycler,"destination")).status,409);
  const processed=await api(h,recycler,"/api/processing",{method:"POST",body:{assignmentId:treatment.id,measuredWeightKg:5,reusedUnits:0,refurbishedUnits:0,reusedKg:0,refurbishedKg:0,recycledKg:4,disposedKg:1,note:"Recorded weighed treatment outcome"}});assert.equal(processed.status,201,processed.text);
  await event(h,item,recycler,"destination");
  assert.deepEqual((await trace(h,item,recycler)).permissions.allowedEventKinds,["destination"]);
  const detail=await trace(h,item);for(const kind of ["transport","received","inspection","decision","destination"])assert.ok(detail.events.some(row=>row.kind===kind));
  assert.ok(detail.events.filter(row=>row.provenance==="recorded").every(row=>row.actorName&&row.recordedAt));
});

test("lifecycle validation rejects foreign devices/facilities and impossible recorded times",async t=>{
  const h=await collectFixture(t),other=await createSubmission(h),foreignDevice=await addDevice(h,other),foreignOwner=actor("othercollector"),foreignCenter=await approvedCenter(h,foreignOwner);
  const body={kind:"transport",note:"A valid recorded note",occurredAt:new Date().toISOString()};
  const bad=[{kind:"automatically-safe"},{occurredAt:"not-a-date"},{occurredAt:new Date(Date.parse(h.item.createdAt)-1000).toISOString()},{occurredAt:new Date(Date.now()+300000).toISOString()},{note:"x".repeat(4001)},{deviceId:foreignDevice.id},{facilityId:foreignCenter.id}];
  for(const changes of bad){const response=await api(h,h.collector,`/api/submissions/${h.item.id}/events`,{method:"POST",body:{...body,...changes}});assert.ok([403,404,422].includes(response.status),response.text);assert.ok(!/SQLITE_|stack trace/.test(response.text));}
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM lifecycle_events WHERE submission_id=?").get(h.item.id).n,0);
});

test("processing evidence validates type, signature, size and slots and stays private",async t=>{
  const h=await collectFixture(t),record=await event(h,h.item,h.collector);
  for(const [body,mime,code] of [[new TextEncoder().encode("<script>bad</script>"),"image/png",422],[png(),"image/svg+xml",415],[new Uint8Array(5*1024*1024+1),"image/png",413]]){
    const denied=await upload(h,h.collector,record,body,mime);assert.equal(denied.status,code,denied.text);
  }
  const ownerUpload=await upload(h,h.alice,record);assert.equal(ownerUpload.status,403,ownerUpload.text);
  let first;
  for(let i=0;i<5;i++){const result=await upload(h,h.collector,record);assert.equal(result.status,201,result.text);first??=result.json.data;}
  const sixth=await upload(h,h.collector,record);assert.equal(sixth.status,409,sixth.text);assert.equal(h.BUCKET.objects.size,5);
  assert.equal((await trace(h,h.item,h.collector)).events.find(row=>row.id===record.id).canAddEvidence,false);
  for(const identity of [h.alice,h.collector,h.admin]){const result=await api(h,identity,first.url);assert.equal(result.status,200,result.text);assert.equal(result.headers.get("content-type"),"image/png");assert.equal(result.headers.get("x-content-type-options"),"nosniff");assert.match(result.headers.get("cache-control"),/no-store/);}
  await share(h,h.item,true);
  for(const identity of [null,h.bob])assert.ok([401,404].includes((await api(h,identity,first.url)).status));
  const detail=await trace(h,h.item);assert.equal(detail.events.find(row=>row.id===record.id).evidence.length,5);
});

test("anonymous evidence uploads require sign-in before event lookup",async t=>{
  const h=await collectFixture(t),record=await event(h,h.item,h.collector),reads=[];
  h.DB.afterRead=sql=>{reads.push(sql);};
  for(const id of [record.id,crypto.randomUUID()]){
    const result=await upload(h,null,{id});
    assert.equal(result.status,401,result.text);
  }
  assert.ok(reads.every(sql=>!/\blifecycle_events\b/i.test(sql)));
  assert.equal(h.BUCKET.objects.size,0);
});

test("private timelines calculate facility permission once for the whole page",async t=>{
  const h=await collectFixture(t);
  const first=await event(h,h.item,h.collector);
  async function measuredTrace(){
    let reads=0;
    h.DB.afterRead=()=>{reads++;};
    try{return {detail:await trace(h,h.item,h.collector),reads};}
    finally{h.DB.afterRead=undefined;}
  }
  const initial=await measuredTrace();
  assert.deepEqual(initial.detail.permissions.allowedEventKinds,["transport"]);
  assert.deepEqual(initial.detail.facilities.find(row=>row.id===h.collection.id).allowedEventKinds,["transport"]);
  for(let index=0;index<6;index++)await event(h,h.item,h.collector);
  const otherAuthor=await event(h,h.item,h.admin,"transport",{facilityId:h.collection.id});
  const longer=await measuredTrace();
  assert.equal(longer.reads,initial.reads);
  assert.equal(longer.detail.events.find(row=>row.id===first.id).canAddEvidence,true);
  assert.equal(longer.detail.events.find(row=>row.id===otherAuthor.id).canAddEvidence,false);
  assert.deepEqual((await trace(h,h.item,h.alice)).permissions.allowedEventKinds,[]);
});

test("rejected operator access to trace and evidence is revoked while owner/admin history remains",async t=>{
  const h=await collectFixture(t),record=await event(h,h.item,h.collector),saved=await upload(h,h.collector,record);assert.equal(saved.status,201,saved.text);
  const before=await trace(h,h.item,h.collector);assert.equal(before.scope,"private");
  const cancel=await api(h,h.alice,`/api/submissions/${h.item.id}`,{method:"PATCH",body:{action:"cancel"}});assert.equal(cancel.status,200,cancel.text);
  assert.equal((await api(h,h.collector,tracePath(h.item))).status,404);
  assert.equal((await api(h,h.collector,`/api/track/${before.batch.publicToken}`)).status,404);
  assert.equal((await api(h,h.collector,saved.json.data.url)).status,404);
  const deniedUpload=await upload(h,h.collector,record);assert.ok([403,404].includes(deniedUpload.status),deniedUpload.text);
  for(const identity of [h.alice,h.admin]){assert.equal((await api(h,identity,saved.json.data.url)).status,200);assert.ok((await trace(h,h.item,identity)).events.some(row=>row.id===record.id));}
});

test("evidence upload racing access revocation is discarded atomically",async t=>{
  const h=await collectFixture(t),record=await event(h,h.item,h.collector);
  h.BUCKET.afterPut=async()=>{
    const cancelled=await api(h,h.alice,`/api/submissions/${h.item.id}`,{method:"PATCH",body:{action:"cancel"}});assert.equal(cancelled.status,200,cancelled.text);
  };
  const result=await upload(h,h.collector,record);assert.ok([403,404,409].includes(result.status),result.text);
  assert.equal(h.BUCKET.objects.size,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM trace_evidence WHERE event_id=?").get(record.id).n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='trace.evidence-added'").get().n,0);
});

test("lifecycle event creation rechecks assignment authority after a competing cancellation",{timeout:3000},async t=>{
  const h=await collectFixture(t);
  let reachedRead,releaseRead;
  const reached=new Promise(resolveRead=>{reachedRead=resolveRead;});
  const released=new Promise(resolveRead=>{releaseRead=resolveRead;});
  let paused=false;
  h.DB.afterRead=async(sql,_values,rows)=>{
    if(!paused&&/SELECT DISTINCT c.id,c.name,a.stage,a.status AS assignmentStatus/.test(sql)){
      assert.equal(rows.length,1);paused=true;reachedRead();await released;
    }
  };
  const pending=api(h,h.collector,`/api/submissions/${h.item.id}/events`,{method:"POST",body:{kind:"transport",note:"Stale authority must not record this",occurredAt:new Date().toISOString()}});
  await reached;
  const cancelled=await api(h,h.alice,`/api/submissions/${h.item.id}`,{method:"PATCH",body:{action:"cancel"}});
  releaseRead();
  const blocked=await pending;
  assert.equal(cancelled.status,200,cancelled.text);assert.equal(blocked.status,409,blocked.text);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM lifecycle_events WHERE submission_id=?").get(h.item.id).n,0);
  assert.equal(h.DB.sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE entity_id=? AND action='trace.event-recorded'").get(h.item.id).n,0);
});

test("timeline pagination is stable, bounded, and filters individual devices within a batch",async t=>{
  const h=await collectFixture(t),a=await addDevice(h,h.item,h.alice,{label:"Device A",serialNumber:"A"}),b=await addDevice(h,h.item,h.alice,{label:"Device B",serialNumber:"B"});
  await event(h,h.item,h.collector,"transport",{deviceId:a.id});await event(h,h.item,h.collector,"transport",{deviceId:b.id});
  for(let i=0;i<3;i++)await event(h,h.item,h.collector,"transport");
  const first=await trace(h,h.item,h.alice,"?page=1&limit=2"),second=await trace(h,h.item,h.alice,"?page=2&limit=2"),again=await trace(h,h.item,h.alice,"?page=1&limit=2");
  assert.equal(first.events.length,2);assert.equal(second.events.length,2);assert.ok(first.eventPage.total>=5);assert.equal(first.eventPage.limit,2);assert.equal(first.eventPage.page,1);assert.equal(second.eventPage.page,2);
  assert.deepEqual(first.events.map(row=>row.id),again.events.map(row=>row.id));assert.ok(second.events.every(row=>!first.events.some(previous=>previous.id===row.id)));
  const selected=await api(h,h.alice,`/api/track/${a.publicToken}`);assert.equal(selected.status,200,selected.text);assert.ok(selected.json.data.events.every(row=>row.deviceId===null||row.deviceId===a.id));
  await share(h,h.item,true);
  const publicPage=await api(h,null,`/api/track/${first.batch.publicToken}?page=1&limit=2`);assert.equal(publicPage.status,200,publicPage.text);assert.equal(publicPage.json.data.events.length,2);assert.equal(publicPage.json.data.eventPage.limit,2);
  for(const query of ["?page=1.5","?limit=1.5"]){const invalid=await api(h,h.alice,tracePath(h.item)+query);assert.equal(invalid.status,422,invalid.text);}
});

test("invalid or unknown tracking tokens reveal no private information",async t=>{
  const h=harness(t);await createSubmission(h);
  for(const token of ["guessable-id","0".repeat(64),"A".repeat(64),"x".repeat(1000)]){
    const response=await api(h,null,`/api/track/${token}`);assert.equal(response.status,404,response.text);assert.ok(!response.text.includes("PRIVATE"));assert.ok(!/SQLITE_|stack trace/i.test(response.text));
  }
});
