import {join} from "node:path";
import {readJson,writeJson,ensureDataset} from "./common.mjs";
import {requireStopped} from "./datasets.mjs";
import {startPortable} from "./server.mjs";
import {withOperationLock} from "./locks.mjs";

/** Explicit synthetic dataset; every business record is created through the real API. */
export async function initializeDemo({root,appRoot,credentials}={}){
  return withOperationLock(root,async operationLock=>{
  const selection=await requireStopped(root,{operationLock}),directory=await ensureDataset(selection.root,"demo",{allowDemoInitialization:true,directoryName:selection.directories.demo}),seedPath=join(directory,"demo-seed.json"),prior=await readJson(seedPath,null);
  if(prior?.status==="complete")return {alreadyInitialized:true,dataset:"demo"};
  if(prior)throw new Error("Demo initialization previously stopped before completion. Its records were preserved; restore a verified demo backup or use a fresh portable copy.");
  let runtime;
  try{
    runtime=await startPortable({root:selection.root,appRoot,port:0,dataset:"demo",allowDemoInitialization:true,operationLock});
    if(!credentials)throw new Error("Sign in with the configured installation owner to initialize demo data.");
    const login=await fetch(runtime.url+"/signin-with-chatgpt",{method:"POST",headers:{Origin:runtime.url},body:new URLSearchParams(credentials),redirect:"manual"}),cookie=login.headers.get("set-cookie")?.split(";")[0];if(login.status!==303||!cookie)throw new Error("Owner sign-in failed. Run Initialize-Demo again with your installation credentials.");
    await writeJson(seedPath,{status:"initializing",simulated:true,startedAt:new Date().toISOString()});
    async function api(path,body,method=body===undefined?"GET":"POST"){
      const response=await fetch(runtime.url+path,{method,headers:{Cookie:cookie,Origin:runtime.url,...(body!==undefined?{"Content-Type":"application/json"}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      const result=await response.json();if(!response.ok||!result||!("data"in result))throw new Error(`Demo workflow could not complete: ${result?.error?.message??response.status}`);return result.data;
    }
    if((await api("/api/me")).user?.role!=="admin")throw new Error("The offline demo administrator is not authorized.");
    const existing=await api("/api/submissions?limit=1");if(existing.total)throw new Error("Demo data already contains requests. No synthetic records were added.");
    const categories=(await api("/api/categories")).filter(value=>value.enabled).map(value=>value.id),facilities={};
    for(const kind of ["collection","recycling"]){const center=await api("/api/centers",{name:kind==="collection"?"[SIMULATED] Circuit Collection Studio":"[SIMULATED] Circular Recovery Lab",kind,district:"Dhaka",address:"[SIMULATED] Demonstration location; no real collection service",phone:"00000000000",email:"simulation@ecocircuit.local",hours:"[SIMULATED] Demonstration operating information",categories,capacityKg:1000});facilities[kind]=await api(`/api/admin/centers/${center.id}`,{status:"approved"},"PATCH");}
    const configurations=[
      {title:"[SIMULATED] Campus laptops",category:"computers",quantity:2,estimatedWeightKg:5.2,target:"completed"},
      {title:"[SIMULATED] Office phones",category:"phones",quantity:4,estimatedWeightKg:0.8,target:"processing"},
      {title:"[SIMULATED] Studio display",category:"displays",quantity:1,estimatedWeightKg:3.5,target:"collected"},
      {title:"[SIMULATED] Network routers",category:"networking",quantity:3,estimatedWeightKg:1.2,target:"assigned"},
      {title:"[SIMULATED] Spare keyboards",category:"peripherals",quantity:3,estimatedWeightKg:0.9,target:"submitted"},
    ];
    const ids=[];
    for(const configuration of configurations){const {target,...value}=configuration,item=await api("/api/submissions",{...value,condition:"repairable",description:"[SIMULATED] Synthetic equipment created only to demonstrate the real workflow.",method:"pickup",district:"Dhaka",address:"[SIMULATED] No real pickup address or collection appointment"});ids.push(item.id);if(target==="submitted")continue;
      const pickup=await api("/api/assignments",{submissionId:item.id,centerId:facilities.collection.id,stage:"collection",note:"[SIMULATED] Demonstration assignment"});await api(`/api/assignments/${pickup.id}`,{action:"accept"},"PATCH");if(target==="assigned")continue;
      await api(`/api/assignments/${pickup.id}`,{action:"collect"},"PATCH");if(target==="collected")continue;
      const processing=await api("/api/assignments",{submissionId:item.id,centerId:facilities.recycling.id,stage:"recycling",note:"[SIMULATED] Demonstration processing"});await api(`/api/assignments/${processing.id}`,{action:"accept"},"PATCH");await api(`/api/assignments/${processing.id}`,{action:"start-processing"},"PATCH");if(target==="processing")continue;
      await api("/api/processing",{assignmentId:processing.id,measuredWeightKg:4.8,reusedUnits:1,refurbishedUnits:1,reusedKg:2,refurbishedKg:2.1,recycledKg:0.6,disposedKg:0.1,note:"[SIMULATED] Synthetic example weights and outcomes; not environmental research measurements."});
    }
    const dashboard=await api("/api/dashboard");
    if(dashboard.metrics.submitted!==5||dashboard.metrics.completed!==1||Math.abs(dashboard.metrics.processedKg-4.8)>0.0001)throw new Error("Demo aggregate verification failed; records were preserved for inspection.");
    await writeJson(seedPath,{status:"complete",simulated:true,version:"0.1.0",completedAt:new Date().toISOString(),submissionIds:ids});
    await fetch(runtime.url+"/signout-with-chatgpt",{headers:{Cookie:cookie,Origin:runtime.url},redirect:"manual"});
    return {alreadyInitialized:false,dataset:"demo",submissions:ids.length};
  }finally{await runtime?.close();}});
}
