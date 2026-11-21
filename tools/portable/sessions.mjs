import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {COOKIE_NAME,randomToken,readJson,writeJson,assertSafePath} from "./common.mjs";

const TTL=12*60*60*1000;
export async function createSessionStore(directory,{ownerVerifier,persistState=writeJson}={}){
  if(!/^[a-f0-9]{64}$/.test(ownerVerifier))throw new Error("A configured owner is required for portable sessions.");
  const keyPath=await assertSafePath(directory,"session-key");let secret;
  try{secret=(await readFile(keyPath,"utf8")).trim();}catch(error){if(error.code!=="ENOENT")throw error;secret=randomToken();await writeFile(keyPath,secret+"\n",{flag:"wx",mode:0o600});}
  if(!/^[a-f0-9]{64}$/.test(secret))throw new Error("The dataset session key is invalid; restore from a valid backup.");
  const path=await assertSafePath(directory,"sessions.json");let state=await readJson(path,{sessions:{}});
  if(!state||typeof state!=="object"||Array.isArray(state)||!state.sessions||typeof state.sessions!=="object"||Array.isArray(state.sessions))throw new Error("Dataset session state is invalid.");
  // Bind cookies to both the dataset and this installation's owner. Sessions
  // from passwordless editions and backups imported by another owner are invalid.
  const signingKey=createHmac("sha256",secret).update(ownerVerifier).digest();
  const scope=createHash("sha256").update(signingKey).digest("hex");
  if(state.scope!==scope)state={scope,sessions:{}};
  const signature=value=>createHmac("sha256",signingKey).update(value).digest("hex");
  const hash=value=>createHash("sha256").update(value).digest("hex");
  const cookie=raw=>`${COOKIE_NAME}=${raw}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(TTL/1000)}`;
  // All mutations and durable snapshots share one queue. An older login write
  // cannot overwrite a later successful logout and revive a revoked session.
  let pending=Promise.resolve();
  function serialize(operation){const result=pending.then(operation,operation);pending=result.catch(()=>{});return result;}
  function read(cookieHeader=""){
    if(typeof cookieHeader!=="string")return null;
    const matches=cookieHeader.split(";").map(value=>value.trim()).filter(value=>value.startsWith(COOKIE_NAME+"="));if(matches.length!==1)return null;
    const token=matches[0].slice(COOKIE_NAME.length+1),parts=token.split(".");if(parts.length!==3||!parts.every((part,index)=>index===1?/^\d{13}$/.test(part):/^[a-f0-9]{64}$/.test(part)))return null;
    const payload=parts[0]+"."+parts[1],expected=signature(payload);if(!timingSafeEqual(Buffer.from(parts[2]),Buffer.from(expected)))return null;
    const expiry=Number(parts[1]);if(expiry<=Date.now()||state.sessions[hash(token)]!==expiry)return null;return token;
  }
  return {
    authenticated:header=>Boolean(read(header)),
    async login(){return serialize(async()=>{
      const expiry=Date.now()+TTL,payload=randomToken()+"."+expiry,token=payload+"."+signature(payload);
      const next={...state,sessions:{...state.sessions}};
      for(const [id,time] of Object.entries(next.sessions))if(Number(time)<=Date.now())delete next.sessions[id];
      if(Object.keys(next.sessions).length>=64)throw new Error("Too many local sessions. Sign out another browser or wait for sessions to expire.");
      next.sessions[hash(token)]=expiry;
      await assertSafePath(directory,path);await persistState(path,next);state=next;
      return cookie(token);
    });},
    async logout(header){return serialize(async()=>{
      const token=read(header);
      if(token){const next={...state,sessions:{...state.sessions}};delete next.sessions[hash(token)];await assertSafePath(directory,path);await persistState(path,next);state=next;}
      return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
    });},
  };
}
