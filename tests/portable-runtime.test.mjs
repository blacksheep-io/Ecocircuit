import assert from "node:assert/strict";
import {test} from "node:test";
import {mkdir,mkdtemp,writeFile,readFile,readdir,copyFile,appendFile,stat} from "node:fs/promises";
import {spawn} from "node:child_process";
import {createHash,randomBytes} from "node:crypto";
import {createServer,request as httpRequest} from "node:http";
import {createRequire} from "node:module";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {startPortable,stopPortable,portableStatus} from "../tools/portable/server.mjs";
import {applyMigrations} from "../tools/portable/migrations.mjs";
import {acquireOperationLock,recoverOperationLock} from "../tools/portable/locks.mjs";
import {backupDataset,restoreDataset,selectDataset,selectionFor} from "../tools/portable/datasets.mjs";
import {initializeDemo} from "../tools/portable/demo.mjs";
import {readJson,writeJson,APP_ID,VERSION} from "../tools/portable/common.mjs";
import {configureOwner,readOwner} from "../tools/portable/owner.mjs";

const repository=resolve(dirname(fileURLToPath(import.meta.url)),".."),appRoot=join(repository,"platform"),temporary=join(repository,"tmp");
const migrationNames=(await readdir(join(appRoot,"drizzle"))).filter(name=>name.endsWith(".sql")).sort();
const migrationCount=migrationNames.length;
const credentials={email:`owner-${randomBytes(8).toString("hex")}@example.invalid`,password:randomBytes(32).toString("base64url")};
async function fixture(configured=true){await mkdir(temporary,{recursive:true});const root=await mkdtemp(join(temporary,"portable-test-"));if(configured)await configureOwner(root,credentials.email,credentials.password);return root;}
async function start(root,options={}){return startPortable({root,appRoot,port:0,...options});}
function signIn(runtime,values=credentials,returnTo="/dashboard",origin=runtime.url){
  return fetch(runtime.url+"/signin-with-chatgpt?return_to="+encodeURIComponent(returnTo),{method:"POST",headers:{Origin:origin},body:new URLSearchParams(values),redirect:"manual"});
}
async function login(runtime,values=credentials){const response=await signIn(runtime,values);assert.equal(response.status,303);const setCookie=response.headers.get("set-cookie");assert.match(setCookie,/HttpOnly/);assert.match(setCookie,/SameSite=Strict/);return setCookie.split(";")[0];}
async function api(runtime,path,{cookie,method="GET",body,headers={}}={}){
  const outgoing={...headers,...(cookie?{Cookie:cookie}:{}),...(method!=="GET"?{Origin:runtime.url}:{})};
  let payload=body;if(body!==undefined&&!(body instanceof Uint8Array)){outgoing["Content-Type"]="application/json";payload=JSON.stringify(body);}
  const response=await fetch(runtime.url+path,{method,headers:outgoing,body:payload,redirect:"manual",signal:AbortSignal.timeout(10000)}),text=await response.text();let json;try{json=JSON.parse(text);}catch{json={raw:text};}return {status:response.status,headers:response.headers,json,text};
}
async function success(runtime,path,options={},status=200){const result=await api(runtime,path,options);assert.equal(result.status,status,result.text);return result.json.data;}
const submission=(changes={})=>({title:"[SIMULATED TEST] Home laptop",category:"computers",condition:"repairable",quantity:2,estimatedWeightKg:5,description:"[SIMULATED TEST] Isolated integration fixture.",method:"pickup",district:"Dhaka",address:"[SIMULATED TEST] No actual pickup address",...changes});

test("portable serves the exact built application/assets and constrains local identity, Host, and Origin",{timeout:30000},async()=>{
  const root=await fixture(),runtime=await start(root);
  try{
    assert.deepEqual(await (await fetch(runtime.url+"/__ecocircuit/health")).json(),{appId:APP_ID,version:VERSION,dataset:"live"});
    const guest=await success(runtime,"/api/me");assert.equal(guest.user,null);assert.deepEqual(guest.runtime,{mode:"portable",dataset:"live",version:VERSION});
    const spoofed=await success(runtime,"/api/me",{headers:{"oai-authenticated-user-id":"attacker","oai-authenticated-user-email":credentials.email,"OAI-Sites-Authorization":"Bearer forged","Authorization":"Bearer forged","x-ecocircuit-internal":"forged"}});assert.equal(spoofed.user,null);
    const page=await fetch(runtime.url+"/");assert.equal(page.status,200);const html=await page.text();assert.match(html,/EcoCircuit/);const asset=html.match(/<script[^>]+src="([^"]+\.js)"/);assert.ok(asset,"SSR page references its actual client bundle");assert.equal((await fetch(runtime.url+asset[1])).status,200);assert.equal((await fetch(runtime.url+"/favicon.svg")).status,200);
    const wrongHost=await new Promise((resolveResponse,reject)=>{const request=httpRequest(runtime.url+"/__ecocircuit/health",{headers:{Host:"attacker.invalid"}},response=>{response.resume();response.on("end",()=>resolveResponse(response.statusCode));});request.on("error",reject);request.end();});assert.equal(wrongHost,403);
    const crossSite=await fetch(runtime.url+"/signin-with-chatgpt",{headers:{"Sec-Fetch-Site":"cross-site"},redirect:"manual"});assert.equal(crossSite.status,403);
    const form=await fetch(runtime.url+"/signin-with-chatgpt",{redirect:"manual"});assert.equal(form.status,200);assert.match(await form.text(),/Owner sign-in/);assert.equal(form.headers.get("set-cookie"),null);
    assert.equal((await signIn(runtime,credentials,"/","https://attacker.invalid")).status,403);
    const rejected=await signIn(runtime,{...credentials,password:randomBytes(24).toString("hex")});assert.equal(rejected.status,401);assert.equal(rejected.headers.get("set-cookie"),null);
    assert.equal((await signIn(runtime,{...credentials,email:"another@example.invalid"})).status,401);
    const unsafeReturn=await signIn(runtime,credentials,"https://attacker.invalid/");assert.equal(unsafeReturn.headers.get("location"),"/");
    const cookie=await login(runtime),me=await success(runtime,"/api/me",{cookie,headers:{"oai-authenticated-user-id":"attacker"}});assert.equal(me.user.id,"portable_admin");assert.equal(me.user.role,"admin");assert.equal(me.user.email,credentials.email);
    const invalid=await fetch(runtime.url+"/api/submissions",{method:"POST",headers:{Cookie:cookie,Origin:"https://attacker.invalid","Content-Type":"application/json"},body:JSON.stringify(submission())});assert.equal(invalid.status,403);
    assert.equal((await success(runtime,"/api/dashboard",{cookie})).metrics.submitted,0);
  }finally{await runtime.close();}
});

test("actual API collection/processing, private images, sessions and records survive portable restarts",{timeout:30000},async()=>{
  const root=await fixture();let runtime=await start(root),cookie;
  const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=","base64"));
  try{
    assert.equal(runtime.migration.applied.length,migrationCount);cookie=await login(runtime);
    const item=await success(runtime,"/api/submissions",{cookie,method:"POST",body:submission()},201);
    const journey=await success(runtime,`/api/submissions/${item.id}/trace`,{cookie});
    const device=await success(runtime,`/api/submissions/${item.id}/devices`,{cookie,method:"POST",body:{label:"Synthetic intake unit",serialNumber:"TEST-PRIVATE-100"}},201);
    assert.equal(journey.batch.publicEnabled,false);
    assert.equal((await api(runtime,`/api/track/${device.publicToken}`)).status,404);
    const image=await success(runtime,`/api/submissions/${item.id}/images`,{cookie,method:"POST",headers:{"Content-Type":"image/png"},body:png},201);
    const facilities={};for(const kind of ["collection","recycling"]){const center=await success(runtime,"/api/centers",{cookie,method:"POST",body:{name:`[SIMULATED TEST] ${kind} facility`,kind,district:"Dhaka",address:"[SIMULATED TEST] Facility address",phone:"00000000000",email:"test@ecocircuit.local",hours:"[SIMULATED TEST] By appointment",categories:["computers"],capacityKg:100}},201);facilities[kind]=await success(runtime,`/api/admin/centers/${center.id}`,{cookie,method:"PATCH",body:{status:"approved"}});}
    const collection=await success(runtime,"/api/assignments",{cookie,method:"POST",body:{submissionId:item.id,centerId:facilities.collection.id,stage:"collection"}},201);
    for(const action of ["accept","collect"])await success(runtime,`/api/assignments/${collection.id}`,{cookie,method:"PATCH",body:{action}});
    const recycling=await success(runtime,"/api/assignments",{cookie,method:"POST",body:{submissionId:item.id,centerId:facilities.recycling.id,stage:"recycling"}},201);
    for(const action of ["accept","start-processing"])await success(runtime,`/api/assignments/${recycling.id}`,{cookie,method:"PATCH",body:{action}});
    const inspection=await success(runtime,`/api/submissions/${item.id}/events`,{cookie,method:"POST",body:{kind:"inspection",deviceId:device.id,facilityId:facilities.recycling.id,note:"Private synthetic inspection evidence."}},201);
    const evidence=await success(runtime,`/api/trace/events/${inspection.id}/evidence`,{cookie,method:"POST",headers:{"Content-Type":"image/png"},body:png},201);
    await success(runtime,`/api/submissions/${item.id}/trace`,{cookie,method:"PATCH",body:{publicEnabled:true}});
    const processing={assignmentId:recycling.id,measuredWeightKg:4,reusedUnits:1,refurbishedUnits:0,reusedKg:1.5,refurbishedKg:0,recycledKg:2,disposedKg:0.5,note:"[SIMULATED TEST] Balanced synthetic test weights"};
    const unbalanced=await api(runtime,"/api/processing",{cookie,method:"POST",body:{...processing,recycledKg:10}});assert.equal(unbalanced.status,422);
    await success(runtime,"/api/processing",{cookie,method:"POST",body:processing},201);
    let dashboard=await success(runtime,"/api/dashboard",{cookie});assert.equal(dashboard.metrics.completed,1);assert.equal(dashboard.metrics.processedKg,4);assert.equal(dashboard.metrics.recycledKg,2);
    assert.ok((await success(runtime,"/api/notifications",{cookie})).items.length);
    await assert.rejects(backupDataset({root}),/Stop EcoCircuit|active/);
    await runtime.close();runtime=await start(root);assert.equal(runtime.migration.applied.length,0);
    const deviceJourney=await success(runtime,`/api/track/${device.publicToken}`,{cookie});
    assert.equal(deviceJourney.selectedDeviceId,device.id);
    assert.equal(deviceJourney.batch.batchCode,journey.batch.batchCode);
    assert.equal(deviceJourney.events.find(row=>row.id===inspection.id).evidence[0].url,evidence.url);
    const publicJourney=await success(runtime,`/api/track/${device.publicToken}`);
    assert.equal(publicJourney.scope,"public");
    assert.ok(publicJourney.events.some(row=>row.kind==="inspection"));
    assert.doesNotMatch(JSON.stringify(publicJourney),/TEST-PRIVATE-100|Private synthetic inspection|api\/trace\/evidence/);
    const photo=await fetch(runtime.url+evidence.url,{headers:{Cookie:cookie}});
    assert.deepEqual(new Uint8Array(await photo.arrayBuffer()),png);
    assert.equal((await fetch(runtime.url+evidence.url)).status,401);
    assert.equal((await success(runtime,"/api/me",{cookie})).user.id,"portable_admin");
    dashboard=await success(runtime,"/api/dashboard",{cookie});assert.equal(dashboard.metrics.completed,1);assert.equal(dashboard.metrics.processedKg,4);
    assert.equal((await success(runtime,`/api/submissions/${item.id}`,{cookie})).submission.status,"completed");
    const restoredImage=await fetch(runtime.url+image.url,{headers:{Cookie:cookie}});assert.equal(restoredImage.status,200);assert.deepEqual(new Uint8Array(await restoredImage.arrayBuffer()),png);
    assert.equal((await fetch(runtime.url+image.url)).status,401);
    const logout=await fetch(runtime.url+"/signout-with-chatgpt?return_to=/",{headers:{Cookie:cookie},redirect:"manual"});assert.equal(logout.status,303);
    await runtime.close();runtime=await start(root);assert.equal((await success(runtime,"/api/me",{cookie})).user,null);
    assert.equal((await api(runtime,"/api/submissions",{cookie,method:"POST",body:submission()})).status,401);
  }finally{await runtime.close();}
});

test("native D1 migration ledger is once-only, checksummed, and transactional",{timeout:30000},async()=>{
  const root=await fixture(),migrations=join(root,"migrations");await mkdir(migrations);
  for(const name of migrationNames)await copyFile(join(appRoot,"drizzle",name),join(migrations,name));
  const require=createRequire(join(appRoot,"package.json")),{Miniflare}=await import(pathToFileURL(require.resolve("miniflare")).href),mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('test')}}",compatibilityDate:"2026-05-15",cf:false,d1Databases:{DB:"portable-ledger-test"},d1Persist:join(root,"d1"),host:"127.0.0.1",port:0});
  try{
    const db=await mf.getD1Database("DB");assert.equal((await applyMigrations(db,migrations)).applied.length,migrationCount);assert.equal((await applyMigrations(db,migrations)).applied.length,0);
    const historicalName=migrationNames[0],historicalFile=join(migrations,historicalName);
    const lf=(await readFile(historicalFile,"utf8")).replaceAll("\r\n","\n"),crlf=lf.replaceAll("\n","\r\n");
    await writeFile(historicalFile,crlf);
    assert.equal((await applyMigrations(db,migrations)).applied.length,0);
    const oldWindowsChecksum=createHash("sha256").update(crlf).digest("hex");
    await db.prepare("UPDATE __ecocircuit_portable_migrations SET checksum=? WHERE name=?").bind(oldWindowsChecksum,historicalName).run();
    await writeFile(historicalFile,lf);
    assert.equal((await applyMigrations(db,migrations)).applied.length,0);
    const failedIndex=Math.max(...migrationNames.map(name=>Number(name.split("_")[0])))+1;
    await writeFile(join(migrations,`${String(failedIndex).padStart(4,"0")}_failed_test.sql`),"CREATE TABLE portable_should_rollback (id INTEGER);\n--> statement-breakpoint\nINSERT INTO missing_table VALUES (1);\n");
    await assert.rejects(applyMigrations(db,migrations));
    assert.equal(await db.prepare("SELECT name FROM sqlite_master WHERE name='portable_should_rollback'").first(),null);
    assert.equal((await db.prepare("SELECT count(*) AS n FROM __ecocircuit_portable_migrations").first()).n,migrationCount);
    const original=(await readdir(migrations)).find(name=>name.startsWith("0000_"));await appendFile(join(migrations,original),"\n-- Tampered test copy, never the application source\n");
    await assert.rejects(applyMigrations(db,migrations),/integrity mismatch/);
  }finally{await mf.dispose();}
});

test("stopped backups restore additively with DB/R2/session integrity and demo remains isolated",{timeout:40000},async()=>{
  const root=await fixture();let runtime=await start(root),cookie,item,image;
  const png=Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=","base64"));
  try{
    cookie=await login(runtime);item=await success(runtime,"/api/submissions",{cookie,method:"POST",body:submission()},201);image=await success(runtime,`/api/submissions/${item.id}/images`,{cookie,method:"POST",body:png,headers:{"Content-Type":"image/png"}},201);
    await runtime.close();runtime=null;const backup=await backupDataset({root,dataset:"live"}),manifest=await readJson(join(backup.path,"backup.json"));assert.ok(manifest.files.some(file=>file.path==="session-key"));assert.ok(manifest.files.some(file=>file.path.startsWith("d1/")));assert.ok(manifest.files.some(file=>file.path.startsWith("r2/")));
    runtime=await start(root);await success(runtime,"/api/submissions",{cookie,method:"POST",body:submission({title:"[SIMULATED TEST] Later live request"})},201);assert.equal((await success(runtime,"/api/dashboard",{cookie})).metrics.submitted,2);await runtime.close();runtime=null;
    await assert.rejects(restoreDataset({root,backup:backup.path}),/target dataset is not empty/);
    const restored=await restoreDataset({root,backup:backup.path,asNew:true,switchToRestored:true});assert.match(restored.directory,/^restored-live-/);assert.equal((await stat(join(root,"data","live"))).isDirectory(),true);
    runtime=await start(root);assert.equal((await success(runtime,"/api/dashboard",{cookie})).metrics.submitted,1);assert.equal((await success(runtime,`/api/submissions/${item.id}`,{cookie})).submission.id,item.id);const copiedImage=await fetch(runtime.url+image.url,{headers:{Cookie:cookie}});assert.deepEqual(new Uint8Array(await copiedImage.arrayBuffer()),png);await runtime.close();runtime=null;
    await selectDataset({root,dataset:"live",directoryName:"live"});runtime=await start(root);assert.equal((await success(runtime,"/api/dashboard",{cookie})).metrics.submitted,2);await runtime.close();runtime=null;
    await assert.rejects(initializeDemo({root,appRoot,credentials:{...credentials,password:"incorrect"}}),/Owner sign-in failed/);
    const demo=await initializeDemo({root,appRoot,credentials});assert.equal(demo.submissions,5);assert.equal((await selectionFor(root)).active,"live");assert.equal((await initializeDemo({root,appRoot,credentials})).alreadyInitialized,true);
    await selectDataset({root,dataset:"demo"});runtime=await start(root);assert.equal(runtime.dataset,"demo");assert.equal((await success(runtime,"/api/me",{cookie})).user,null,"A live session cannot authenticate the separate demo dataset");const demoCookie=await login(runtime),dashboard=await success(runtime,"/api/dashboard",{cookie:demoCookie});assert.equal(dashboard.metrics.submitted,5);assert.equal(dashboard.metrics.completed,1);assert.equal(dashboard.metrics.processedKg,4.8);assert.ok((await success(runtime,"/api/submissions",{cookie:demoCookie})).items.every(value=>value.title.startsWith("[SIMULATED]")));await runtime.close();runtime=null;
    await selectDataset({root,dataset:"live"});runtime=await start(root);assert.equal((await success(runtime,"/api/dashboard",{cookie})).metrics.submitted,2,"Demo initialization did not alter live records");await runtime.close();runtime=null;
    await appendFile(join(backup.path,"snapshot","session-key"),"tampered");await assert.rejects(restoreDataset({root,backup:backup.path,asNew:true,switchToRestored:true}),/integrity check failed/);assert.equal((await selectionFor(root)).directories.live,"live");
  }finally{await runtime?.close();}
});

test("restoring a dataset on a fresh installation preserves requests and uses its independently configured owner", {timeout:30000},async()=>{
  const source=await fixture(),destination=await fixture(false);
  const recipient={email:`recipient-${randomBytes(8).toString("hex")}@example.invalid`,password:randomBytes(32).toString("hex")};
  let runtime=await start(source);
  try{
    const oldCookie=await login(runtime);
    const request=await success(runtime,"/api/submissions",{cookie:oldCookie,method:"POST",body:submission()},201);
    await runtime.close();
    const backup=await backupDataset({root:source,dataset:"live"});
    await configureOwner(destination,recipient.email,recipient.password);
    await restoreDataset({root:destination,backup:backup.path,asNew:true,switchToRestored:true});
    runtime=await start(destination);
    assert.equal((await success(runtime,"/api/me",{cookie:oldCookie})).user,null);
    assert.equal((await signIn(runtime,credentials)).status,401);
    const newCookie=await login(runtime,recipient),me=await success(runtime,"/api/me",{cookie:newCookie});
    assert.equal(me.user.email,recipient.email);assert.equal(me.user.role,"admin");assert.equal(me.user.id,request.userId);
    const recovered=await success(runtime,`/api/submissions/${request.id}`,{cookie:newCookie});
    assert.equal(recovered.submission.title,request.title);
  }finally{await runtime.close();}
});

test("operation locks exclude startup and data commands, serialize stale recovery, and clean failed metadata",{timeout:30000},async()=>{
  const root=await fixture(),operation=await acquireOperationLock(root);
  try{
    await assert.rejects(start(root),/operation is already in progress/);
    await assert.rejects(backupDataset({root}),/operation is already in progress/);
    await assert.rejects(selectDataset({root,dataset:"live"}),/operation is already in progress/);
    await assert.rejects(restoreDataset({root,backup:join(root,"missing")}),/operation is already in progress/);
    await assert.rejects(recoverOperationLock(root),/owner is active/);
    assert.equal((await readJson(operation.path)).instanceId,operation.instanceId);
  }finally{await operation.release();}
  await assert.rejects(acquireOperationLock(root,{writeMetadata:async handle=>{await handle.writeFile("{");throw new Error("Simulated metadata write failure");}}),/Simulated metadata write failure/);
  await assert.rejects(stat(join(root,"data","runtime-operation.lock")),error=>error.code==="ENOENT");
  await writeJson(join(root,"data","runtime-operation.lock"),{appId:APP_ID,pid:2147483647,instanceId:"interrupted-operation"});assert.equal((await recoverOperationLock(root)).recovered,true);
  await writeJson(join(root,"data","runtime.lock"),{appId:APP_ID,pid:2147483647,instanceId:"stale-runtime"});
  const attempts=await Promise.allSettled([start(root),start(root)]),runtimes=attempts.filter(value=>value.status==="fulfilled").map(value=>value.value);
  try{assert.equal(runtimes.length,1);assert.equal(attempts.filter(value=>value.status==="rejected").length,1);assert.equal((await portableStatus(root)).running,true);assert.notEqual((await readJson(join(root,"data","runtime.lock"))).instanceId,"stale-runtime");}finally{await Promise.all(runtimes.map(runtime=>runtime.close()));}
});

test("stale shutdown state never signals or shuts down an unrelated listener",{timeout:10000},async()=>{
  const root=await fixture(false);await mkdir(join(root,"data"));let matchingIdentity=false,shutdownCalls=0;
  const unrelated=createServer((request,response)=>{response.setHeader("Content-Type","application/json");if(request.url==="/__ecocircuit/health")response.end(JSON.stringify({appId:matchingIdentity?APP_ID:"another-application",version:VERSION,dataset:"live"}));else if(request.url==="/__ecocircuit/shutdown"){shutdownCalls++;response.statusCode=403;response.end(JSON.stringify({error:"Wrong token"}));}else response.end(JSON.stringify({alive:true}));});
  await new Promise(resolveListen=>unrelated.listen(0,"127.0.0.1",resolveListen));const port=unrelated.address().port;
  try{
    await writeJson(join(root,"data","run-state.json"),{appId:APP_ID,version:VERSION,dataset:"live",port,pid:process.pid,shutdownToken:"stale-token",instanceId:"old-owner"});
    assert.equal((await stopPortable(root)).stopped,false);assert.equal(shutdownCalls,0);assert.equal((await (await fetch(`http://127.0.0.1:${port}/alive`)).json()).alive,true);
    matchingIdentity=true;await assert.rejects(stopPortable(root),/Shutdown was refused/);assert.equal(shutdownCalls,1);assert.equal((await (await fetch(`http://127.0.0.1:${port}/alive`)).json()).alive,true);
  }finally{await new Promise(resolveClose=>unrelated.close(resolveClose));}
});

test("portable workerd outbound policy prevents requests reaching a local observer",{timeout:30000},async()=>{
  const root=await fixture(),fixtureApp=join(root,"app");let observed=0;
  const observer=createServer((_request,response)=>{observed++;response.end("unexpected outbound request");});await new Promise(resolveListen=>observer.listen(0,"127.0.0.1",resolveListen));
  await mkdir(join(fixtureApp,"dist","server"),{recursive:true});await mkdir(join(fixtureApp,"dist","client"),{recursive:true});await mkdir(join(fixtureApp,"drizzle"));
  for(const name of (await readdir(join(appRoot,"drizzle"))).filter(name=>name.endsWith(".sql")))await copyFile(join(appRoot,"drizzle",name),join(fixtureApp,"drizzle",name));
  const config=await readJson(join(appRoot,"dist","server","wrangler.json"));await writeJson(join(fixtureApp,"dist","server","wrangler.json"),config);
  await writeFile(join(fixtureApp,"dist","server","index.js"),`export default {async fetch(){try{await fetch('http://127.0.0.1:${observer.address().port}/probe');return new Response('unexpected outbound success');}catch{return new Response('outbound blocked');}}};`);
  // The source test fixture resolves the already-installed runtime without
  // adding an application dependency or copying any development state.
  await writeFile(join(fixtureApp,"package.json"),JSON.stringify({type:"module"}));
  const runtimeModule=createRequire(join(appRoot,"package.json")).resolve("miniflare");
  // Use a package alias directory only within the isolated fixture for Node's
  // standard module resolution; no production file is changed.
  await mkdir(join(fixtureApp,"node_modules","miniflare"),{recursive:true});await writeFile(join(fixtureApp,"node_modules","miniflare","package.json"),JSON.stringify({main:runtimeModule}));
  let runtime;
  try{runtime=await startPortable({root,appRoot:fixtureApp,port:0});const response=await fetch(runtime.url+"/probe");assert.equal(await response.text(),"outbound blocked");assert.equal(observed,0);}finally{await runtime?.close();await new Promise(resolveClose=>observer.close(resolveClose));}
});

test("portable CLI starts from another directory with empty PATH and stops only its owned runtime",{timeout:20000},async()=>{
  const root=await fixture(false),cli=join(repository,"tools","portable","cli.mjs"),environment={...process.env,PATH:""};
  const child=spawn(process.execPath,[cli,"start","--root",root,"--app-root",appRoot,"--port","0","--no-browser"],{cwd:root,env:environment,stdio:["pipe","pipe","pipe"],windowsHide:true});
  child.stdin.end([credentials.email,credentials.password,credentials.password,""].join("\n"));
  let output="";child.stdout.on("data",chunk=>{output+=chunk;});child.stderr.on("data",chunk=>{output+=chunk;});const exited=new Promise((resolveExit,reject)=>{child.once("error",reject);child.once("exit",code=>resolveExit(code));});
  async function command(name){return new Promise((resolveCommand,reject)=>{const process=spawn(child.spawnfile,[cli,name,"--root",root],{cwd:root,env:environment,stdio:["ignore","pipe","pipe"],windowsHide:true});let text="";process.stdout.on("data",chunk=>{text+=chunk;});process.stderr.on("data",chunk=>{text+=chunk;});process.once("error",reject);process.once("exit",code=>resolveCommand({code,text}));});}
  try{
    const deadline=Date.now()+10000;let status;
    while(Date.now()<deadline){status=await portableStatus(root);if(status.running)break;if(child.exitCode!==null)assert.fail(`CLI exited early: ${output}`);await new Promise(resolveWait=>setTimeout(resolveWait,50));}
    assert.equal(status?.running,true,output);assert.match(output,/READY http:\/\/127\.0\.0\.1:/);
    assert.equal(output.includes(credentials.password),false);
    assert.equal((await readOwner(root)).email,credentials.email);
    await login(status);
    const reported=await command("status");assert.equal(reported.code,0,reported.text);assert.match(reported.text,/RUNNING/);
    const stopped=await command("stop");assert.equal(stopped.code,0,stopped.text);assert.match(stopped.text,/stopped safely/);assert.equal(await exited,0);assert.equal((await portableStatus(root)).running,false);
  }finally{if(child.exitCode===null){await stopPortable(root).catch(()=>{});await exited;}}
});
