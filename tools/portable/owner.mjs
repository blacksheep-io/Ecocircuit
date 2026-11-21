import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {lstat} from "node:fs/promises";
import {join} from "node:path";
import {promisify} from "node:util";
import {assertSafePath,ensurePortableDataRoot,readJson,writeJson} from "./common.mjs";
import {withOperationLock} from "./locks.mjs";

export const OWNER_ID="portable_admin"; // Stable subject keeps earlier installations' records attached.
const derive=promisify(scrypt);
const options={N:131072,r:8,p:1,maxmem:160*1024*1024};
const emailPattern=/^[^\s@<>\u0000-\u001f\u007f]+@[^\s@<>\u0000-\u001f\u007f]+\.[^\s@<>\u0000-\u001f\u007f]+$/;
const normalize=value=>typeof value==="string"?value.trim().toLowerCase():"";

export async function readOwner(root){
  const data=await ensurePortableDataRoot(root),path=await assertSafePath(data,"owner.json");
  const saved=await readJson(path,undefined);
  if(saved===undefined)return null;
  const info=await lstat(path);
  if(!info.isFile()||info.nlink!==1||saved?.format!=="scrypt-v1"||typeof saved.email!=="string"||saved.email.length>254||
    !emailPattern.test(saved.email)||normalize(saved.email)!==saved.email||typeof saved.salt!=="string"||typeof saved.verifier!=="string"||
    !/^[a-f0-9]{32}$/.test(saved.salt)||!/^[a-f0-9]{64}$/.test(saved.verifier)){
    throw new Error("The installation owner configuration is invalid. Restore the private owner file from a trusted copy.");
  }
  return saved;
}

export async function configureOwner(root,email,password){
  email=normalize(email);
  if(email.length>254||!/^[\x21-\x7e]+$/.test(email)||!emailPattern.test(email))throw new Error("Enter a valid owner email address.");
  if(typeof password!=="string"||password.length<12||password.length>256)throw new Error("Use a password between 12 and 256 characters.");
  return withOperationLock(root,async()=>{
    if(await readOwner(root))throw new Error("This installation already has an owner.");
    const salt=randomBytes(16),verifier=await derive(password,salt,32,options);
    const owner={format:"scrypt-v1",email,salt:salt.toString("hex"),verifier:verifier.toString("hex")};
    const data=await ensurePortableDataRoot(root);
    await writeJson(await assertSafePath(data,join(data,"owner.json")),owner);
    return owner;
  });
}

export function ownerAuthenticator(owner){
  const attempts=[];
  let checking=false;
  return async function authenticate(email,password){
    const now=Date.now();
    while(attempts.length&&attempts[0]<=now-300000)attempts.shift();
    if(checking||attempts.length>=5)return 429;
    attempts.push(now);
    if(typeof password!=="string"||password.length<1||password.length>256)return 401;
    checking=true;
    try{
      const candidate=await derive(password,Buffer.from(owner.salt,"hex"),32,options);
      if(!timingSafeEqual(candidate,Buffer.from(owner.verifier,"hex"))||normalize(email)!==owner.email)return 401;
      attempts.length=0;
      return 200;
    }finally{checking=false;}
  };
}

const themeBootstrap="try{const mode=localStorage.getItem('ecocircuit-theme');if(mode==='dark'||(mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.dataset.theme='dark'}catch{}";
const scriptHash=createHash("sha256").update(themeBootstrap).digest("base64");
export const signInPolicy=`default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`;

export function signInForm(status=200){
  const message=status===429?"Too many attempts. Wait five minutes before trying again.":status===401?"The email or password did not match.":"";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owner sign-in · EcoCircuit</title><script>${themeBootstrap}</script><style>
  :root{color-scheme:light;font:1rem/1.5 system-ui,sans-serif}:root[data-theme=dark]{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:light-dark(#f4f6ef,#080f0c);color:light-dark(#173d30,#e7f2eb)}main{width:min(25rem,82vw);padding:2rem;border:1px solid light-dark(#c5d2c8,#365443);border-radius:1rem;background:light-dark(#fff,#101c17)}p{margin:.5rem 0 1.5rem}label,input,button{display:block}label{margin:1rem 0 .25rem}input,button{font:inherit;border-radius:.4rem;padding:.6rem .8rem}input{box-sizing:border-box;width:100%;border:1px solid #789281}button{margin-top:1.5rem;border:0;background:#226545;color:white;cursor:pointer}a{color:inherit}h1{margin:.3rem 0}</style></head>
  <body><main><a href="/">EcoCircuit</a><h1>Owner sign-in</h1><p>Use the email and password set in this installation’s console.</p>${message?`<p role="alert">${message}</p>`:""}<form method="post"><label for="email">Owner email</label><input type="email" id="email" name="email" autocomplete="username" required maxlength="254"><label for="password">Password</label><input type="password" id="password" name="password" autocomplete="current-password" required maxlength="256"><button type="submit">Sign in</button></form></main></body></html>`;
}
