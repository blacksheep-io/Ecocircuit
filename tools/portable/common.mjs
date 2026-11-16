import {randomBytes} from "node:crypto";
import {mkdir,readFile,writeFile,rename,lstat,realpath,readdir} from "node:fs/promises";
import {dirname,resolve,relative,isAbsolute,join,sep} from "node:path";

export const APP_ID="ecocircuit";
export const VERSION="0.1.0";
export const DEFAULT_PORT=4317;
export const LOCAL_USER={id:"portable_admin",email:"admin@ecocircuit.local",name:"Local administrator"};
export const COOKIE_NAME="ecocircuit_portable_session";
export const randomToken=()=>randomBytes(32).toString("hex");
export function inside(parent,child){const result=resolve(child),rel=relative(resolve(parent),result);if(rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel))throw new Error("A portable path leaves its allowed directory.");return result;}
export function datasetName(value){if(value!=="live"&&value!=="demo")throw new Error("Dataset must be live or demo.");return value;}
export function datasetDirectoryName(value,dataset){
  datasetName(dataset);
  if(typeof value!=="string"||value.length>128||(value!==dataset&&!new RegExp(`^restored-${dataset}-[a-zA-Z0-9-]+$`).test(value)))throw new Error("The dataset folder must match its logical dataset or a dated restored copy.");
  return value;
}
function unsafePath(message){const error=new Error(message);error.code="UNSAFE_PORTABLE_PATH";return error;}

/** The caller-selected root is canonicalized; every existing component below it must be a real path. */
export async function assertSafePath(root,target,{allowMissing=true}={}){
  const requestedRoot=resolve(root),requested=isAbsolute(target)?resolve(target):resolve(requestedRoot,target);
  const canonicalRoot=await realpath(requestedRoot);
  if(!(await lstat(canonicalRoot)).isDirectory())throw unsafePath("The portable root must be a directory.");
  let rel;
  try{inside(requestedRoot,requested);rel=relative(requestedRoot,requested);}catch{
    try{inside(canonicalRoot,requested);rel=relative(canonicalRoot,requested);}catch{throw unsafePath("A portable path leaves its allowed directory.");}
  }
  let current=canonicalRoot;
  for(const component of rel.split(sep).filter(Boolean)){
    current=join(current,component);
    let info;
    try{info=await lstat(current);}catch(error){if(error.code==="ENOENT"&&allowMissing)return inside(canonicalRoot,join(canonicalRoot,rel));throw error;}
    if(info.isSymbolicLink())throw unsafePath("Portable data paths must not contain symbolic links or junctions.");
    const physical=await realpath(current);
    try{inside(canonicalRoot,physical);}catch{throw unsafePath("A portable path resolves outside its allowed directory.");}
    current=physical;
  }
  return current;
}

/** Validate an existing writable tree before passing it to the database or object runtime. */
export async function assertSafeTree(root,target,{allowMissing=true,rejectHardLinks=true}={}){
  const checked=await assertSafePath(root,target,{allowMissing});
  let info;
  try{info=await lstat(checked);}catch(error){if(error.code==="ENOENT"&&allowMissing)return checked;throw error;}
  if(!info.isDirectory())throw unsafePath("A portable data tree must be a directory.");
  const pending=[checked];
  while(pending.length){
    const directory=pending.pop();
    for(const entry of await readdir(directory,{withFileTypes:true})){
      if(entry.isSymbolicLink())throw unsafePath("Portable data trees must not contain symbolic links or junctions.");
      const child=await assertSafePath(root,join(directory,entry.name),{allowMissing:false}),childInfo=await lstat(child);
      if(childInfo.isDirectory())pending.push(child);
      else if(!childInfo.isFile())throw unsafePath("Portable data trees may contain only ordinary files and directories.");
      else if(rejectHardLinks&&childInfo.nlink>1)throw unsafePath("Writable portable data files must not be hard links to another location.");
    }
  }
  return checked;
}

/** Must run before acquiring the runtime lock, not only before initializing a dataset. */
export async function ensurePortableDataRoot(root){
  const canonicalRoot=await realpath(resolve(root));
  const data=await assertSafePath(canonicalRoot,join(canonicalRoot,"data"));
  await mkdir(data,{recursive:true});
  return assertSafePath(canonicalRoot,data,{allowMissing:false});
}
export function safeReturn(value){if(typeof value!=="string"||!value.startsWith("/")||value.startsWith("//")||value.includes("\\")||[...value].some(character=>character.charCodeAt(0)<32||character.charCodeAt(0)===127))return "/";try{const url=new URL(value,"http://portable.invalid");if(url.origin!=="http://portable.invalid"||["/signin-with-chatgpt","/signout-with-chatgpt","/callback"].includes(url.pathname)||url.pathname.startsWith("/__ecocircuit/"))return "/";return url.pathname+url.search+url.hash;}catch{return "/";}}
export async function readJson(path,fallback){try{return JSON.parse(await readFile(path,"utf8"));}catch(error){if(error.code==="ENOENT")return fallback;throw new Error(`Invalid portable state in ${path.split(/[\\/]/).at(-1)}.`);}}
export async function writeJson(path,value){await mkdir(dirname(path),{recursive:true});const temp=`${path}.tmp-${randomBytes(8).toString("hex")}`;await writeFile(temp,JSON.stringify(value,null,2)+"\n",{mode:0o600});await rename(temp,path);}
export async function ensureDataset(root,dataset,{allowDemoInitialization=false,directoryName=dataset}={}){
  datasetName(dataset);datasetDirectoryName(directoryName,dataset);
  const dataRoot=await ensurePortableDataRoot(root),canonicalRoot=dirname(dataRoot);
  const directory=await assertSafeTree(canonicalRoot,join(dataRoot,directoryName));
  const markerPath=await assertSafePath(canonicalRoot,join(directory,"dataset.json"));
  const marker=await readJson(markerPath,null);
  if(dataset==="demo"&&!marker&&!allowDemoInitialization)throw new Error("The demo dataset is not initialized. Run init-demo explicitly first.");
  if(marker&&(marker.appId!==APP_ID||marker.dataset!==dataset))throw new Error("Dataset metadata does not match this application.");
  await mkdir(directory,{recursive:true});
  await assertSafePath(canonicalRoot,directory,{allowMissing:false});
  if(!marker)await writeJson(markerPath,{appId:APP_ID,version:VERSION,dataset,simulated:dataset==="demo",createdAt:new Date().toISOString()});
  return directory;
}
