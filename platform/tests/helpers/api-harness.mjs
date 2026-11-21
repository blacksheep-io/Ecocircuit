import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {existsSync,readdirSync,readFileSync} from "node:fs";
import {dirname,extname,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {registerHooks} from "node:module";

export const project=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
registerHooks({resolve(specifier,context,nextResolve){
  if(specifier.startsWith("@/")){
    const target=resolve(project,specifier.slice(2));
    for(const candidate of [target,`${target}.ts`,`${target}.mts`]) if(existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href,context);
  }
  if(specifier.startsWith(".")&&!extname(specifier)&&context.parentURL){
    const target=fileURLToPath(new URL(specifier,context.parentURL));
    for(const suffix of [".ts",".mts","/index.ts"]) if(existsSync(target+suffix)) return nextResolve(pathToFileURL(target+suffix).href,context);
  }
  return nextResolve(specifier,context);
}});
const {handleApi}=await import("../../lib/api.ts");

export class SqliteD1 {
  constructor({migrationCount=Infinity}={}){
    this.sqlite=new DatabaseSync(":memory:");
    this.sqlite.exec("PRAGMA foreign_keys=ON");
    this.migrations=readdirSync(resolve(project,"drizzle")).filter(name=>name.endsWith(".sql")).sort();
    for(const name of this.migrations.slice(0,migrationCount)) this.sqlite.exec(readFileSync(resolve(project,"drizzle",name),"utf8"));
  }
  apply(name){this.sqlite.exec(readFileSync(resolve(project,"drizzle",name),"utf8"));}
  prepare(sql){
    const db=this.sqlite;let values=[];
    const query={
      bind(...parameters){values=parameters;return query;},
      first:async()=>{const row=db.prepare(sql).get(...values)??null;if(this.afterRead)await this.afterRead(sql,values,row);return row;},
      all:async()=>{const results=db.prepare(sql).all(...values);if(this.afterRead)await this.afterRead(sql,values,results);return {success:true,results,meta:{}};},
      execute(){const prepared=db.prepare(sql);if(prepared.columns().length){const results=prepared.all(...values),changed=db.prepare("SELECT changes() AS n").get();return {success:true,results,meta:{changes:/^\s*SELECT\b/i.test(sql)?0:Number(changed.n)}};}const result=prepared.run(...values);return {success:true,results:[],meta:{changes:Number(result.changes)}};},
      async run(){return query.execute();},
    };
    return query;
  }
  async batch(statements){this.sqlite.exec("BEGIN IMMEDIATE");try{const result=statements.map(statement=>statement.execute());this.sqlite.exec("COMMIT");return result;}catch(error){this.sqlite.exec("ROLLBACK");throw error;}}
  close(){this.sqlite.close();}
}
export class MemoryBucket {
  objects=new Map();
  async put(key,value,options={}){const bytes=new Uint8Array(value);this.objects.set(key,{bytes,options});if(this.afterPut)await this.afterPut(key);return {key};}
  async get(key){const item=this.objects.get(key);return item?{body:new Blob([item.bytes]).stream(),httpMetadata:item.options.httpMetadata??{}}:null;}
  async delete(key){this.objects.delete(key);}
}
export function actor(label){return {userId:`${label}-${crypto.randomUUID()}`,email:`${label}@test.invalid`,displayName:label,fullName:label};}
export function harness(t,options){const DB=new SqliteD1(options),BUCKET=new MemoryBucket(),admin=actor("admin"),alice=actor("alice"),bob=actor("bob"),env={DB,BUCKET,ECOCIRCUIT_ADMIN_EMAIL:admin.email};t.after(()=>DB.close());return {DB,BUCKET,admin,alice,bob,env};}
export async function api(h,identity,path,options={}){
  const headers=new Headers(options.headers),method=options.method??"GET";
  if(method!=="GET"&&!headers.has("origin"))headers.set("origin","https://ecocircuit.test");
  let body=options.body;
  if(body!==undefined&&!(body instanceof ArrayBuffer)&&!ArrayBuffer.isView(body)&&typeof body!=="string"){headers.set("content-type","application/json");body=JSON.stringify(body);}
  const response=await handleApi(new Request(`https://ecocircuit.test${path}`,{...options,method,headers,body}),h.env,identity),text=await response.text();
  let json;try{json=JSON.parse(text);}catch{json={raw:text};}
  return {status:response.status,headers:response.headers,json,text};
}
export const submission=(changes={})=>({title:"Private submitted laptop",category:"computers",condition:"repairable",quantity:2,estimatedWeightKg:5,description:"PRIVATE description: awaiting physical assessment.",method:"pickup",district:"Dhaka",address:"PRIVATE pickup address, Dhaka",...changes});
export async function createSubmission(h,identity=h.alice,changes={}){const response=await api(h,identity,"/api/submissions",{method:"POST",body:submission(changes)});assert.equal(response.status,201,response.text);return response.json.data;}
export async function approvedCenter(h,owner,kind="collection"){
  const result=await api(h,owner,"/api/centers",{method:"POST",body:{name:`Test ${kind} facility`,kind,district:"Dhaka",address:"PRIVATE facility address",phone:"+8801700000000",email:owner.email,hours:"By appointment",categories:["computers","phones"],capacityKg:100}});
  assert.equal(result.status,201,result.text);
  const approved=await api(h,h.admin,`/api/admin/centers/${result.json.data.id}`,{method:"PATCH",body:{status:"approved"}});
  assert.equal(approved.status,200,approved.text);
  return approved.json.data;
}
export async function assign(h,item,center,stage="collection"){const result=await api(h,h.admin,"/api/assignments",{method:"POST",body:{submissionId:item.id,centerId:center.id,stage,note:"PRIVATE routing note"}});assert.equal(result.status,201,result.text);return result.json.data;}
export async function advance(h,owner,assignment,action){const result=await api(h,owner,`/api/assignments/${assignment.id}`,{method:"PATCH",body:{action}});assert.equal(result.status,200,result.text);return result.json.data;}
export const png=()=>Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jfZkAAAAASUVORK5CYII=","base64"));
