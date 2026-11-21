import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes,createHash,createHmac} from "node:crypto";
import {mkdtemp,mkdir,writeFile,readFile,symlink,link,rm,lstat,realpath,access} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,relative,isAbsolute,basename,sep} from "node:path";
import {setImmediate} from "node:timers/promises";
import {assertSafePath,assertSafeTree,ensurePortableDataRoot,ensureDataset,inside,writeJson,readJson} from "../tools/portable/common.mjs";
import {createSessionStore as openSessions} from "../tools/portable/sessions.mjs";
import {configureOwner,readOwner,ownerAuthenticator} from "../tools/portable/owner.mjs";

const sessionVerifier=randomBytes(32).toString("hex");
const createSessionStore=(directory,options={})=>openSessions(directory,{ownerVerifier:sessionVerifier,...options});

const prefix="ecocircuit-portable-path-session-";
async function fixture(t){
  const parent=await mkdtemp(join(tmpdir(),prefix)),root=join(parent,"portable"),external=join(parent,"external");
  await mkdir(root);await mkdir(external);
  t.after(async()=>{
    const checked=resolve(parent),base=await realpath(tmpdir()),physical=await realpath(checked),rel=relative(base,physical);
    assert.ok(basename(checked).startsWith(prefix)&&rel!==".."&&!rel.startsWith(".."+sep)&&!isAbsolute(rel),"Cleanup must stay inside its explicitly created temporary fixture.");
    assert.equal((await lstat(checked)).isSymbolicLink(),false);
    await rm(checked,{recursive:true,force:true});
  });
  return {parent,root,external};
}
function deferred(){let resolvePromise;const promise=new Promise(resolve=>{resolvePromise=resolve;});return {promise,resolve:resolvePromise};}
const cookieHeader=value=>value.split(";",1)[0];
const unsafe=error=>error?.code==="UNSAFE_PORTABLE_PATH";

test("only local setup configures the first owner, stores a salted verifier, and limits password attempts",async t=>{
  const {root}=await fixture(t),other=(await fixture(t)).root,email="operator@example.invalid",password=randomBytes(32).toString("hex");
  assert.equal(await readOwner(root),null);
  await assert.rejects(configureOwner(root,email,"short"),/12 and 256/);
  const owner=await configureOwner(root,email.toUpperCase(),password);
  assert.equal(owner.email,email);
  assert.equal(JSON.stringify(owner).includes(password),false);
  const second=await configureOwner(other,email,password);
  assert.notEqual(owner.salt,second.salt);assert.notEqual(owner.verifier,second.verifier);
  await assert.rejects(configureOwner(root,"another@example.invalid",password),/already has an owner/);
  assert.deepEqual(await readOwner(root),owner);
  const authenticate=ownerAuthenticator(owner);
  assert.equal(await authenticate(email,password),200);
  for(let attempt=0;attempt<5;attempt++)assert.equal(await authenticate(email,"wrong password"),401);
  assert.equal(await authenticate(email,password),429);
  await writeJson(join(root,"data","owner.json"),null);
  await assert.rejects(readOwner(root),/configuration is invalid/);
});

test("legacy passwordless cookies and cookies from another portable owner stay signed out",async t=>{
  const {root}=await fixture(t),directory=await ensureDataset(root,"live");
  const secret=randomBytes(32).toString("hex"),expiry=Date.now()+3600000,payload=randomBytes(32).toString("hex")+"."+expiry;
  const token=payload+"."+createHmac("sha256",secret).update(payload).digest("hex");
  const legacyCookie="ecocircuit_portable_session="+token;
  await writeFile(join(directory,"session-key"),secret);
  await writeJson(join(directory,"sessions.json"),{sessions:{[createHash("sha256").update(token).digest("hex")]:expiry}});
  const store=await createSessionStore(directory);
  assert.equal(store.authenticated(legacyCookie),false);
  const cookie=cookieHeader(await store.login());
  assert.equal((await createSessionStore(directory)).authenticated(cookie),true);
  const imported=await openSessions(directory,{ownerVerifier:randomBytes(32).toString("hex")});
  assert.equal(imported.authenticated(cookie),false);
});

test("portable paths reject lexical escapes while allowing ordinary dot-prefixed child names",async t=>{
  const {root,external}=await fixture(t);
  assert.throws(()=>inside(root,external),/leaves its allowed/);
  await assert.rejects(assertSafePath(root,external),unsafe);
  assert.equal(await assertSafePath(root,"data/live"),join(await realpath(root),"data","live"));
  assert.equal(inside(root,join(root,"..notes")),join(root,"..notes"));
  await assert.rejects(assertSafePath(root,"not-created",{allowMissing:false}),error=>error.code==="ENOENT");
});

test("a data-directory junction is rejected before creating portable state in its target",async t=>{
  const {root,external}=await fixture(t),sentinel=join(external,"original.txt");
  await writeFile(sentinel,"preserve original data");
  await symlink(external,join(root,"data"),"junction");
  await assert.rejects(ensurePortableDataRoot(root),unsafe);
  assert.equal(await readFile(sentinel,"utf8"),"preserve original data");
  await assert.rejects(access(join(external,"runtime.lock")),error=>error.code==="ENOENT");
});

test("dataset validation rejects nested object-storage junctions",async t=>{
  const {root,external}=await fixture(t),directory=await ensureDataset(root,"live");
  await mkdir(join(directory,"r2","v3"),{recursive:true});
  await writeFile(join(external,"original.txt"),"untouched");
  await symlink(external,join(directory,"r2","v3","objects"),"junction");
  await assert.rejects(ensureDataset(root,"live"),unsafe);
  await assert.rejects(assertSafeTree(root,join(directory,"r2")),unsafe);
  assert.equal(await readFile(join(external,"original.txt"),"utf8"),"untouched");
});

test("writable dataset validation rejects hard links to original files",async t=>{
  const {root,external}=await fixture(t),directory=await ensureDataset(root,"live");
  await mkdir(join(directory,"d1"));
  const original=join(external,"original.sqlite");await writeFile(original,"original database sentinel");
  await link(original,join(directory,"d1","database.sqlite"));
  await assert.rejects(ensureDataset(root,"live"),unsafe);
  assert.equal(await readFile(original,"utf8"),"original database sentinel");
});

test("restored dataset folders are additive and keep their logical dataset kind",async t=>{
  const {root}=await fixture(t),original=await ensureDataset(root,"live");
  await writeFile(join(original,"original.txt"),"retained");
  const restored=await ensureDataset(root,"live",{directoryName:"restored-live-20261112-0001"});
  assert.notEqual(restored,original);
  assert.equal((await readJson(join(restored,"dataset.json"))).dataset,"live");
  assert.equal(await readFile(join(original,"original.txt"),"utf8"),"retained");
  await assert.rejects(ensureDataset(root,"live",{directoryName:"restored-demo-20261112-0001"}),/must match/);
  await assert.rejects(ensureDataset(root,"live",{directoryName:"../external"}),/must match/);
});

test("an explicitly selected root alias canonicalizes safely without allowing links below it",async t=>{
  const {parent,root}=await fixture(t),alias=join(parent,"portable-alias");
  await symlink(root,alias,"junction");
  const directory=await ensureDataset(alias,"live");
  assert.equal(directory,join(await realpath(root),"data","live"));
  assert.equal(await assertSafePath(alias,directory),directory);
});

test("overlapping login/logout writes serialize and revoked sessions stay revoked after restart",{timeout:10000},async t=>{
  const {root}=await fixture(t),directory=await ensureDataset(root,"live");
  const blocked=deferred(),release=deferred();t.after(()=>release.resolve());
  let blockNext=false,writes=0,inFlight=0,maxInFlight=0;
  const persistState=async(path,state)=>{
    const snapshot=structuredClone(state);writes++;inFlight++;maxInFlight=Math.max(maxInFlight,inFlight);
    try{if(blockNext){blockNext=false;blocked.resolve();await release.promise;}await writeJson(path,snapshot);}finally{inFlight--;}
  };
  const store=await createSessionStore(directory,{persistState}),original=cookieHeader(await store.login());
  blockNext=true;const newLogin=store.login();await blocked.promise;
  const logout=store.logout(original);await setImmediate();
  assert.equal(writes,2,"The logout must queue behind the delayed login snapshot.");
  assert.equal(maxInFlight,1);
  release.resolve();const [newCookie,clearCookie]=await Promise.all([newLogin,logout]);
  assert.ok(clearCookie.includes("Max-Age=0"));assert.equal(store.authenticated(original),false);
  const restarted=await createSessionStore(directory);
  assert.equal(restarted.authenticated(original),false,"A successful logout must remain durable across restarts.");
  assert.equal(restarted.authenticated(cookieHeader(newCookie)),true);
  assert.equal(maxInFlight,1);
});

test("a failed session write neither commits a false logout nor poisons the persistence queue",async t=>{
  const {root}=await fixture(t),directory=await ensureDataset(root,"live");let failNext=false;
  const store=await createSessionStore(directory,{persistState:async(path,state)=>{if(failNext){failNext=false;throw new Error("deliberate write failure");}await writeJson(path,state);}});
  const cookie=cookieHeader(await store.login());failNext=true;
  await assert.rejects(store.logout(cookie),/deliberate write failure/);
  assert.equal(store.authenticated(cookie),true,"Failed persistence must not pretend that durable logout succeeded.");
  await store.logout(cookie);
  const restarted=await createSessionStore(directory);assert.equal(restarted.authenticated(cookie),false);
});
