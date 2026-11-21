import { CATEGORIES, CATEGORY_NAMES, CONDITIONS, STATUSES } from "./contracts.ts";
import type { User, Submission, Center, Assignment, Role, Dashboard, WasteCategory, ManagedArticle } from "./contracts.ts";
import { articles as builtinArticles } from "../content/articles.ts";
import { ApiError } from "./api-errors.ts";
import {bodyJson,boundedBody} from "./request-body.ts";
import {handleTraceability} from "./traceability.ts";

/** Supplied by the server's authenticated gateway, including its verified email. */
export type Identity = {userId:string;email:string;displayName:string;fullName?:string|null};
type DbResult<T = Record<string,unknown>> = {results:T[];success?:boolean;meta?:{changes?:number}};
export type Statement = {bind(...values:unknown[]):Statement;first<T = Record<string,unknown>>():Promise<T|null>;all<T = Record<string,unknown>>():Promise<DbResult<T>>;run():Promise<DbResult>};
export type Database = {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<DbResult[]>};
export type Bucket = {put(key:string,value:ArrayBuffer,options?:unknown):Promise<unknown>;get(key:string):Promise<{body:ReadableStream;httpMetadata?:{contentType?:string}}|null>;delete(key:string):Promise<unknown>};
export type ApiEnv = {DB?:Database;BUCKET?:Bucket;ECOCIRCUIT_ADMIN_EMAIL?:string};
type Obj = Record<string,unknown>;
type InternalSubmission = Submission & {version:number;mutationToken:string};
const USER = "id,email,name,phone,district,role,created_at AS createdAt";
const SUBMISSION = "s.id,s.user_id AS userId,s.title,s.category,s.condition,s.quantity,s.estimated_weight_kg AS estimatedWeightKg,s.description,s.method,s.district,s.address,s.center_id AS centerId,s.status,s.version,s.mutation_token AS mutationToken,s.created_at AS createdAt,s.updated_at AS updatedAt";
const CENTER = "id,owner_id AS ownerId,name,kind,district,address,phone,email,hours,categories,capacity_kg AS capacityKg,status,created_at AS createdAt";
const ASSIGNMENT = "a.id,a.submission_id AS submissionId,a.center_id AS centerId,a.stage,a.status,a.note,a.created_at AS createdAt,s.title,s.category,s.quantity,s.district,s.address,s.status AS submissionStatus,s.estimated_weight_kg AS estimatedWeightKg,c.name AS centerName,c.owner_id AS centerOwnerId,c.status AS centerStatus";
const PROCESSING = "id,submission_id AS submissionId,assignment_id AS assignmentId,measured_weight_kg AS measuredWeightKg,reused_units AS reusedUnits,refurbished_units AS refurbishedUnits,reused_kg AS reusedKg,refurbished_kg AS refurbishedKg,recycled_kg AS recycledKg,disposed_kg AS disposedKg,note,created_at AS createdAt";
const ARTICLE="id,slug,title,category,excerpt,read_minutes AS readMinutes,body,sources,published,updated_at AS updatedAt";
type ArticleRow=Omit<ManagedArticle,"body"|"sources"|"published">&{body:string;sources:string;published:number};
const WRITE_METHODS = new Set(["POST","PATCH","PUT","DELETE"]);
const SECURITY_HEADERS = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"};
const roles:Role[] = ["consumer","collector","recycler","admin"];
function fail(status:number,code:string,message:string):never {throw new ApiError(status,code,message);}
function json(data:unknown,status=200){return Response.json({data},{status,headers:SECURITY_HEADERS});}
function now(){return new Date().toISOString();}
function uuid(){return crypto.randomUUID();}
function stringValue(body:Obj,key:string,max:number,min=0):string {const value=body[key];if(typeof value!=="string" || value.trim().length<min || value.length>max)fail(422,"VALIDATION",`${key} must be text between ${min} and ${max} characters.`);return value.trim();}
function optionalText(body:Obj,key:string,max:number){return body[key]===undefined?"":stringValue(body,key,max);}
function numberValue(body:Obj,key:string,min:number,max:number,integer=false):number {const value=body[key];if(typeof value!=="number" || !Number.isFinite(value) || value<min || value>max || (integer && !Number.isInteger(value)))fail(422,"VALIDATION",`${key} must be ${integer?"an integer":"a number"} between ${min} and ${max}.`);return value;}
function choice<T extends string>(body:Obj,key:string,values:readonly T[]):T {const v=body[key];if(typeof v!=="string"||!values.includes(v as T))fail(422,"VALIDATION",`${key} has an unsupported value.`);return v as T;}
function idValue(value:string){if(!/^[a-zA-Z0-9_-]{1,128}$/.test(value))fail(404,"NOT_FOUND","Record not found.");return value;}
function booleanValue(body:Obj,key:string){const value=body[key];if(typeof value!=="boolean")fail(422,"VALIDATION",`${key} must be true or false.`);return value;}
function slugValue(body:Obj,key:string,max=100){const value=stringValue(body,key,max,1);if(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(value))fail(422,"VALIDATION",`${key} must use lowercase letters, digits, and single hyphens.`);return value;}
function publicSubmission(s:InternalSubmission):Submission {const publicFields:Submission&{version?:number;mutationToken?:string}={...s};delete publicFields.version;delete publicFields.mutationToken;return publicFields;}
function centerRow(row:Center):Center {return {...row,categories:typeof row.categories==="string"?JSON.parse(row.categories):row.categories};}

export async function handleApi(request:Request,env:ApiEnv,identity:Identity|null):Promise<Response> {
  try {
    const url=new URL(request.url);const path=url.pathname.replace(/\/$/,"");
    if(WRITE_METHODS.has(request.method)){const origin=request.headers.get("origin");if((origin&&origin!==url.origin)||request.headers.get("sec-fetch-site")==="cross-site")fail(403,"CSRF","This request must originate from EcoCircuit.");}
    if(path==="/api/me"&&request.method==="GET"&&!identity)return json({user:null});
    if(!env.DB)fail(503,"STORAGE_UNAVAILABLE","The database is unavailable. Apply the migrations and check the DB binding.");
    const api=new Api(request,env,identity,url);await api.initialize();return await api.route(path);
  } catch(error) {
    if(error instanceof ApiError)return Response.json({error:{code:error.code,message:error.message,...(error.fields?{fields:error.fields}:{})}},{status:error.status,headers:SECURITY_HEADERS});
    const message=error instanceof Error?error.message:String(error);
    if(/UNIQUE constraint failed|SQLITE_CONSTRAINT|constraint failed/i.test(message))return Response.json({error:{code:"CONFLICT",message:"This record changed or conflicts with an existing operation. Refresh and try again."}},{status:409,headers:SECURITY_HEADERS});
    console.error("EcoCircuit API failure",{type:error instanceof Error?error.name:"unknown"});return Response.json({error:{code:"INTERNAL",message:"The request could not be completed. Please try again."}},{status:500,headers:SECURITY_HEADERS});
  }
}

class Api {
  request:Request;env:ApiEnv;identity:Identity|null;url:URL;db:Database;user:User|null=null;
  constructor(request:Request,env:ApiEnv,identity:Identity|null,url:URL){this.request=request;this.env=env;this.identity=identity;this.url=url;this.db=env.DB!;}
  stmt(sql:string,...values:unknown[]){return this.db.prepare(sql).bind(...values);}
  async first<T>(sql:string,...values:unknown[]){return this.stmt(sql,...values).first<T>();}
  async all<T>(sql:string,...values:unknown[]){return (await this.stmt(sql,...values).all<T>()).results;}
  actor(...allowed:Role[]):User {if(!this.user)fail(401,"UNAUTHENTICATED","Sign in to continue.");if(allowed.length&&!allowed.includes(this.user.role))fail(403,"FORBIDDEN","Your role does not permit this action.");return this.user;}
  audit(action:string,entityType:string,entityId:string,detail=""){return this.stmt("INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,detail,created_at) VALUES (?,?,?,?,?,?,?)",uuid(),this.actor().id,action,entityType,entityId,detail,now());}
  notification(userId:string,title:string,message:string,submissionId:string|null=null){return this.stmt("INSERT INTO notifications (id,user_id,title,message,submission_id,created_at) VALUES (?,?,?,?,?,?)",uuid(),userId,title,message,submissionId,now());}
  guardedAudit(token:string,action:string,entityId:string,detail=""){return this.stmt("INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,detail,created_at) SELECT ?,?,?,?,?,?,? FROM submissions WHERE mutation_token=?",uuid(),this.actor().id,action,"submission",entityId,detail,now(),token);}
  guardedNotice(token:string,userId:string,title:string,message:string,submissionId:string){return this.stmt("INSERT INTO notifications (id,user_id,title,message,submission_id,created_at) SELECT ?,?,?,?,?,? FROM submissions WHERE mutation_token=?",uuid(),userId,title,message,submissionId,now(),token);}
  // Used consecutively after a conditional single-row UPDATE in one D1 batch.
  // A failed UPDATE yields zero audit rows and then zero notification rows.
  auditAfterChange(action:string,entityType:string,entityId:string,detail=""){return this.stmt("INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,detail,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()>0",uuid(),this.actor().id,action,entityType,entityId,detail,now());}
  noticeAfterChange(userId:string,title:string,message:string,submissionId:string|null=null){return this.stmt("INSERT INTO notifications (id,user_id,title,message,submission_id,created_at) SELECT ?,?,?,?,?,? WHERE changes()>0",uuid(),userId,title,message,submissionId,now());}
  async initialize(){
    if(!this.identity)return;
    const {userId,displayName}=this.identity,stamp=now();
    const email=this.identity.email.trim().toLowerCase();
    const configured=this.env.ECOCIRCUIT_ADMIN_EMAIL?.trim().toLowerCase();
    const isOwner=Boolean(configured && email===configured);
    // The provider subject owns the account. Another subject reporting the same
    // verified mailbox cannot displace the current administrator.
    const initialRole=isOwner
      ? "CASE WHEN EXISTS (SELECT 1 FROM users WHERE role='admin' AND id<>?) THEN 'consumer' ELSE 'admin' END"
      : "'consumer'";
    const synchronize=this.stmt(`INSERT INTO users (id,email,name,role,created_at,updated_at)
      VALUES (?,?,?,${initialRole},?,?)
      ON CONFLICT(id) DO UPDATE SET email=excluded.email,
        role=CASE WHEN users.role='admin' OR excluded.role='admin' THEN excluded.role ELSE users.role END,
        updated_at=excluded.updated_at
      WHERE users.email<>excluded.email OR (users.role='admin')<>(excluded.role='admin')`,
      userId,email,displayName.slice(0,100),...(isOwner?[userId]:[]),stamp,stamp);
    if(isOwner){
      // Reconcile roles from older releases or an ownership configuration change
      // before granting the verified account access. Both writes commit together.
      await this.db.batch([
        this.stmt(`UPDATE users SET role='consumer',updated_at=? WHERE role='admin' AND id NOT IN
          (SELECT id FROM users WHERE role='admin' AND lower(trim(email))=? ORDER BY created_at,id LIMIT 1)`,
          stamp,email),
        synchronize,
      ]);
    }else{
      await synchronize.run();
    }
    this.user=await this.first<User>(`SELECT ${USER} FROM users WHERE id=?`,userId);
    if(this.user?.role==="admin"&&!isOwner)this.user={...this.user,role:"consumer"};
    if(WRITE_METHODS.has(this.request.method)){const window=Math.floor(Date.now()/60000),key=this.identity.userId;const rate=await this.first<{count:number}>("INSERT INTO rate_limits (key,window,count) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN window=excluded.window THEN count+1 ELSE 1 END,window=excluded.window RETURNING count",key,window);if(rate&&rate.count>40)fail(429,"RATE_LIMIT","Too many changes. Please wait a minute and try again.");}
  }
  async route(path:string):Promise<Response> {
    const method=this.request.method;
    const traced=await handleTraceability({request:this.request,url:this.url,db:this.db,bucket:this.env.BUCKET,user:this.user,authorizeSubmission:async id=>publicSubmission(await this.submission(id))},path);
    if(traced)return traced;
    if(path==="/api/me"){if(method==="GET")return json({user:this.user});if(method==="PATCH")return this.updateProfile();}
    if(path==="/api/dashboard"&&method==="GET"){this.actor();return json(await this.dashboard(false));}
    if(path==="/api/impact"&&method==="GET")return json(await this.dashboard(true));
    if(path==="/api/categories"&&method==="GET")return json(await this.loadCategories(this.user?.role==="admin"));
    if(path==="/api/articles"&&method==="GET")return json(await this.loadArticles(false));
    if(path==="/api/admin/categories"&&method==="POST"){this.actor("admin");return this.saveCategory();}
    const categoryMatch=path.match(/^\/api\/admin\/categories\/([^/]+)$/);
    if(categoryMatch&&method==="PATCH"){this.actor("admin");return this.saveCategory(idValue(categoryMatch[1]));}
    if(path==="/api/admin/articles"){this.actor("admin");if(method==="GET")return json(await this.loadArticles(true));if(method==="POST")return this.saveArticle();}
    const articleMatch=path.match(/^\/api\/admin\/articles\/([^/]+)$/);
    if(articleMatch&&method==="PATCH"){this.actor("admin");return this.saveArticle(idValue(articleMatch[1]));}
    if(path==="/api/submissions"){this.actor();if(method==="GET")return this.listSubmissions();if(method==="POST")return this.createSubmission();}
    const submissionMatch=path.match(/^\/api\/submissions\/([^/]+)$/);
    if(submissionMatch){this.actor();const id=idValue(submissionMatch[1]);if(method==="GET")return this.detail(id);if(method==="PATCH")return this.cancel(id);}
    const uploadMatch=path.match(/^\/api\/submissions\/([^/]+)\/images$/);
    if(uploadMatch&&method==="POST"){this.actor();return this.upload(idValue(uploadMatch[1]));}
    const imageMatch=path.match(/^\/api\/images\/([^/]+)$/);
    if(imageMatch&&method==="GET"){this.actor();return this.image(idValue(imageMatch[1]));}
    if(path==="/api/centers"){if(method==="GET")return this.listCenters();if(method==="POST")return this.createCenter();}
    if(path==="/api/assignments"){this.actor("collector","recycler","admin");if(method==="GET")return this.listAssignments();if(method==="POST")return this.assign();}
    const assignmentMatch=path.match(/^\/api\/assignments\/([^/]+)$/);
    if(assignmentMatch&&method==="PATCH"){this.actor("collector","recycler","admin");return this.assignmentAction(idValue(assignmentMatch[1]));}
    if(path==="/api/processing"&&method==="POST")return this.process();
    if(path==="/api/notifications"){this.actor();if(method==="GET")return this.listNotifications();if(method==="PATCH")return this.readNotifications();}
    if(path==="/api/admin"&&method==="GET"){this.actor("admin");return this.admin();}
    const adminUser=path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if(adminUser&&method==="PATCH"){this.actor("admin");return this.changeRole(idValue(adminUser[1]));}
    const adminCenter=path.match(/^\/api\/admin\/centers\/([^/]+)$/);
    if(adminCenter&&method==="PATCH"){this.actor("admin");return this.reviewCenter(idValue(adminCenter[1]));}
    if(path==="/api/research/export"&&method==="GET"){this.actor("admin");return this.exportData();}
    fail(404,"NOT_FOUND","API resource not found.");
  }
  async loadCategories(includeDisabled=false):Promise<WasteCategory[]>{
    const merged=new Map<string,WasteCategory>(CATEGORIES.map(id=>[id,{id,name:CATEGORY_NAMES[id],enabled:true}]));
    const stored=await this.all<{id:string;name:string;active:number}>("SELECT id,name,active FROM categories ORDER BY id LIMIT 200");
    for(const row of stored)merged.set(row.id,{id:row.id,name:row.name,enabled:row.active===1});
    return [...merged.values()].filter(row=>includeDisabled||row.enabled);
  }
  async enabledCategory(value:string){if(!(await this.loadCategories()).some(row=>row.id===value))fail(422,"VALIDATION","Choose an enabled device category.");return value;}
  categoryGuard(value:string){return {sql:"coalesce((SELECT active FROM categories WHERE id=?),?)=1",values:[value,CATEGORIES.some(id=>id===value)?1:0]};}
  async saveCategory(id?:string){
    this.actor("admin");const body=await bodyJson(this.request),all=await this.loadCategories(true),name=stringValue(body,"name",100,2),enabled=booleanValue(body,"enabled");
    const categoryId=id??slugValue(body,"id",64),existing=all.find(row=>row.id===categoryId);
    if(id&&!existing)fail(404,"NOT_FOUND","Category not found.");if(!id&&existing)fail(409,"CONFLICT","This category already exists. Edit it instead.");
    if(!id){const count=await this.first<{n:number}>("SELECT count(*) AS n FROM categories");if((count?.n||0)>=200)fail(409,"CATEGORY_LIMIT","The category limit has been reached.");}
    const result=await this.db.batch([
      this.stmt(`INSERT INTO categories (id,name,active) SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM categories WHERE id=?) OR (SELECT count(*) FROM categories)<200${id?" ON CONFLICT(id) DO UPDATE SET name=excluded.name,active=excluded.active":""}`,categoryId,name,enabled?1:0,categoryId),
      this.auditAfterChange(id?"category.updated":"category.created","category",categoryId,enabled?"enabled":"disabled"),
    ]);
    if(!result[0].meta?.changes)fail(409,"CATEGORY_LIMIT","The category limit has been reached.");
    return json({id:categoryId,name,enabled},id?200:201);
  }
  async loadArticles(includeDrafts=false):Promise<ManagedArticle[]>{
    const merged=new Map<string,ManagedArticle>(builtinArticles.map(article=>[article.id,{...article,published:true}]));
    const rows=await this.all<ArticleRow>(`SELECT ${ARTICLE} FROM educational_articles ORDER BY updated_at DESC LIMIT 100`);
    for(const row of rows)merged.set(row.id,{...merged.get(row.id),...row,body:JSON.parse(row.body),sources:JSON.parse(row.sources),published:row.published===1});
    return [...merged.values()].filter(article=>includeDrafts||article.published);
  }
  validateArticle(body:Obj){
    const slug=slugValue(body,"slug"),title=stringValue(body,"title",200,3),category=stringValue(body,"category",80,2),excerpt=stringValue(body,"excerpt",500,10),readMinutes=numberValue(body,"readMinutes",1,60,true),published=booleanValue(body,"published");
    if(!Array.isArray(body.body)||body.body.length<1||body.body.length>50||body.body.some(paragraph=>typeof paragraph!=="string"||paragraph.trim().length<1||paragraph.length>4000))fail(422,"VALIDATION","Body must contain 1–50 nonempty text paragraphs of at most 4,000 characters each.");
    const paragraphs=(body.body as string[]).map(paragraph=>paragraph.trim());if(paragraphs.join("").length>40000)fail(422,"VALIDATION","Article body exceeds 40,000 characters.");
    if(!Array.isArray(body.sources)||body.sources.length<1||body.sources.length>8)fail(422,"VALIDATION","Provide 1–8 sources.");
    const sources=body.sources.map(value=>{
      if(!value||typeof value!=="object"||Array.isArray(value))fail(422,"VALIDATION","Each source needs a label and HTTPS URL.");
      const source=value as Obj,label=stringValue(source,"label",160,2),url=stringValue(source,"url",2048,8);let parsed:URL;
      try{parsed=new URL(url);}catch{fail(422,"VALIDATION","Sources must use valid HTTPS URLs.");}
      if(parsed.protocol!=="https:"||!parsed.hostname||parsed.username||parsed.password)fail(422,"VALIDATION","Sources must use HTTPS URLs without embedded credentials.");
      return {label,url:parsed.href};
    });
    return {slug,title,category,excerpt,readMinutes,published,body:paragraphs,sources};
  }
  async saveArticle(id?:string){
    const actor=this.actor("admin"),body=await bodyJson(this.request),value=this.validateArticle(body),all=await this.loadArticles(true),existing=id?all.find(article=>article.id===id):undefined;
    if(id&&!existing)fail(404,"NOT_FOUND","Article not found.");if(existing&&value.slug!==existing.slug)fail(422,"VALIDATION","An existing article's slug cannot change.");
    const articleId=id??value.slug;if(!id&&all.some(article=>article.id===articleId||article.slug===value.slug))fail(409,"CONFLICT","An article with this identifier or slug already exists.");
    if(!id){const count=await this.first<{n:number}>("SELECT count(*) AS n FROM educational_articles");if((count?.n||0)>=100)fail(409,"ARTICLE_LIMIT","The article limit has been reached.");}
    const stamp=now();
    const result=await this.db.batch([
      this.stmt(`INSERT INTO educational_articles (id,slug,title,category,excerpt,read_minutes,body,sources,published,created_by,updated_by,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM educational_articles WHERE id=?) OR (SELECT count(*) FROM educational_articles)<100${id?" ON CONFLICT(id) DO UPDATE SET title=excluded.title,category=excluded.category,excerpt=excluded.excerpt,read_minutes=excluded.read_minutes,body=excluded.body,sources=excluded.sources,published=excluded.published,updated_by=excluded.updated_by,updated_at=excluded.updated_at":""}`,articleId,value.slug,value.title,value.category,value.excerpt,value.readMinutes,JSON.stringify(value.body),JSON.stringify(value.sources),value.published?1:0,actor.id,actor.id,stamp,stamp,articleId),
      this.auditAfterChange(id?"article.updated":"article.created","article",articleId,value.published?"published":"draft"),
    ]);
    if(!result[0].meta?.changes)fail(409,"ARTICLE_LIMIT","The article limit has been reached.");
    return json({...existing,...value,id:articleId,updatedAt:stamp},id?200:201);
  }
  async updateProfile(){const user=this.actor(),body=await bodyJson(this.request);const name=stringValue(body,"name",100,2),phone=optionalText(body,"phone",30),district=optionalText(body,"district",80);await this.db.batch([this.stmt("UPDATE users SET name=?,phone=?,district=?,updated_at=? WHERE id=?",name,phone,district,now(),user.id),this.audit("profile.updated","user",user.id)]);return json({user:await this.first<User>(`SELECT ${USER} FROM users WHERE id=?`,user.id)});}
  visibility(alias="s"):{sql:string;values:unknown[]} {const user=this.actor();if(user.role==="admin")return {sql:"1=1",values:[]};if(user.role==="consumer")return {sql:`${alias}.user_id=?`,values:[user.id]};return {sql:`(${alias}.user_id=? OR EXISTS (SELECT 1 FROM assignments av JOIN centers cv ON cv.id=av.center_id WHERE av.submission_id=${alias}.id AND av.status<>'rejected' AND cv.owner_id=? AND cv.status='approved'))`,values:[user.id,user.id]};}
  async submission(id:string):Promise<InternalSubmission>{const v=this.visibility();const s=await this.first<InternalSubmission>(`SELECT ${SUBMISSION} FROM submissions s WHERE s.id=? AND ${v.sql}`,id,...v.values);if(!s)fail(404,"NOT_FOUND","Submission not found.");return s;}
  async listSubmissions(){const v=this.visibility(),where=[v.sql],values=[...v.values];const search=(this.url.searchParams.get("search")||"").slice(0,100),status=this.url.searchParams.get("status");if(search){where.push("(s.title LIKE ? ESCAPE '\\' OR s.id LIKE ? ESCAPE '\\')");const escaped=search.replace(/[\\%_]/g,"\\$&");values.push(`%${escaped}%`,`%${escaped}%`);}if(status){if(!STATUSES.includes(status as typeof STATUSES[number]))fail(422,"VALIDATION","Unknown status filter.");where.push("s.status=?");values.push(status);}const page=Math.max(1,Math.min(10000,Number(this.url.searchParams.get("page"))||1)),limit=Math.max(1,Math.min(100,Number(this.url.searchParams.get("limit"))||20));if(!Number.isInteger(page)||!Number.isInteger(limit))fail(422,"VALIDATION","Pagination requires integers.");const total=await this.first<{total:number}>(`SELECT count(*) AS total FROM submissions s WHERE ${where.join(" AND ")}`,...values);const rows=await this.all<InternalSubmission>(`SELECT ${SUBMISSION},(SELECT count(*) FROM submission_images im WHERE im.submission_id=s.id) AS imageCount FROM submissions s WHERE ${where.join(" AND ")} ORDER BY s.created_at DESC,s.id LIMIT ? OFFSET ?`,...values,limit,(page-1)*limit);return json({items:rows.map(publicSubmission),total:total?.total||0,page,limit});}
  async createSubmission(){
    const user=this.actor(),body=await bodyJson(this.request);
    const title=stringValue(body,"title",120,3),category=await this.enabledCategory(stringValue(body,"category",64,1)),condition=choice(body,"condition",CONDITIONS),quantity=numberValue(body,"quantity",1,1000,true),weight=numberValue(body,"estimatedWeightKg",0.001,100000),description=stringValue(body,"description",4000,0),method=choice(body,"method",["pickup","dropoff"]),district=stringValue(body,"district",80,2),address=stringValue(body,"address",500,5);
    let centerId:string|null=null;if(body.centerId){centerId=stringValue(body,"centerId",128,1);const center=await this.first<Center>(`SELECT ${CENTER} FROM centers WHERE id=? AND status='approved' AND kind='collection'`,centerId);if(!center)fail(422,"VALIDATION","Choose an approved collection center.");if(!centerRow(center).categories.includes(category))fail(422,"VALIDATION","This center does not accept the category.");}
    const id=uuid(),stamp=now(),guard=this.categoryGuard(category);
    const result=await this.db.batch([
      this.stmt(`INSERT INTO submissions (id,user_id,title,category,condition,quantity,estimated_weight_kg,description,method,district,address,center_id,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'submitted',?,? WHERE ${guard.sql} AND (? IS NULL OR EXISTS (SELECT 1 FROM centers WHERE id=? AND status='approved' AND kind='collection'))`,id,user.id,title,category,condition,quantity,weight,description,method,district,address,centerId,stamp,stamp,...guard.values,centerId,centerId),
      this.auditAfterChange("submission.created","submission",id),this.noticeAfterChange(user.id,"Submission received",`Your ${title} request is awaiting assignment.`,id),
    ]);
    if(!result[0].meta?.changes)fail(409,"CONFLICT","The category or collection center changed. Refresh and try again.");
    return json(publicSubmission(await this.submission(id)),201);
  }
  async detail(id:string){const s=await this.submission(id);const assignments=await this.all<Assignment>(`SELECT ${ASSIGNMENT} FROM assignments a JOIN submissions s ON s.id=a.submission_id JOIN centers c ON c.id=a.center_id WHERE s.id=? ORDER BY a.created_at`,id);const processing=await this.first(`SELECT ${PROCESSING} FROM processing_records WHERE submission_id=?`,id);const images=await this.all<{id:string}>("SELECT id FROM submission_images WHERE submission_id=? ORDER BY slot",id);return json({submission:publicSubmission(s),assignments,processing,images:images.map(i=>({id:i.id,url:`/api/images/${i.id}`}))});}
  async transition(s:InternalSubmission,status:string,action:string,extras?:((token:string)=>Statement[]),guard:{sql:string;values:unknown[]}={sql:"1=1",values:[]}){const token=uuid(),additional=extras?extras(token):[];const result=await this.db.batch([this.stmt(`UPDATE submissions SET status=?,version=version+1,mutation_token=?,updated_at=? WHERE id=? AND version=? AND status=? AND (${guard.sql})`,status,token,now(),s.id,s.version,s.status,...guard.values),...additional,this.guardedAudit(token,action,s.id),this.guardedNotice(token,s.userId,"Request updated",`${s.title}: ${status}.`,s.id)]);if(!result[0].meta?.changes)fail(409,"CONFLICT","This request or facility changed. Refresh and try again.");
    // The caller already authorized s before the guarded mutation. Rejection
    // revokes an operator's future reads, but must still return this write's
    // successful result rather than failing its post-commit visibility check.
    return publicSubmission((await this.first<InternalSubmission>(`SELECT ${SUBMISSION} FROM submissions s WHERE s.id=?`,s.id))!);
  }
  async cancel(id:string){const body=await bodyJson(this.request);choice(body,"action",["cancel"]);const s=await this.submission(id);if(s.userId!==this.actor().id&&this.user?.role!=="admin")fail(403,"FORBIDDEN","Only the owner or administrator can cancel this request.");if(!["submitted","assigned"].includes(s.status))fail(409,"INVALID_STATE","Only requests awaiting collection can be cancelled.");return json(await this.transition(s,"cancelled","submission.cancelled",token=>[this.stmt("UPDATE assignments SET status='rejected',note='Request cancelled',updated_at=? WHERE submission_id=? AND status IN ('pending','accepted') AND EXISTS (SELECT 1 FROM submissions WHERE mutation_token=?)",now(),id,token)]));}
  async listCenters(){const values:unknown[]=[],where:string[]=[];if(this.user?.role==="admin")where.push("1=1");else if(this.user){where.push("(status='approved' OR owner_id=?)");values.push(this.user.id);}else where.push("status='approved'");const district=this.url.searchParams.get("district"),kind=this.url.searchParams.get("kind");if(district){where.push("district LIKE ?");values.push(`%${district.slice(0,80).replace(/[%_]/g,"")}%`);}if(kind){if(!["collection","recycling"].includes(kind))fail(422,"VALIDATION","Unknown center kind.");where.push("kind=?");values.push(kind);}const centers=await this.all<Center>(`SELECT ${CENTER} FROM centers WHERE ${where.join(" AND ")} ORDER BY name LIMIT 200`,...values);return json(centers.map(row=>{const center=centerRow(row);return this.user?.role==="admin"||center.ownerId===this.user?.id?center:{...center,ownerId:""};}));}
  async createCenter(){
    const user=this.actor(),body=await bodyJson(this.request),name=stringValue(body,"name",150,3),kind=choice(body,"kind",["collection","recycling"]),district=stringValue(body,"district",80,2),address=stringValue(body,"address",500,5),phone=stringValue(body,"phone",30,5),email=stringValue(body,"email",200,3),hours=stringValue(body,"hours",200,3),capacity=numberValue(body,"capacityKg",0,10000000);
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(422,"VALIDATION","Enter a valid contact email.");
    const enabled=new Set((await this.loadCategories()).map(category=>category.id));
    if(!Array.isArray(body.categories)||!body.categories.length||body.categories.length>32||!body.categories.every(category=>typeof category==="string"&&enabled.has(category)))fail(422,"VALIDATION","Select 1–32 enabled accepted device categories.");
    const accepted=[...new Set(body.categories as string[])],guards=accepted.map(category=>this.categoryGuard(category));
    if((user.role==="collector"&&kind!=="collection")||(user.role==="recycler"&&kind!=="recycling"))fail(409,"ROLE_CONFLICT","Your account operates another kind of facility. Ask an administrator to review your role.");
    const pending=await this.first<{n:number}>("SELECT count(*) AS n FROM centers WHERE owner_id=? AND status='pending'",user.id);if((pending?.n||0)>=3)fail(409,"APPLICATION_LIMIT","You already have three pending applications.");
    const id=uuid(),stamp=now(),result=await this.db.batch([
      this.stmt(`INSERT INTO centers (id,owner_id,name,kind,district,address,phone,email,hours,categories,capacity_kg,status,created_at,updated_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,'pending',?,? WHERE ${guards.map(guard=>`(${guard.sql})`).join(" AND ")} AND (SELECT count(*) FROM centers WHERE owner_id=? AND status='pending')<3`,id,user.id,name,kind,district,address,phone,email,hours,JSON.stringify(accepted),capacity,stamp,stamp,...guards.flatMap(guard=>guard.values),user.id),
      this.auditAfterChange("center.applied","center",id),this.noticeAfterChange(user.id,"Facility application received",`${name} is awaiting administrator review.`),
    ]);
    if(!result[0].meta?.changes){const current=await this.first<{n:number}>("SELECT count(*) AS n FROM centers WHERE owner_id=? AND status='pending'",user.id);if((current?.n||0)>=3)fail(409,"APPLICATION_LIMIT","You already have three pending applications.");fail(409,"CONFLICT","An accepted category changed. Refresh and try again.");}
    return json(centerRow((await this.first<Center>(`SELECT ${CENTER} FROM centers WHERE id=?`,id))!),201);
  }
  async listAssignments(){const user=this.actor("collector","recycler","admin");const rows=await this.all<Assignment>(`SELECT ${ASSIGNMENT} FROM assignments a JOIN submissions s ON s.id=a.submission_id JOIN centers c ON c.id=a.center_id ${user.role==="admin"?"":"WHERE c.owner_id=? AND c.status='approved' AND a.status<>'rejected'"} ORDER BY a.created_at DESC LIMIT 200`,...(user.role==="admin"?[]:[user.id]));return json(rows);}
  async assign(){
    this.actor("admin");const body=await bodyJson(this.request),submissionId=stringValue(body,"submissionId",128,1),centerId=stringValue(body,"centerId",128,1),stage=choice(body,"stage",["collection","recycling"]),note=optionalText(body,"note",1000);
    const s=await this.submission(submissionId),center=await this.first<Center>(`SELECT ${CENTER} FROM centers WHERE id=? AND status='approved'`,centerId);
    if(!center)fail(422,"VALIDATION","Choose an approved facility.");if(center.kind!==stage)fail(422,"VALIDATION","This facility cannot perform that stage.");if(!centerRow(center).categories.includes(s.category))fail(422,"VALIDATION","This facility does not accept the category.");if((stage==="collection"&&s.status!=="submitted")||(stage==="recycling"&&s.status!=="collected"))fail(409,"INVALID_STATE","The request is not eligible for this assignment.");
    const id=uuid(),stamp=now(),operatorRole=stage==="collection"?"collector":"recycler";
    // Validate facility approval and its operator's role again inside the same
    // atomic batch that creates the assignment, after any competing review.
    await this.transition(s,stage==="collection"?"assigned":"collected","assignment.created",token=>[
      this.stmt("INSERT INTO assignments (id,submission_id,center_id,stage,status,note,created_by,created_at,updated_at) SELECT ?,?,?,?,'pending',?,?,?,? FROM submissions WHERE mutation_token=?",id,s.id,centerId,stage,note,this.actor().id,stamp,stamp,token),
      this.guardedNotice(token,center.ownerId,"New assignment",`${s.title} is ready for your review.`,s.id),
    ],{sql:"EXISTS (SELECT 1 FROM centers c JOIN users u ON u.id=c.owner_id WHERE c.id=? AND c.status='approved' AND c.kind=? AND u.role IN (?,'admin'))",values:[centerId,stage,operatorRole]});
    return json(await this.first(`SELECT ${ASSIGNMENT} FROM assignments a JOIN submissions s ON s.id=a.submission_id JOIN centers c ON c.id=a.center_id WHERE a.id=?`,id),201);
  }
  async getAssignment(id:string){const a=await this.first<Assignment&{centerOwnerId:string;centerStatus:string}>(`SELECT ${ASSIGNMENT} FROM assignments a JOIN submissions s ON s.id=a.submission_id JOIN centers c ON c.id=a.center_id WHERE a.id=?`,id);const user=this.actor("collector","recycler","admin");if(!a||(user.role!=="admin"&&(a.centerOwnerId!==user.id||a.centerStatus!=="approved"||a.status==="rejected")))fail(404,"NOT_FOUND","Assignment not found.");if(user.role!=="admin"&&((a.stage==="collection"&&user.role!=="collector")||(a.stage==="recycling"&&user.role!=="recycler")))fail(403,"FORBIDDEN","Your role does not permit this stage.");return a;}
  async assignmentAction(id:string){const body=await bodyJson(this.request),action=choice(body,"action",["accept","reject","collect","start-processing"]),note=optionalText(body,"note",1000);const a=await this.getAssignment(id),s=await this.submission(a.submissionId);let assignmentStatus:string,status:string=s.status;
    if(action==="accept"||action==="reject"){if(a.status!=="pending"||!((a.stage==="collection"&&s.status==="assigned")||(a.stage==="recycling"&&s.status==="collected")))fail(409,"INVALID_STATE","Only pending assignments can be accepted or rejected.");assignmentStatus=action==="accept"?"accepted":"rejected";if(action==="reject")status=a.stage==="collection"?"submitted":"collected";}
    else if(action==="collect"){if(a.stage!=="collection"||a.status!=="accepted"||s.status!=="assigned")fail(409,"INVALID_STATE","Accept the collection assignment before completing collection.");assignmentStatus="completed";status="collected";}
    else {if(a.stage!=="recycling"||a.status!=="accepted"||s.status!=="collected")fail(409,"INVALID_STATE","Accept the recycling assignment before starting processing.");assignmentStatus="accepted";status="processing";}
    await this.transition(s,status,`assignment.${action}`,token=>[this.stmt("UPDATE assignments SET status=?,note=?,updated_at=? WHERE id=? AND status=? AND EXISTS (SELECT 1 FROM submissions WHERE mutation_token=?)",assignmentStatus,note||a.note,now(),id,a.status,token)]);return json(await this.first(`SELECT ${ASSIGNMENT} FROM assignments a JOIN submissions s ON s.id=a.submission_id JOIN centers c ON c.id=a.center_id WHERE a.id=?`,id));
  }
  async process(){this.actor("recycler","admin");const body=await bodyJson(this.request),assignmentId=stringValue(body,"assignmentId",128,1),a=await this.getAssignment(assignmentId),s=await this.submission(a.submissionId);if(a.stage!=="recycling"||a.status!=="accepted"||s.status!=="processing")fail(409,"INVALID_STATE","Processing must be started on an accepted recycling assignment.");const measured=numberValue(body,"measuredWeightKg",0.001,100000),reusedUnits=numberValue(body,"reusedUnits",0,1000,true),refurbishedUnits=numberValue(body,"refurbishedUnits",0,1000,true),reused=numberValue(body,"reusedKg",0,100000),refurbished=numberValue(body,"refurbishedKg",0,100000),recycled=numberValue(body,"recycledKg",0,100000),disposed=numberValue(body,"disposedKg",0,100000),note=stringValue(body,"note",2000,3);if(reusedUnits+refurbishedUnits>s.quantity)fail(422,"MASS_BALANCE","Recovered device counts exceed the submitted quantity.");if(Math.abs(measured-reused-refurbished-recycled-disposed)>0.01)fail(422,"MASS_BALANCE","Outcome weights must add up to measured weight within 0.01 kg.");if((reusedUnits===0)!==(reused===0)||(refurbishedUnits===0)!==(refurbished===0))fail(422,"MASS_BALANCE","Reuse and refurbishment counts must agree with their weights.");const id=uuid(),stamp=now();await this.transition(s,"completed","processing.completed",token=>[this.stmt("INSERT INTO processing_records (id,submission_id,assignment_id,actor_id,measured_weight_kg,reused_units,refurbished_units,reused_kg,refurbished_kg,recycled_kg,disposed_kg,note,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? FROM submissions WHERE mutation_token=?",id,s.id,a.id,this.actor().id,measured,reusedUnits,refurbishedUnits,reused,refurbished,recycled,disposed,note,stamp,token),this.stmt("UPDATE assignments SET status='completed',updated_at=? WHERE id=? AND EXISTS (SELECT 1 FROM submissions WHERE mutation_token=?)",stamp,a.id,token)]);return json(await this.first(`SELECT ${PROCESSING} FROM processing_records WHERE id=?`,id),201);}
  async listNotifications(){const user=this.actor();const items=await this.all("SELECT id,title,message,submission_id AS submissionId,read_at AS readAt,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100",user.id),count=await this.first<{n:number}>("SELECT count(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL",user.id);return json({items,unread:count?.n||0});}
  async readNotifications(){const user=this.actor(),body=await bodyJson(this.request);if(body.id!==undefined){const id=stringValue(body,"id",128,1),n=await this.first("SELECT id FROM notifications WHERE id=? AND user_id=?",id,user.id);if(!n)fail(404,"NOT_FOUND","Notification not found.");await this.stmt("UPDATE notifications SET read_at=? WHERE id=? AND user_id=? AND read_at IS NULL",now(),id,user.id).run();}else await this.stmt("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",now(),user.id).run();return this.listNotifications();}
  async admin(){this.actor("admin");const [users,centers,submissions,audit,counts]=await Promise.all([this.all<User>(`SELECT ${USER} FROM users ORDER BY created_at DESC LIMIT 200`),this.all<Center>(`SELECT ${CENTER} FROM centers ORDER BY created_at DESC LIMIT 200`),this.all<InternalSubmission>(`SELECT ${SUBMISSION} FROM submissions s ORDER BY s.created_at DESC LIMIT 200`),this.all("SELECT id,actor_id AS actorId,action,entity_type AS entityType,entity_id AS entityId,detail,created_at AS createdAt FROM audit_logs ORDER BY created_at DESC LIMIT 100"),this.first("SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM centers WHERE status='pending') AS pendingCenters,(SELECT count(*) FROM submissions) AS submissions")]);return json({users,centers:centers.map(centerRow),submissions:submissions.map(publicSubmission),audit,counts});}
  async changeRole(id:string){
    const actor=this.actor("admin"),body=await bodyJson(this.request),role=choice(body,"role",roles),target=await this.first<User>(`SELECT ${USER} FROM users WHERE id=?`,id);
    if(!target)fail(404,"NOT_FOUND","User not found.");
    if(role==="admin"&&id!==actor.id)fail(403,"ADMIN_RESERVED","Administrator access is reserved for the configured owner.");
    if(id===actor.id&&role!=="admin")fail(409,"ADMIN_REQUIRED","The configured owner must remain the administrator.");
    if(role===target.role)return json({user:target});
    const active=await this.first<{n:number}>("SELECT count(*) AS n FROM assignments a JOIN centers c ON c.id=a.center_id WHERE c.owner_id=? AND a.status IN ('pending','accepted')",id);
    if(active?.n)fail(409,"ACTIVE_ASSIGNMENTS","Reassign active work before changing this operator role.");
    const result=await this.db.batch([
      this.stmt(`UPDATE users SET role=?,updated_at=? WHERE id=? AND role=? AND role<>'admin'
        AND EXISTS (SELECT 1 FROM users owner WHERE owner.id=? AND owner.role='admin' AND owner.email=?)
        AND NOT EXISTS (SELECT 1 FROM assignments a JOIN centers c ON c.id=a.center_id WHERE c.owner_id=users.id AND a.status IN ('pending','accepted'))`,
        role,now(),id,target.role,actor.id,actor.email),
      this.auditAfterChange("user.role-changed","user",id,`${target.role} -> ${role}`),
      this.noticeAfterChange(id,"Account role updated",`An administrator set your role to ${role}.`),
    ]);
    if(!result[0].meta?.changes)fail(409,"CONFLICT","The account, owner authorization or active assignments changed. Refresh and try again.");
    return json({user:await this.first<User>(`SELECT ${USER} FROM users WHERE id=?`,id)});
  }
  async reviewCenter(id:string){
    this.actor("admin");const body=await bodyJson(this.request),status=choice(body,"status",["approved","rejected"]),center=await this.first<Center>(`SELECT ${CENTER} FROM centers WHERE id=?`,id);
    if(!center)fail(404,"NOT_FOUND","Facility not found.");if(center.status===status)fail(409,"INVALID_STATE","The facility already has this status.");
    const role=center.kind==="collection"?"collector":"recycler",owner=await this.first<User>(`SELECT ${USER} FROM users WHERE id=?`,center.ownerId);
    if(status==="approved"&&owner&&owner.role!=="consumer"&&owner.role!==role&&owner.role!=="admin")fail(409,"ROLE_CONFLICT","The owner already operates another facility type.");
    if(status==="rejected"){const active=await this.first<{n:number}>("SELECT count(*) AS n FROM assignments WHERE center_id=? AND status IN ('pending','accepted')",id);if(active?.n)fail(409,"ACTIVE_ASSIGNMENTS","Complete or reject active work before suspending this facility.");}
    // Repeat mutable preconditions in the UPDATE so a competing assignment,
    // review, or operator-role change cannot invalidate the earlier reads.
    const statements=[
      this.stmt("UPDATE centers SET status=?,updated_at=? WHERE id=? AND status=? AND ((?='rejected' AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.center_id=centers.id AND a.status IN ('pending','accepted'))) OR (?='approved' AND EXISTS (SELECT 1 FROM users u WHERE u.id=centers.owner_id AND u.role IN ('consumer',?,'admin'))))",status,now(),id,center.status,status,status,role),
      this.auditAfterChange(`center.${status}`,"center",id),
      this.noticeAfterChange(center.ownerId,"Facility review completed",`${center.name}: ${status}.`),
    ];
    if(status==="approved")statements.push(this.stmt("UPDATE users SET role=?,updated_at=? WHERE id=? AND role='consumer' AND changes()>0",role,now(),center.ownerId));
    const result=await this.db.batch(statements);
    if(!result[0].meta?.changes)fail(409,"CONFLICT","The facility or its active work changed. Refresh and try again.");
    return json(centerRow((await this.first<Center>(`SELECT ${CENTER} FROM centers WHERE id=?`,id))!));
  }
  async dashboard(isPublic:boolean):Promise<Dashboard>{const v=isPublic?{sql:"1=1",values:[]}:this.visibility();const [counts,mass,categories,recent,submittedMonths,collectedMonths,processedMonths]=await Promise.all([
    this.first<{submitted:number;active:number;collected:number;completed:number}>(`SELECT count(*) AS submitted,coalesce(sum(CASE WHEN s.status NOT IN ('completed','cancelled') THEN 1 ELSE 0 END),0) AS active,coalesce(sum(CASE WHEN s.status IN ('collected','processing','completed') THEN 1 ELSE 0 END),0) AS collected,coalesce(sum(CASE WHEN s.status='completed' THEN 1 ELSE 0 END),0) AS completed FROM submissions s WHERE ${v.sql}`,...v.values),
    this.first<{processedKg:number;reused:number;refurbished:number;reusedKg:number;refurbishedKg:number;recycledKg:number;disposedKg:number}>(`SELECT coalesce(sum(p.measured_weight_kg),0) AS processedKg,coalesce(sum(p.reused_units),0) AS reused,coalesce(sum(p.refurbished_units),0) AS refurbished,coalesce(sum(p.reused_kg),0) AS reusedKg,coalesce(sum(p.refurbished_kg),0) AS refurbishedKg,coalesce(sum(p.recycled_kg),0) AS recycledKg,coalesce(sum(p.disposed_kg),0) AS disposedKg FROM processing_records p JOIN submissions s ON s.id=p.submission_id WHERE ${v.sql}`,...v.values),
    this.all<{category:string;count:number}>(`SELECT s.category,count(*) AS count FROM submissions s WHERE ${v.sql} GROUP BY s.category ORDER BY count DESC`,...v.values),
    isPublic?Promise.resolve([]):this.all<InternalSubmission>(`SELECT ${SUBMISSION} FROM submissions s WHERE ${v.sql} ORDER BY s.created_at DESC LIMIT 5`,...v.values),
    this.all<{month:string;value:number}>(`SELECT substr(s.created_at,1,7) AS month,count(*) AS value FROM submissions s WHERE ${v.sql} GROUP BY month`,...v.values),
    this.all<{month:string;value:number}>(`SELECT substr(l.created_at,1,7) AS month,count(*) AS value FROM audit_logs l JOIN submissions s ON s.id=l.entity_id WHERE l.action='assignment.collect' AND ${v.sql} GROUP BY month`,...v.values),
    this.all<{month:string;value:number}>(`SELECT substr(p.created_at,1,7) AS month,sum(p.measured_weight_kg) AS value FROM processing_records p JOIN submissions s ON s.id=p.submission_id WHERE ${v.sql} GROUP BY month`,...v.values),
  ]);const c=counts||{submitted:0,active:0,collected:0,completed:0},m=mass||{processedKg:0,reused:0,refurbished:0,reusedKg:0,refurbishedKg:0,recycledKg:0,disposedKg:0};const monthly=[];for(let i=5;i>=0;i--){const date=new Date();date.setUTCDate(1);date.setUTCMonth(date.getUTCMonth()-i);const month=date.toISOString().slice(0,7);monthly.push({month,submitted:submittedMonths.find(x=>x.month===month)?.value||0,collected:collectedMonths.find(x=>x.month===month)?.value||0,processedKg:processedMonths.find(x=>x.month===month)?.value||0});}return {metrics:{...c,collectedKg:m.processedKg,processedKg:m.processedKg,reused:m.reused,refurbished:m.refurbished,recycledKg:m.recycledKg,disposedKg:m.disposedKg,completionRate:c.submitted?Math.round(c.collected/c.submitted*1000)/10:0},monthly,categories,outcomes:[{outcome:"Reuse",weightKg:m.reusedKg},{outcome:"Refurbishment",weightKg:m.refurbishedKg},{outcome:"Material recovery",weightKg:m.recycledKg},{outcome:"Disposal",weightKg:m.disposedKg}],recentSubmissions:recent.map(publicSubmission)};}
  async exportData(){const data=await this.dashboard(true);const rows=["month,submitted_requests,collected_requests,measured_processed_kg",...data.monthly.map(r=>[r.month,r.submitted,r.collected,r.processedKg].join(","))];await this.audit("research.aggregate-exported","report","monthly").run();return new Response(rows.join("\r\n"),{headers:{...SECURITY_HEADERS,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=ecocircuit-monthly-aggregates.csv"}});}
  async upload(submissionId:string){const s=await this.submission(submissionId),user=this.actor();if(s.userId!==user.id)fail(403,"FORBIDDEN","Only the submission owner can upload photographs.");if(!["submitted","assigned"].includes(s.status))fail(409,"INVALID_STATE","Photos can only be added before collection.");if(!this.env.BUCKET)fail(503,"UPLOAD_UNAVAILABLE","Image storage is not configured.");const mime=this.request.headers.get("content-type")?.split(";")[0];if(!mime||!["image/jpeg","image/png","image/webp"].includes(mime))fail(415,"CONTENT_TYPE","Upload JPEG, PNG, or WebP images.");const buffer=await boundedBody(this.request,5*1024*1024),bytes=new Uint8Array(buffer);const png=bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),jpeg=bytes.length>=12&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255,webp=bytes.length>=16&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";if(!((mime==="image/png"&&png)||(mime==="image/jpeg"&&jpeg)||(mime==="image/webp"&&webp)))fail(422,"INVALID_IMAGE","The image signature does not match its declared file type.");const used=await this.all<{slot:number}>("SELECT slot FROM submission_images WHERE submission_id=?",s.id),slot=[0,1,2,3,4].find(n=>!used.some(x=>x.slot===n));if(slot===undefined)fail(409,"IMAGE_LIMIT","A submission may have at most five photographs.");const id=uuid(),key=`submissions/${s.id}/${id}`;await this.env.BUCKET.put(key,buffer,{httpMetadata:{contentType:mime},customMetadata:{ownerId:user.id}});try{const result=await this.db.batch([this.stmt("INSERT INTO submission_images (id,submission_id,slot,object_key,mime,size,created_at) SELECT ?,?,?,?,?,?,? FROM submissions WHERE id=? AND user_id=? AND status IN ('submitted','assigned')",id,s.id,slot,key,mime,bytes.length,now(),s.id,user.id),this.auditAfterChange("submission.image-added","submission",s.id)]);if(!result[0].meta?.changes)fail(409,"CONFLICT","The request changed before the image could be saved.");}catch(e){await this.env.BUCKET.delete(key);throw e;}return json({id,url:`/api/images/${id}`},201);}
  async image(id:string){const image=await this.first<{submissionId:string;objectKey:string;mime:string}>("SELECT submission_id AS submissionId,object_key AS objectKey,mime FROM submission_images WHERE id=?",id);if(!image)fail(404,"NOT_FOUND","Image not found.");await this.submission(image.submissionId);if(!this.env.BUCKET)fail(503,"UPLOAD_UNAVAILABLE","Image storage is not configured.");const object=await this.env.BUCKET.get(image.objectKey);if(!object)fail(404,"NOT_FOUND","Image not found.");return new Response(object.body,{headers:{...SECURITY_HEADERS,"Content-Type":image.mime,"Content-Security-Policy":"default-src 'none'; sandbox","Content-Disposition":"inline"}});}
}
