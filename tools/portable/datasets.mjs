import {createHash,randomBytes} from "node:crypto";
import {createReadStream} from "node:fs";
import {mkdir,readdir,stat,copyFile,rename,rmdir} from "node:fs/promises";
import {resolve,join,dirname,relative} from "node:path";
import {APP_ID,VERSION,datasetName,datasetDirectoryName,readJson,writeJson,assertSafePath,assertSafeTree,ensurePortableDataRoot} from "./common.mjs";
import {portableStatus} from "./server.mjs";
import {withOperationLock} from "./locks.mjs";

const suffix=()=>new Date().toISOString().replace(/[-:.]/g,"")+"-"+randomBytes(4).toString("hex");
export async function selectionFor(root){const data=await ensurePortableDataRoot(root),canonicalRoot=dirname(data),path=await assertSafePath(canonicalRoot,join(data,"selection.json")),value=await readJson(path,{active:"live",directories:{live:"live",demo:"demo"}});datasetName(value.active);const directories={live:datasetDirectoryName(value.directories?.live??"live","live"),demo:datasetDirectoryName(value.directories?.demo??"demo","demo")};return {root:canonicalRoot,data,path,active:value.active,directories};}
export async function requireStopped(root,{operationLock}={}){
  const state=await selectionFor(root);if((await portableStatus(state.root)).running)throw new Error("Stop EcoCircuit before changing, backing up, or restoring datasets.");
  for(const name of ["runtime.lock","runtime-operation.lock"]){const path=await assertSafePath(state.root,join(state.data,name)),lock=await readJson(path,null);if(lock?.instanceId===operationLock?.instanceId)continue;if(lock?.pid){let alive=false;try{process.kill(lock.pid,0);alive=true;}catch(error){alive=error.code==="EPERM";}if(alive)throw new Error("A portable process/startup lock is active. No dataset operation was performed.");}}
  return state;
}
async function markerFor(state,dataset,directoryName=state.directories[dataset]){const path=await assertSafeTree(state.root,join(state.data,datasetDirectoryName(directoryName,dataset)),{allowMissing:false}),marker=await readJson(join(path,"dataset.json"),null);if(marker?.appId!==APP_ID||marker.dataset!==dataset)throw new Error("The selected dataset is not initialized or its metadata is invalid.");return {path,marker};}
export async function selectDataset({root,dataset,directoryName}){return withOperationLock(root,async operationLock=>{dataset=datasetName(dataset);const state=await requireStopped(root,{operationLock}),directory=datasetDirectoryName(directoryName??state.directories[dataset],dataset);if(dataset==="demo"||directoryName){const selected=await markerFor(state,dataset,directory);if(dataset==="demo"){const seed=await readJson(join(selected.path,"demo-seed.json"),null);if(seed?.status!=="complete")throw new Error("Initialize the separate simulated demo explicitly before selecting it.");}}await writeJson(state.path,{active:dataset,directories:{...state.directories,[dataset]:directory}});return {dataset,directory};});}
async function filesIn(root,directory){await assertSafeTree(root,directory,{allowMissing:false});const files=[];async function visit(path){for(const entry of await readdir(path,{withFileTypes:true})){const child=await assertSafePath(root,join(path,entry.name),{allowMissing:false});if(entry.isDirectory())await visit(child);else files.push({path:relative(directory,child).replaceAll("\\","/"),absolute:child});}}await visit(directory);return files.sort((a,b)=>a.path.localeCompare(b.path));}
async function digest(path){const hash=createHash("sha256");for await(const chunk of createReadStream(path))hash.update(chunk);return hash.digest("hex");}
export async function backupDataset({root,dataset}){
  return withOperationLock(root,async operationLock=>{
  const state=await requireStopped(root,{operationLock});dataset=datasetName(dataset??state.active);const source=await markerFor(state,dataset),backups=await assertSafePath(state.root,join(state.root,"backups"));await mkdir(backups,{recursive:true});const destination=await assertSafePath(state.root,join(backups,`${dataset}-${suffix()}`));await mkdir(destination);const snapshot=join(destination,"snapshot");await mkdir(snapshot);
  const files=[];for(const file of await filesIn(state.root,source.path)){const target=await assertSafePath(state.root,join(snapshot,...file.path.split("/")));await mkdir(dirname(target),{recursive:true});await copyFile(file.absolute,target);const size=(await stat(target)).size,checksum=await digest(target);files.push({path:file.path,size,sha256:checksum});}
  await writeJson(join(destination,"backup.json"),{appId:APP_ID,formatVersion:1,version:VERSION,dataset,createdAt:new Date().toISOString(),files});return {path:destination,dataset,files:files.length};});
}
async function verifiedBackup(backup){
  backup=resolve(backup);const manifestPath=await assertSafePath(backup,join(backup,"backup.json"),{allowMissing:false}),manifest=await readJson(manifestPath,null);
  if(manifest?.appId!==APP_ID||manifest.formatVersion!==1||!Array.isArray(manifest.files)||manifest.files.length<1||manifest.files.length>100000)throw new Error("This is not a supported EcoCircuit backup.");
  datasetName(manifest.dataset);const snapshot=await assertSafeTree(backup,join(backup,"snapshot"),{allowMissing:false}),expected=new Set();
  for(const file of manifest.files){if(typeof file.path!=="string"||file.path.startsWith("/")||file.path.includes("\\")||file.path.split("/").some(part=>!part||part==="."||part==="..")||expected.has(file.path)||!Number.isSafeInteger(file.size)||file.size<0||!/^[a-f0-9]{64}$/.test(file.sha256))throw new Error("Backup file metadata is invalid.");expected.add(file.path);const path=await assertSafePath(backup,join(snapshot,...file.path.split("/")),{allowMissing:false});if((await stat(path)).size!==file.size||await digest(path)!==file.sha256)throw new Error(`Backup integrity check failed for ${file.path}.`);}
  const actual=await filesIn(backup,snapshot);if(actual.length!==expected.size||actual.some(file=>!expected.has(file.path)))throw new Error("Backup contains files absent from its checksum manifest.");
  const marker=await readJson(join(snapshot,"dataset.json"),null);if(marker?.appId!==APP_ID||marker.dataset!==manifest.dataset)throw new Error("Backup dataset metadata does not match its manifest.");return {snapshot,manifest};
}
export async function restoreDataset({root,backup,asNew=false,switchToRestored=false}){
  return withOperationLock(root,async operationLock=>{
  const state=await requireStopped(root,{operationLock}),verified=await verifiedBackup(backup),dataset=verified.manifest.dataset,directory=asNew?`restored-${dataset}-${suffix()}`:dataset;
  datasetDirectoryName(directory,dataset);const target=await assertSafePath(state.root,join(state.data,directory));
  try{if((await readdir(target)).length)throw new Error("Restore refused: the target dataset is not empty. Use --as-new --switch to preserve it and select a dated restored copy.");await rmdir(target);}catch(error){if(error.code!=="ENOENT")throw error;}
  const staging=await assertSafePath(state.root,join(state.data,`.restore-${randomBytes(8).toString("hex")}`));await mkdir(staging);
  for(const file of verified.manifest.files){const source=await assertSafePath(verified.snapshot,join(verified.snapshot,...file.path.split("/")),{allowMissing:false}),destination=await assertSafePath(state.root,join(staging,...file.path.split("/")));await mkdir(dirname(destination),{recursive:true});await copyFile(source,destination);if(await digest(destination)!==file.sha256)throw new Error("Restored data failed verification; the original dataset was not changed.");}
  await rename(staging,target);
  if(switchToRestored){const directories={...state.directories,[dataset]:directory};await writeJson(state.path,{active:dataset,directories});}
  return {dataset,directory,path:target,selected:switchToRestored};});
}
