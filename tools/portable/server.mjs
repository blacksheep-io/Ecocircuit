import {createServer} from "node:http";
import {createRequire} from "node:module";
import {readFile,readdir,open,unlink} from "node:fs/promises";
import {resolve,join,dirname,relative} from "node:path";
import {pathToFileURL} from "node:url";
import {APP_ID,VERSION,DEFAULT_PORT,randomToken,readJson,writeJson,inside,datasetName,safeReturn,ensureDataset,assertSafePath,ensurePortableDataRoot} from "./common.mjs";
import {createSessionStore} from "./sessions.mjs";
import {OWNER_ID,readOwner,ownerAuthenticator,signInForm,signInPolicy} from "./owner.mjs";
import {applyMigrations} from "./migrations.mjs";
import {acquireOperationLock,validateOperationLock} from "./locks.mjs";

const BODY_LIMIT=6*1024*1024;
const SECURITY={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"};
function validPort(value){return Number.isInteger(value)&&value>=0&&value<=65535;}
function processAlive(pid){if(!Number.isInteger(pid)||pid<1)return false;try{process.kill(pid,0);return true;}catch(error){return error.code==="EPERM";}}
async function acquireLock(root,existingOperationLock){
  const data=await ensurePortableDataRoot(root),path=await assertSafePath(root,join(data,"runtime.lock")),instanceId=randomToken(),guard=existingOperationLock?await validateOperationLock(root,existingOperationLock):await acquireOperationLock(root);
  try{
    for(let attempt=0;attempt<2;attempt++){
      try{const handle=await open(path,"wx",0o600);try{await handle.writeFile(JSON.stringify({appId:APP_ID,pid:process.pid,instanceId,createdAt:new Date().toISOString()}));}finally{await handle.close();}return {path,instanceId};}
      catch(error){if(error.code!=="EEXIST")throw error;const prior=await readJson(path,null);if(!prior||prior.appId!==APP_ID||processAlive(prior.pid)){const result=new Error("A portable runtime lock already exists. Use status/stop; do not remove a lock belonging to a running process.");result.code="ALREADY_RUNNING";throw result;}const current=await readJson(path,null);if(current?.instanceId!==prior.instanceId)throw new Error("Runtime ownership changed during recovery. No lock was removed.");await unlink(path);}
    }
    throw new Error("Could not acquire the portable runtime lock.");
  }finally{if(!existingOperationLock)await guard.release();}
}
async function removeOwned(path,instanceId,root){path=await assertSafePath(root,path);const value=await readJson(path,null);if(value?.instanceId===instanceId)await unlink(path).catch(error=>{if(error.code!=="ENOENT")throw error;});}
async function loadMiniflare(appRoot){
  const local=createRequire(import.meta.url);let modulePath;
  try{modulePath=local.resolve("miniflare");}catch(error){if(error.code!=="MODULE_NOT_FOUND")throw error;try{modulePath=createRequire(join(appRoot,"package.json")).resolve("miniflare");}catch{throw new Error("The bundled Miniflare runtime is missing. This portable package does not install dependencies at startup.");}}
  return (await import(pathToFileURL(modulePath).href)).Miniflare;
}
async function compiledModules(directory){const modules=[];for(const entry of await readdir(directory,{withFileTypes:true})){const path=join(directory,entry.name);if(entry.isSymbolicLink())throw new Error("Compiled Worker modules must not contain symbolic links.");if(entry.isDirectory())modules.push(...await compiledModules(path));else if(/\.(?:m?js)$/.test(entry.name))modules.push({type:"ESModule",path});else if(entry.name.endsWith(".wasm"))modules.push({type:"CompiledWasm",path});}return modules;}
async function incomingBody(request,limit=BODY_LIMIT){let size=0;const chunks=[];for await(const chunk of request){size+=chunk.length;if(size>limit){const error=new Error("Request exceeds the portable gateway limit.");error.status=413;throw error;}chunks.push(chunk);}return Buffer.concat(chunks);}
function sendJson(response,status,data,headers={}){response.writeHead(status,{...SECURITY,"Content-Type":"application/json; charset=utf-8",...headers});response.end(JSON.stringify(data));}
function cleanHeaders(raw){const headers=new Headers();for(const [name,value]of Object.entries(raw)){const lower=name.toLowerCase();if(value===undefined||["connection","transfer-encoding","content-length","cookie","authorization","forwarded","oai-sites-authorization","host"].includes(lower)||lower.startsWith("oai-authenticated-user-")||lower.startsWith("x-forwarded-")||lower.startsWith("cf-access-")||lower.startsWith("x-ecocircuit-")||lower.startsWith("mf-")||lower.startsWith("x-mf-"))continue;headers.set(name,Array.isArray(value)?value.join(", "):value);}return headers;}
async function sendWebResponse(response,result){
  const headers={};for(const [key,value]of result.headers)if(!["connection","transfer-encoding","content-encoding","content-length"].includes(key.toLowerCase()))headers[key]=value;
  response.writeHead(result.status,headers);if(!result.body){response.end();return;}
  const reader=result.body.getReader();try{while(true){if(response.destroyed){await reader.cancel();break;}const {done,value}=await reader.read();if(done)break;if(!response.write(Buffer.from(value)))await new Promise(resolveDrain=>{const finish=()=>{response.off("drain",finish);response.off("close",finish);resolveDrain();};response.once("drain",finish);response.once("close",finish);});}}finally{response.end();}
}

/** Runs the unchanged compiled Worker behind a loopback-only transport boundary. */
export async function startPortable({root,appRoot,port=DEFAULT_PORT,dataset,allowDemoInitialization=false,operationLock,onStage=()=>{}}={}){
  if(Number(process.versions.node.split(".")[0])<24)throw new Error("EcoCircuit Portable requires its bundled Node.js 24 runtime.");
  if(!root)throw new Error("A portable root directory is required.");root=resolve(root);appRoot=resolve(appRoot??join(root,"app"));if(!validPort(port))throw new Error("Port must be an integer from 0 to 65535.");
  const serverDirectory=join(appRoot,"dist","server"),config=JSON.parse(await readFile(join(serverDirectory,"wrangler.json"),"utf8"));
  const entry=inside(serverDirectory,resolve(serverDirectory,config.main??"index.js")),assets=inside(join(appRoot,"dist"),resolve(serverDirectory,config.assets?.directory??"../client"));
  if(!config.d1_databases?.some(binding=>binding.binding==="DB")||!config.r2_buckets?.some(binding=>binding.binding==="BUCKET"))throw new Error("The compiled application must declare DB and BUCKET bindings.");
  root=dirname(await ensurePortableDataRoot(root));
  const startupGuard=operationLock?await validateOperationLock(root,operationLock):await acquireOperationLock(root);let lock,datasetDirectory,runStatePath;
  try{
    const selectionPath=await assertSafePath(root,join(root,"data","selection.json")),selection=await readJson(selectionPath,{active:"live",directories:{}});
    dataset=datasetName(dataset??selection.active??"live");datasetDirectory=selection.directories?.[dataset]??dataset;
    runStatePath=await assertSafePath(root,join(root,"data","run-state.json"));lock=await acquireLock(root,startupGuard);
  }finally{if(!operationLock)await startupGuard.release();}
  const shutdownToken=randomToken(),internalSecret=randomToken();
  let miniflare,httpServer,closePromise,resolveClosed;const closed=new Promise(resolveClose=>{resolveClosed=resolveClose;});
  async function close(){if(closePromise)return closePromise;closePromise=(async()=>{try{if(httpServer){const finished=new Promise(resolveClose=>httpServer.close(resolveClose));httpServer.closeIdleConnections?.();const deadline=setTimeout(()=>httpServer.closeAllConnections?.(),1000);deadline.unref();await finished;clearTimeout(deadline);}if(miniflare)await miniflare.dispose();}finally{await removeOwned(runStatePath,lock.instanceId,root);await removeOwned(lock.path,lock.instanceId,root);resolveClosed();}})();return closePromise;}
  try{
    const owner=await readOwner(root);
    if(!owner)throw new Error("Set up an installation owner in the local Start-EcoCircuit console first.");
    const authenticate=ownerAuthenticator(owner);
    const directory=await ensureDataset(root,dataset,{allowDemoInitialization,directoryName:datasetDirectory}),sessions=await createSessionStore(directory,{ownerVerifier:owner.verifier}),Miniflare=await loadMiniflare(appRoot);
    const relativeEntry="./"+relative(serverDirectory,entry).replaceAll("\\","/");
    // This transport guard imports the exact release Worker without rewriting
    // any artifact. It also rejects direct calls to Miniflare's private socket.
    const guard=`import worker from ${JSON.stringify(relativeEntry)};export default {fetch(request,env,ctx){if(request.headers.get('x-ecocircuit-internal')!==env.__PORTABLE_GATEWAY_SECRET)return new Response('Not found',{status:404});return worker.fetch(request,env,ctx);}};`;
    onStage("Applying startup migrations");
    miniflare=new Miniflare({modules:true,script:"export default {fetch(){return new Response('Startup migrations');}};",host:"127.0.0.1",port:0,cf:false,compatibilityDate:config.compatibility_date,d1Databases:{DB:"ecocircuit-portable-db"},d1Persist:join(directory,"d1")});
    await miniflare.ready;const db=await miniflare.getD1Database("DB"),migration=await applyMigrations(db,join(appRoot,"drizzle"));
    // Keep the stable subject's requests, role history and profile when an older
    // portable dataset is upgraded or restored into another installation.
    await db.prepare("UPDATE users SET email=? WHERE id=? AND email<>?").bind(owner.email,OWNER_ID,owner.email).run();
    await miniflare.dispose();miniflare=undefined;onStage("Migrations applied");
    onStage("Creating offline Worker runtime");
    const runtimeOptions={
      name:"ecocircuit-portable",modules:[{type:"ESModule",path:join(serverDirectory,"__portable_gateway__.mjs"),contents:guard},...await compiledModules(serverDirectory)],modulesRoot:serverDirectory,
      compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags??["nodejs_compat"],
      host:"127.0.0.1",port:0,cf:false,
      bindings:{ECOCIRCUIT_ADMIN_EMAIL:owner.email,__PORTABLE_GATEWAY_SECRET:internalSecret},
      d1Databases:{DB:"ecocircuit-portable-db"},r2Buckets:{BUCKET:"ecocircuit-portable-images"},
      d1Persist:join(directory,"d1"),r2Persist:join(directory,"r2"),
      outboundService:{network:{allow:[]}},
    };
    // The schema-only bootstrap is closed before loading the real release
    // Worker. Both use the same dataset's persistent D1 identity and files.
    miniflare=new Miniflare({...runtimeOptions,assets:{directory:assets,workerName:"ecocircuit-portable",routerConfig:{has_user_worker:true}}});
    await miniflare.ready;onStage("Worker and client assets ready");
    let actualPort;
    httpServer=createServer(async(request,response)=>{
      try{
        const host=String(request.headers.host??"").toLowerCase();if(![`127.0.0.1:${actualPort}`,`localhost:${actualPort}`].includes(host)){sendJson(response,403,{error:{code:"HOST",message:"Use the printed local EcoCircuit address."}});return;}
        if(!request.url?.startsWith("/")||request.url.startsWith("//")){sendJson(response,400,{error:{code:"URL",message:"Invalid local request."}});return;}
        const origin=`http://${host}`,url=new URL(request.url,origin),method=request.method??"GET";
        const mutable=!["GET","HEAD","OPTIONS"].includes(method),authPath=["/signin-with-chatgpt","/signout-with-chatgpt"].includes(url.pathname);
        if((mutable||authPath)&&((request.headers.origin&&request.headers.origin!==origin)||request.headers["sec-fetch-site"]==="cross-site")){sendJson(response,403,{error:{code:"ORIGIN",message:"This action must originate from the local application."}});return;}
        if(url.pathname==="/__ecocircuit/health"){if(method!=="GET"){sendJson(response,405,{error:"Method not allowed"});return;}sendJson(response,200,{appId:APP_ID,version:VERSION,dataset});return;}
        if(url.pathname==="/__ecocircuit/shutdown"){
          if(method!=="POST"){sendJson(response,405,{error:"Method not allowed"});return;}
          if(request.headers["x-ecocircuit-shutdown"]!==shutdownToken){sendJson(response,403,{error:"Invalid shutdown token"});return;}
          sendJson(response,200,{stopping:true});setImmediate(()=>close().catch(()=>{}));return;
        }
        if(url.pathname.startsWith("/__ecocircuit/")){sendJson(response,404,{error:"Not found"});return;}
        if(authPath){
          let cookie;
          if(url.pathname==="/signout-with-chatgpt"&&method==="GET")cookie=await sessions.logout(request.headers.cookie??"");
          else if(url.pathname==="/signin-with-chatgpt"&&(method==="GET"||method==="POST")){
            let status=200;
            if(method==="POST"){
              if(request.headers.origin!==origin){sendJson(response,403,{error:"Sign in from the local application."});return;}
              if(request.headers["content-type"]?.split(";")[0].trim()!=="application/x-www-form-urlencoded"){sendJson(response,415,{error:"Submit the owner sign-in form."});return;}
              const values=new URLSearchParams((await incomingBody(request,4096)).toString("utf8"));
              status=await authenticate(values.get("email"),values.get("password"));
              if(status===200)cookie=await sessions.login();
            }
            if(!cookie){
              response.writeHead(status,{...SECURITY,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":signInPolicy,...(status===429?{"Retry-After":"300"}:{})});
              response.end(signInForm(status));return;
            }
          }else{sendJson(response,405,{error:"Method not allowed"});return;}
          response.writeHead(303,{...SECURITY,"Set-Cookie":cookie,Location:safeReturn(url.searchParams.get("return_to"))});response.end();return;
        }
        if(url.pathname==="/callback"){sendJson(response,404,{error:"Hosted authentication callbacks are unavailable offline."});return;}
        const headers=cleanHeaders(request.headers);headers.set("x-ecocircuit-internal",internalSecret);
        if(sessions.authenticated(request.headers.cookie??"")){headers.set("oai-authenticated-user-id",OWNER_ID);headers.set("oai-authenticated-user-email",owner.email);headers.set("oai-authenticated-user-full-name","Installation owner");}
        const body=mutable?await incomingBody(request):undefined;
        let result=await miniflare.dispatchFetch(url.href,{method,headers,body,redirect:"manual"});
        if(url.pathname==="/api/me"&&method==="GET"&&result.ok){const payload=await result.json();if(payload?.data&&typeof payload.data==="object"){payload.data.runtime={mode:"portable",dataset,version:VERSION};const nextHeaders=new Headers(result.headers);nextHeaders.delete("Content-Length");nextHeaders.delete("Content-Encoding");result=Response.json(payload,{status:result.status,headers:nextHeaders});}}
        await sendWebResponse(response,result);
      }catch(error){if(!response.headersSent&&!response.destroyed)sendJson(response,error.status??500,{error:{code:"PORTABLE_GATEWAY",message:error.status===413?error.message:"The local request could not be completed. Check the portable terminal."}});else response.destroy();console.error("EcoCircuit portable request failed:",error.name??"Error");}
    });
    httpServer.headersTimeout=10000;httpServer.requestTimeout=30000;httpServer.keepAliveTimeout=3000;
    await new Promise((resolveListen,reject)=>{httpServer.once("error",reject);httpServer.listen(port,"127.0.0.1",resolveListen);});actualPort=httpServer.address().port;
    const url=`http://127.0.0.1:${actualPort}`;
    await writeJson(runStatePath,{appId:APP_ID,version:VERSION,dataset,pid:process.pid,port:actualPort,url,shutdownToken,instanceId:lock.instanceId,startedAt:new Date().toISOString()});
    return {url,port:actualPort,dataset,shutdownToken,migration,close,closed};
  }catch(error){await close();throw error;}
}

export async function portableStatus(root){
  root=resolve(root);const state=await readJson(await assertSafePath(root,join(root,"data","run-state.json")),null);
  if(!state||state.appId!==APP_ID||!validPort(state.port)||state.port===0)return {running:false};
  try{const response=await fetch(`http://127.0.0.1:${state.port}/__ecocircuit/health`,{signal:AbortSignal.timeout(1500),redirect:"error"});const health=await response.json();if(!response.ok||health.appId!==APP_ID||health.version!==VERSION||health.dataset!==state.dataset)return {running:false};return {running:true,url:`http://127.0.0.1:${state.port}`,dataset:state.dataset,state};}catch{return {running:false};}
}
export async function stopPortable(root){
  const status=await portableStatus(root);if(!status.running)return {stopped:false,message:"No matching portable runtime is running. No process was terminated."};
  const response=await fetch(status.url+"/__ecocircuit/shutdown",{method:"POST",headers:{Origin:status.url,"x-ecocircuit-shutdown":status.state.shutdownToken},signal:AbortSignal.timeout(2000)});
  if(!response.ok)throw new Error("Shutdown was refused. The saved token may be stale; no process was terminated.");
  const deadline=Date.now()+6000;while(Date.now()<deadline){const current=await readJson(join(resolve(root),"data","run-state.json"),null);if(current?.instanceId!==status.state.instanceId)return {stopped:true,url:status.url};await new Promise(resolveWait=>setTimeout(resolveWait,50));}
  throw new Error("Shutdown was accepted but has not finished. Wait before closing the portable folder.");
}
