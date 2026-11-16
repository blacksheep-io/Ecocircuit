import {open,unlink} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {APP_ID,randomToken,readJson,assertSafePath,ensurePortableDataRoot} from "./common.mjs";

/** Shared by startup/recovery and every stopped-only dataset operation. */
export async function acquireOperationLock(root,{writeMetadata=(handle,value)=>handle.writeFile(JSON.stringify(value))}={}){
  const data=await ensurePortableDataRoot(root),canonicalRoot=dirname(data),path=await assertSafePath(canonicalRoot,join(data,"runtime-operation.lock")),instanceId=randomToken();let handle;
  try{handle=await open(path,"wx",0o600);}catch(error){if(error.code!=="EEXIST")throw error;throw new Error("A portable startup, backup, restore, or dataset operation is already in progress. No existing lock was removed.");}
  try{await writeMetadata(handle,{appId:APP_ID,pid:process.pid,instanceId,createdAt:new Date().toISOString()});}catch(error){await handle.close();await unlink(path);throw error;}
  let released=false;
  return {root:canonicalRoot,path,instanceId,async release(){if(released)return;released=true;await handle.close();await assertSafePath(canonicalRoot,path);const current=await readJson(path,null);if(current?.instanceId===instanceId)await unlink(path);}};
}
export async function validateOperationLock(root,lock){
  const data=await ensurePortableDataRoot(root),canonicalRoot=dirname(data);if(!lock||resolve(lock.root)!==canonicalRoot)throw new Error("The dataset operation lock does not belong to this portable root.");
  const path=await assertSafePath(canonicalRoot,join(data,"runtime-operation.lock")),current=await readJson(path,null);if(current?.appId!==APP_ID||current.pid!==process.pid||current.instanceId!==lock.instanceId)throw new Error("The dataset operation lock is no longer owned by this process.");
  return lock;
}
export async function withOperationLock(root,operation){const lock=await acquireOperationLock(root);try{return await operation(lock);}finally{await lock.release();}}

function alive(pid){if(!Number.isInteger(pid)||pid<1)throw new Error("A lock has invalid owner metadata; no file was removed.");try{process.kill(pid,0);return true;}catch(error){return error.code==="EPERM";}}
/** Explicit maintenance after an interrupted stopped-only operation; never signals a process. */
export async function recoverOperationLock(root){
  const data=await ensurePortableDataRoot(root),canonicalRoot=dirname(data),path=await assertSafePath(canonicalRoot,join(data,"runtime-operation.lock")),recoveryPath=await assertSafePath(canonicalRoot,join(data,"runtime-lock-recovery.lock")),instanceId=randomToken();let handle;
  try{handle=await open(recoveryPath,"wx",0o600);}catch(error){if(error.code!=="EEXIST")throw error;throw new Error("Lock recovery is already in progress or its guard needs manual review. No existing lock was removed.");}
  let metadataWritten=false;
  try{
    await handle.writeFile(JSON.stringify({appId:APP_ID,pid:process.pid,instanceId}));metadataWritten=true;
    const runtime=await readJson(await assertSafePath(canonicalRoot,join(data,"runtime.lock")),null);if(runtime&&(runtime.appId!==APP_ID||alive(runtime.pid)))throw new Error("A runtime owner is active or unverified; recovery was refused.");
    const prior=await readJson(path,null);if(!prior)return {recovered:false};if(prior.appId!==APP_ID||alive(prior.pid))throw new Error("The operation owner is active or unverified; recovery was refused.");
    const current=await readJson(path,null);if(current?.instanceId!==prior.instanceId)throw new Error("Operation ownership changed; recovery was refused.");
    await unlink(path);return {recovered:true};
  }finally{await handle.close();await assertSafePath(canonicalRoot,recoveryPath);if(!metadataWritten)await unlink(recoveryPath);else{const current=await readJson(recoveryPath,null);if(current?.instanceId===instanceId)await unlink(recoveryPath);}}
}
