import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFile,readdir,stat,writeFile} from "node:fs/promises";
import {join,resolve,dirname} from "node:path";
import {createHash} from "node:crypto";

const args=process.argv.slice(2);
const option=name=>{const index=args.indexOf(name);return index<0?undefined:args[index+1];};
const root=resolve(option("--root")??"");
if(!option("--root"))throw new Error("Pass --root pointing to a disposable extraction of EcoCircuit-Portable.");
const report={startedAt:new Date().toISOString(),root,checks:[],physicalSecondComputer:false,networkAdapterDisabled:false};
const node=join(root,"runtime","node","node.exe"),cli=join(root,"runtime","cli.mjs");
const env={};for(const key of ["SystemRoot","WINDIR","TEMP","TMP","COMSPEC","PATHEXT"]){if(process.env[key])env[key]=process.env[key];}
env.PATH=dirname(node);env.NO_COLOR="1";
async function command(...values){
  return await new Promise((resolveCommand,reject)=>{
    const child=spawn(node,[cli,...values,"--root",root],{cwd:dirname(root),env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
    let output="";child.stdout.on("data",data=>{output+=data;});child.stderr.on("data",data=>{output+=data;});
    const timer=setTimeout(()=>{child.kill();reject(new Error(`CLI ${values[0]} exceeded 60 seconds: ${output.slice(-1000)}`));},60000);
    child.once("error",error=>{clearTimeout(timer);reject(error);});child.once("exit",code=>{clearTimeout(timer);if(code!==0)reject(new Error(`CLI ${values[0]} failed (${code}): ${output.slice(-1500)}`));else resolveCommand(output);});
  });
}
const check=(name,details={})=>{report.checks.push({name,passed:true,...details});console.log("PASS",name);};
async function treeDigest(directory){const hash=createHash("sha256");async function visit(path){for(const entry of (await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){hash.update(entry.name);const child=join(path,entry.name);if(entry.isDirectory())await visit(child);else hash.update(await readFile(child));}}await visit(directory);return hash.digest("hex");}
let url,cookie="",running=false,serverChild;
async function start(){
  serverChild=spawn(node,[cli,"start","--port","0","--no-browser","--root",root],{cwd:dirname(root),env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
  running=true;let output="",spawnError;serverChild.stdout.on("data",data=>{output+=data;});serverChild.stderr.on("data",data=>{output+=data;});serverChild.on("error",error=>{spawnError=error;});
  for(let count=0;count<300;count++){
    if(spawnError)throw spawnError;if(serverChild.exitCode!==null)throw new Error(`Portable start exited ${serverChild.exitCode}: ${output.slice(-2000)}`);
    try{const state=JSON.parse(await readFile(join(root,"data","run-state.json"),"utf8"));if(state.pid===serverChild.pid){url=`http://127.0.0.1:${state.port}`;assert.equal(state.url,url);const health=await fetch(url+"/__ecocircuit/health",{signal:AbortSignal.timeout(500)}).then(result=>result.json());assert.equal(health.appId,"ecocircuit");return health;}}catch{}
    await new Promise(done=>setTimeout(done,100));
  }
  throw new Error(`Portable start did not become ready: ${output.slice(-2000)}`);
}
async function stop(){await command("stop");for(let count=0;count<40;count++){try{await fetch(url+"/__ecocircuit/health",{signal:AbortSignal.timeout(300)});await new Promise(done=>setTimeout(done,100));}catch{running=false;return;}}throw new Error("Server still answered after Stop.");}
async function raw(path,{method="GET",body,authenticated=true,headers={}}={}){return await fetch(url+path,{method,headers:{...(authenticated&&cookie?{Cookie:cookie}:{}),...(method!=="GET"?{Origin:url}:{}),...(body!==undefined&&!(body instanceof Uint8Array)?{"Content-Type":"application/json"}:{}),...headers},...(body===undefined?{}:{body:body instanceof Uint8Array?body:JSON.stringify(body)}),redirect:"manual",signal:AbortSignal.timeout(15000)});}
async function api(path,options={},status=200){const response=await raw("/api"+path,options);const payload=await response.json();assert.equal(response.status,status,`${options.method??"GET"} ${path}: ${JSON.stringify(payload)}`);return payload.data;}
async function login(){const response=await raw("/signin-with-chatgpt?return_to=%2Fdashboard",{authenticated:false});assert.equal(response.status,303);cookie=response.headers.get("set-cookie")?.split(";")[0];assert.ok(cookie);assert.equal((await api("/me")).user.role,"admin");}
try{
  await stat(node);await stat(cli);
  assert.equal((await readdir(root)).includes("node_modules"),false);
  assert.equal((await readdir(root)).includes(".dev.vars"),false);
  const health=await start();assert.equal(health.dataset,"live");
  check("Bundled runtime starts from relocated folder without global Node or development environment");
  const me=await api("/me",{authenticated:false});assert.equal(me.user,null);assert.equal(me.runtime.mode,"portable");
  assert.equal((await raw("/api/admin",{authenticated:false,headers:{"oai-authenticated-user-id":"portable_admin","oai-authenticated-user-email":"admin@ecocircuit.local"}})).status,401);
  assert.equal((await raw("/signin-with-chatgpt",{authenticated:false,headers:{Origin:"https://untrusted.invalid"}})).status,403);
  check("Anonymous access, forged identity headers and cross-origin sign-in are rejected");
  const htmlResponse=await raw("/",{authenticated:false});assert.equal(htmlResponse.status,200);const html=await htmlResponse.text();assert.match(html,/One connected journey/);
  const assets=[...new Set([...html.matchAll(/(?:src|href)="(\/[^"<>]+\.(?:js|css)(?:\?[^"<>]*)?)"/g)].map(match=>match[1]))];assert.ok(assets.length>=2);
  for(const asset of assets){const response=await raw(asset,{authenticated:false});assert.equal(response.status,200,asset);assert.ok((await response.arrayBuffer()).byteLength>0);}
  check("Home SSR, interactive ecosystem markup, JavaScript and CSS assets are served locally",{assets:assets.length});
  for(const route of ["/dashboard","/submissions","/centers","/impact","/learn","/operations","/admin","/settings"]){assert.equal((await raw(route,{authenticated:false})).status,200,route);}
  check("All nine application routes are available locally");
  await login();assert.equal((await api("/dashboard")).metrics.submitted,0);
  await api("/me",{method:"PATCH",body:{name:"Portable verification",phone:"",district:"Dhaka"}});
  const draft={title:"SIMULATED release verification device",category:"phones",condition:"repairable",quantity:1,estimatedWeightKg:1,description:"Synthetic acceptance record in a disposable extracted release.",method:"pickup",district:"Dhaka",address:"SIMULATED acceptance location"};
  await api("/submissions",{method:"POST",body:{...draft,estimatedWeightKg:0}},422);
  const submission=await api("/submissions",{method:"POST",body:draft},201);
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhVQAAAAASUVORK5CYII=","base64");
  await api(`/submissions/${submission.id}/images`,{method:"POST",body:png,headers:{"Content-Type":"image/png"}},201);
  let detail=await api(`/submissions/${submission.id}`);assert.equal(detail.images.length,1);const imagePath=detail.images[0].url??`/api/images/${detail.images[0].id}`;
  assert.deepEqual(Buffer.from(await (await raw(imagePath)).arrayBuffer()),png);assert.equal((await raw(imagePath,{authenticated:false})).status,401);
  check("Submission validation and private local photo upload/retrieval work");
  const facilities=[];
  for(const kind of ["collection","recycling"]){const center=await api("/centers",{method:"POST",body:{name:`SIMULATED ${kind} QA facility`,kind,district:"Dhaka",address:"SIMULATED acceptance facility",phone:"+8801000000000",email:"qa@example.invalid",hours:"By arrangement",categories:["phones"],capacityKg:10}},201);await api(`/admin/centers/${center.id}`,{method:"PATCH",body:{status:"approved"}});facilities.push(center);}
  for(const [index,stage]of ["collection","recycling"].entries()){
    const assignment=await api("/assignments",{method:"POST",body:{submissionId:submission.id,centerId:facilities[index].id,stage,note:"SIMULATED release acceptance"}},201);
    await api(`/assignments/${assignment.id}`,{method:"PATCH",body:{action:"accept"}});
    await api(`/assignments/${assignment.id}`,{method:"PATCH",body:{action:index===0?"collect":"start-processing"}});
    if(index===1){const outcome={assignmentId:assignment.id,measuredWeightKg:1,reusedUnits:0,refurbishedUnits:0,reusedKg:0,refurbishedKg:0,recycledKg:.8,disposedKg:.2,note:"SIMULATED weighed acceptance outcome"};await api("/processing",{method:"POST",body:{...outcome,disposedKg:0}},422);await api("/processing",{method:"POST",body:outcome},201);}
  }
  detail=await api(`/submissions/${submission.id}`);assert.equal(detail.submission.status,"completed");assert.equal(detail.processing.recycledKg,.8);
  const impact=await api("/impact");assert.equal(impact.metrics.processedKg,1);assert.equal(impact.metrics.completed,1);
  check("Facility approval, assignment acceptance, collection and balanced processing complete with measured analytics");
  await api("/admin/categories",{method:"POST",body:{id:"release-qa",name:"SIMULATED QA category",enabled:true}},201);
  const article={slug:"release-qa-guide",title:"SIMULATED offline QA guide",category:"Release verification",excerpt:"Synthetic article used only in this disposable extraction.",readMinutes:2,body:["This is a simulated guide created by the release acceptance script."],sources:[{label:"Reference link (internet optional)",url:"https://example.com/reference"}],published:false};
  const created=await api("/admin/articles",{method:"POST",body:article},201);
  assert.ok(!(await api("/articles",{authenticated:false})).some(item=>item.id===created.id));
  await api(`/admin/articles/${created.id}`,{method:"PATCH",body:{...article,published:true}});
  assert.ok((await api("/articles",{authenticated:false})).some(item=>item.id===created.id));
  assert.equal((await raw("/api/research/export")).status,200);await api("/notifications",{method:"PATCH",body:{}});
  check("Taxonomy, draft/publish editorial controls, notifications and research CSV operate locally");
  await stop();check("Stop shuts down only this runtime and retains data");
  await start();assert.equal((await api("/me")).user.name,"Portable verification");detail=await api(`/submissions/${submission.id}`);assert.equal(detail.submission.status,"completed");assert.equal(detail.images.length,1);assert.deepEqual(Buffer.from(await (await raw(imagePath)).arrayBuffer()),png);assert.equal((await api("/dashboard")).metrics.processedKg,1);
  check("Database, profile, processing records, images and local session survive restart");
  await raw("/signout-with-chatgpt");assert.equal((await api("/me")).user,null);await stop();
  check("Sign-out revokes the session");
  const backupOutput=await command("backup","--dataset","live"),backup=backupOutput.match(/^BACKUP (.+)$/m)?.[1]?.trim();assert.ok(backup);
  await start();await login();await api("/submissions",{method:"POST",body:{...draft,title:"SIMULATED post-backup record"}},201);await stop();
  const originalDigest=await treeDigest(join(root,"data","live"));
  await assert.rejects(()=>command("restore","--backup",backup),/target dataset is not empty/);
  await command("restore","--backup",backup,"--as-new","--switch");assert.equal(await treeDigest(join(root,"data","live")),originalDigest);
  await start();await login();assert.equal((await api("/submissions")).total,1);assert.equal((await api(`/submissions/${submission.id}`)).images.length,1);await stop();
  check("Checksummed backup and additive restore preserve original data and restore records/photos");
  await command("init-demo");await command("init-demo");await command("mode","demo");const demoHealth=await start();assert.equal(demoHealth.dataset,"demo");await login();
  assert.equal((await api("/me")).runtime.dataset,"demo");const demo=await api("/dashboard");assert.equal(demo.metrics.submitted,5);assert.equal(demo.metrics.completed,1);assert.ok(Math.abs(demo.metrics.processedKg-4.8)<.0001);
  await api("/submissions",{method:"POST",body:{...draft,title:"SIMULATED preserved demo addition"}},201);await stop();await command("init-demo");await start();await login();assert.equal((await api("/submissions")).total,6);await stop();
  await command("mode","live");await start();await login();assert.equal((await api("/dashboard")).metrics.submitted,1);assert.equal((await api("/dashboard")).metrics.processedKg,1);await stop();
  check("Explicit demo initialization, restart persistence and dataset switching never reset or mix live records");
  report.passed=true;report.completedAt=new Date().toISOString();
}catch(error){report.passed=false;report.error=error.stack;console.error(error);process.exitCode=1;}
finally{if(running)await stop().catch(error=>{report.shutdownError=error.message;serverChild?.kill();process.exitCode=1;});await writeFile(option("--report")??join(dirname(root),"portable-acceptance.json"),JSON.stringify(report,null,2)+"\n");}
