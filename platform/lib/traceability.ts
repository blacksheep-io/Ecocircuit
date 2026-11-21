import type {Bucket,Database,Statement} from "./api.ts";
import type {Submission,User} from "./contracts.ts";
import {ApiError} from "./api-errors.ts";
import {bodyJson,boundedBody} from "./request-body.ts";
import {validateEvidenceImage} from "./image-validation.ts";
import {TRACE_KINDS,type PrivateTrace,type PublicTrace,type TraceEvent,type TraceKind,type TrackedDevice} from "./trace-contracts.ts";

export type TraceContext={request:Request;url:URL;db:Database;bucket?:Bucket;user:User|null;authorizeSubmission:(id:string)=>Promise<Submission>};
type Batch={submissionId:string;batchCode:string;publicToken:string;publicEnabled:number;createdAt:string};
type Facility={id:string;name:string;stage:string;assignmentStatus:string};
type EventRow={id:string;submissionId:string;deviceId:string|null;kind:TraceKind;status:string;actorId:string;facilityId:string|null;note:string;occurredAt:string;recordedAt:string};
type TimelineRow=Omit<TraceEvent,"evidence"|"canAddEvidence"|"label">&{actorId:string|null;facilityId:string|null};
type EventRule = {stage:"collection"|"recycling"; states:Submission["status"][]; assignmentStates:string[]};
const processingRule:EventRule = {stage:"recycling", states:["collected","processing"], assignmentStates:["accepted"]};
const eventRules:Record<TraceKind,EventRule> = {
  transport:{stage:"collection", states:["assigned","collected"], assignmentStates:["accepted"]},
  received:processingRule,
  inspection:processingRule,
  decision:processingRule,
  destination:{stage:"recycling", states:["completed"], assignmentStates:["accepted","completed"]},
};
type EventAccess = {
  actor:User;
  allowedEventKinds:TraceKind[];
  // A present key permits an event. An administrator may record an event with no facility.
  eligibleFacilities:Map<TraceKind,Set<string>>;
  facilities:PrivateTrace["facilities"];
};
type SqlGuard = {sql:string; values:unknown[]};
const placeholders = (values:readonly unknown[]) => values.map(()=>"?").join(",");

function accessFor(actor:User, submission:Submission, assignments:Facility[]):EventAccess {
  const eligibleFacilities = new Map<TraceKind,Set<string>>();
  for (const kind of TRACE_KINDS) {
    const rule = eventRules[kind];
    if (!rule.states.includes(submission.status)) continue;
    const eligible = assignments.filter(row => row.stage === rule.stage && rule.assignmentStates.includes(row.assignmentStatus));
    if (actor.role === "admin" || eligible.length) {
      eligibleFacilities.set(kind, new Set(eligible.map(row => row.id)));
    }
  }
  const allowedEventKinds = [...eligibleFacilities.keys()];
  const uniqueFacilities = new Map(assignments.map(row => [row.id,row.name]));
  const facilities = Array.from(uniqueFacilities, ([id,name]) => ({
    id, name, allowedEventKinds:allowedEventKinds.filter(kind => eligibleFacilities.get(kind)?.has(id)),
  }));
  return {actor, allowedEventKinds, eligibleFacilities, facilities};
}

function eventFacility(submission:Submission, access:EventAccess, kind:TraceKind, requested:string|null):string|null {
  if (!eventRules[kind].states.includes(submission.status)) {
    fail(409,"INVALID_STATE","This lifecycle record is not appropriate for the current batch stage.");
  }
  const eligible = access.eligibleFacilities.get(kind);
  if (access.actor.role === "admin") {
    if (requested && !eligible?.has(requested)) fail(422,"VALIDATION","Select an approved facility assigned to this stage.");
    return requested;
  }
  const selected = requested ?? eligible?.values().next().value;
  if (!selected || !eligible?.has(selected)) {
    fail(403,"FORBIDDEN","Only authorized staff handling an accepted facility assignment can record this stage.");
  }
  return selected;
}

function mayAttach(row:TimelineRow, access:EventAccess, imageCount:number):boolean {
  if (row.provenance !== "recorded" || imageCount >= 5) return false;
  if (access.actor.role !== "admin" && row.actorId !== access.actor.id) return false;
  const facilities = access.eligibleFacilities.get(row.kind as TraceKind);
  return !!facilities && (row.facilityId === null || facilities.has(row.facilityId));
}

// Authorization is checked again by the write itself using the same lifecycle
// rules that populate the form. A concurrent cancellation or suspension wins.
function writeGuard(actor:User, kind:TraceKind, facilityId:string|null):SqlGuard {
  const rule = eventRules[kind];
  const conditions = [`s.status IN (${placeholders(rule.states)})`];
  const values:unknown[] = [...rule.states];
  if (actor.role === "admin") {
    conditions.push("EXISTS (SELECT 1 FROM users WHERE id=? AND role='admin')");
    values.push(actor.id);
  }
  if (actor.role !== "admin" || facilityId !== null) {
    let assigned = `SELECT 1 FROM assignments a JOIN centers c ON c.id=a.center_id JOIN users u ON u.id=c.owner_id
      WHERE a.submission_id=s.id AND c.id=? AND c.status='approved' AND a.stage=?
      AND a.status IN (${placeholders(rule.assignmentStates)})`;
    values.push(facilityId,rule.stage,...rule.assignmentStates);
    if (actor.role !== "admin") {
      assigned += " AND c.owner_id=? AND u.role=?";
      values.push(actor.id,rule.stage === "collection" ? "collector" : "recycler");
    }
    conditions.push(`EXISTS (${assigned})`);
  }
  return {sql:conditions.join(" AND "),values};
}

function deviceGuard(submission:Submission, access:EventAccess):SqlGuard|null {
  const {actor} = access;
  if (submission.status === "cancelled") return null;
  if (actor.role === "admin") {
    return {sql:"s.status<>'cancelled' AND EXISTS (SELECT 1 FROM users WHERE id=? AND role='admin')",values:[actor.id]};
  }
  if (actor.id === submission.userId && ["submitted","assigned"].includes(submission.status)) {
    return {sql:"s.user_id=? AND s.status IN ('submitted','assigned')",values:[actor.id]};
  }
  const kind = access.allowedEventKinds[0];
  if (!kind) return null;
  return writeGuard(actor,kind,eventFacility(submission,access,kind,null));
}
const HEADERS={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"};
const LABELS:Record<string,string>={transport:"Transport recorded",received:"Facility receipt recorded",inspection:"Inspection recorded",decision:"Processing decision recorded",destination:"Final destination recorded","submission.created":"Submission registered","assignment.created":"Facility assignment created","assignment.accept":"Assignment accepted","assignment.reject":"Assignment declined","assignment.collect":"Collection recorded","assignment.start-processing":"Processing started","processing.completed":"Measured processing completed","submission.cancelled":"Submission cancelled"};
const AUDIT_KINDS=Object.keys(LABELS).filter(kind=>kind.includes("."));
const DEVICE="id,submission_id AS submissionId,public_token AS publicToken,label,serial_number AS serialNumber,created_by AS createdBy,created_at AS createdAt";
const EVENT="id,submission_id AS submissionId,device_id AS deviceId,kind,status_snapshot AS status,actor_id AS actorId,facility_id AS facilityId,note,occurred_at AS occurredAt,recorded_at AS recordedAt";
function fail(status:number,code:string,message:string):never{throw new ApiError(status,code,message);}
function response(data:unknown,status=200){return Response.json({data},{status,headers:HEADERS});}
function identifier(value:string){if(!/^[A-Za-z0-9_-]{1,128}$/.test(value))fail(404,"NOT_FOUND","Tracking record not found.");return value;}
function text(body:Record<string,unknown>,key:string,max:number,min=0){const value=body[key];if(typeof value!=="string"||value.trim().length<min||value.length>max)throw new ApiError(422,"VALIDATION",`${key} must contain ${min}–${max} characters.`,{[key]:`Enter ${min}–${max} characters.`});return value.trim();}
function token(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,"0")).join("");}

class Traceability {
  ctx:TraceContext;
  constructor(ctx:TraceContext){this.ctx=ctx;}
  stmt(sql:string,...values:unknown[]):Statement{return this.ctx.db.prepare(sql).bind(...values);}
  first<T>(sql:string,...values:unknown[]){return this.stmt(sql,...values).first<T>();}
  async all<T>(sql:string,...values:unknown[]){return (await this.stmt(sql,...values).all<T>()).results;}
  actor(){if(!this.ctx.user)fail(401,"UNAUTHENTICATED","Sign in to continue.");return this.ctx.user;}
  async submission(id:string){this.actor();return this.ctx.authorizeSubmission(identifier(id));}
  async batch(id:string){const batch=await this.first<Batch>("SELECT submission_id AS submissionId,batch_code AS batchCode,public_token AS publicToken,public_enabled AS publicEnabled,created_at AS createdAt FROM trace_batches WHERE submission_id=?",id);if(!batch)fail(404,"NOT_FOUND","Tracking identity not found. Apply the traceability migration.");return batch;}
  async facilities(s:Submission):Promise<Facility[]>{const actor=this.actor();return this.all<Facility>(`SELECT DISTINCT c.id,c.name,a.stage,a.status AS assignmentStatus FROM assignments a JOIN centers c ON c.id=a.center_id JOIN users u ON u.id=c.owner_id WHERE a.submission_id=? AND c.status='approved' AND a.status IN ('accepted','completed') AND (?='admin' OR (c.owner_id=? AND ((a.stage='collection' AND u.role='collector') OR (a.stage='recycling' AND u.role='recycler'))))`,s.id,actor.role,actor.id);}
  async access(submission:Submission):Promise<EventAccess> {
    const actor = this.actor();
    const facilities = actor.role === "consumer" ? [] : await this.facilities(submission);
    return accessFor(actor,submission,facilities);
  }
  auditAfterChange(action:string,entity:string,id:string){return this.stmt("INSERT INTO audit_logs (id,actor_id,action,entity_type,entity_id,detail,created_at) SELECT ?,?,?,?,?,?,? WHERE changes()>0",crypto.randomUUID(),this.actor().id,action,entity,id,"",new Date().toISOString());}
  pagination(){const page=Number(this.ctx.url.searchParams.get("page")??1),limit=Number(this.ctx.url.searchParams.get("limit")??20);if(!Number.isInteger(page)||page<1||page>10000||!Number.isInteger(limit)||limit<1||limit>50)fail(422,"VALIDATION","Use integer page 1–10000 and limit 1–50.");return {page,limit};}
  timelineSql(s:Submission,deviceId:string|null){
    const auditParams=AUDIT_KINDS.map(()=>"?").join(","),values:unknown[]=[s.id];
    let deviceFilter="";if(deviceId){deviceFilter=" AND (e.device_id IS NULL OR e.device_id=?)";values.push(deviceId);}
    values.push(s.id,...AUDIT_KINDS,s.id);
    const sql=`SELECT e.id,e.device_id AS deviceId,e.kind,e.status_snapshot AS status,e.actor_id AS actorId,u.name AS actorName,e.facility_id AS facilityId,c.name AS facilityName,e.note,e.occurred_at AS occurredAt,e.recorded_at AS recordedAt,'recorded' AS provenance FROM lifecycle_events e LEFT JOIN users u ON u.id=e.actor_id LEFT JOIN centers c ON c.id=e.facility_id WHERE e.submission_id=?${deviceFilter}
      UNION ALL SELECT a.id,NULL,a.action,CASE a.action WHEN 'submission.created' THEN 'submitted' WHEN 'assignment.collect' THEN 'collected' WHEN 'assignment.start-processing' THEN 'processing' WHEN 'processing.completed' THEN 'completed' WHEN 'submission.cancelled' THEN 'cancelled' ELSE '' END,a.actor_id,u.name,NULL,NULL,'',a.created_at,a.created_at,'audit' FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.entity_type='submission' AND a.entity_id=? AND a.action IN (${auditParams})
      UNION ALL SELECT 'legacy-'||s.id,NULL,'submission.created','submitted',NULL,NULL,NULL,NULL,'',s.created_at,s.created_at,'legacy' FROM submissions s WHERE s.id=? AND NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.entity_type='submission' AND a.entity_id=s.id AND a.action='submission.created')`;
    return {sql,values};
  }
  async timeline(s:Submission,deviceId:string|null,access:EventAccess|null){
    const {page,limit}=this.pagination(),query=this.timelineSql(s,deviceId),total=(await this.first<{n:number}>(`SELECT count(*) AS n FROM (${query.sql})`,...query.values))?.n??0;
    const rows=await this.all<TimelineRow>(`SELECT * FROM (${query.sql}) ORDER BY occurredAt DESC,recordedAt DESC,id DESC LIMIT ? OFFSET ?`,...query.values,limit,(page-1)*limit);
    const eventIds=rows.filter(row=>row.provenance==="recorded").map(row=>row.id);
    const evidence=access&&eventIds.length?await this.all<{id:string;eventId:string;mime:string;size:number}>(`SELECT id,event_id AS eventId,mime,size FROM trace_evidence WHERE event_id IN (${placeholders(eventIds)}) ORDER BY created_at,id`,...eventIds):[];
    const attachments=new Map<string,TraceEvent["evidence"]>();
    for(const file of evidence){
      const files=attachments.get(file.eventId)??[];
      files.push({id:file.id,url:`/api/trace/evidence/${file.id}`,mime:file.mime,size:file.size});
      attachments.set(file.eventId,files);
    }
    const events:TraceEvent[]=rows.map(row=>{
      const files=attachments.get(row.id)??[];
      return {
        id:row.id, deviceId:row.deviceId, kind:row.kind, label:LABELS[row.kind]??"Lifecycle activity",
        status:row.status, actorName:row.actorName, facilityName:row.facilityName, note:row.note,
        occurredAt:row.occurredAt, recordedAt:row.recordedAt, provenance:row.provenance,
        evidence:files, canAddEvidence:access!==null && mayAttach(row,access,files.length),
      };
    });
    return {events,eventPage:{page,limit,total}};
  }
  async privateTrace(s:Submission,deviceId:string|null=null):Promise<PrivateTrace>{
    const [batch,devices,access]=await Promise.all([
      this.batch(s.id),
      this.all<TrackedDevice>(`SELECT ${DEVICE} FROM tracked_devices WHERE submission_id=? ORDER BY created_at,id LIMIT 1000`,s.id),
      this.access(s),
    ]);
    if(deviceId&&!devices.some(d=>d.id===deviceId))fail(404,"NOT_FOUND","Device not found.");
    return {
      scope:"private",batch:{...batch,publicEnabled:batch.publicEnabled===1},submission:s,devices,
      selectedDeviceId:deviceId,...await this.timeline(s,deviceId,access),facilities:access.facilities,
      permissions:{
        manageSharing:access.actor.id===s.userId || access.actor.role==="admin",
        addDevice:devices.length<s.quantity && deviceGuard(s,access)!==null,
        recordEvent:access.allowedEventKinds.length>0,
        allowedEventKinds:access.allowedEventKinds,
      },
    };
  }
  async read(id:string){const s=await this.submission(id);return response(await this.privateTrace(s,this.ctx.url.searchParams.get("deviceId")));}
  async sharing(id:string){const s=await this.submission(id),actor=this.actor();if(actor.id!==s.userId&&actor.role!=="admin")fail(403,"FORBIDDEN","Only the batch owner or administrator can change public sharing.");const body=await bodyJson(this.ctx.request);if(typeof body.publicEnabled!=="boolean")fail(422,"VALIDATION","publicEnabled must be true or false.");
    const result=await this.ctx.db.batch([this.stmt("UPDATE trace_batches SET public_enabled=? WHERE submission_id=? AND EXISTS (SELECT 1 FROM users u JOIN submissions s ON s.id=? WHERE u.id=? AND (u.role='admin' OR s.user_id=u.id))",body.publicEnabled?1:0,s.id,s.id,actor.id),this.auditAfterChange(body.publicEnabled?"trace.shared":"trace.unshared","submission",s.id)]);if(!result[0].meta?.changes)fail(409,"CONFLICT","Batch permissions changed. Refresh and try again.");return response({publicEnabled:body.publicEnabled});}
  async addDevice(id:string){
    const s=await this.submission(id),actor=this.actor(),body=await bodyJson(this.ctx.request),label=text(body,"label",120,1),serialNumber=body.serialNumber===undefined?"":text(body,"serialNumber",120);
    const guard=deviceGuard(s,await this.access(s));
    if(!guard)fail(403,"FORBIDDEN","Devices can only be identified by the owner before collection or authorized handling staff.");
    const deviceId=crypto.randomUUID(),publicToken=token(),stamp=new Date().toISOString();
    const result=await this.ctx.db.batch([
      this.stmt(`INSERT INTO tracked_devices (id,submission_id,public_token,label,serial_number,created_by,created_at)
        SELECT ?,?,?,?,?,?,? FROM submissions s WHERE s.id=?
        AND (SELECT count(*) FROM tracked_devices d WHERE d.submission_id=s.id)<s.quantity AND (${guard.sql})`,
        deviceId,s.id,publicToken,label,serialNumber,actor.id,stamp,s.id,...guard.values),
      this.auditAfterChange("trace.device-created","submission",s.id),
    ]);
    if(!result[0].meta?.changes)fail(409,"DEVICE_LIMIT","The batch changed or all submitted units already have identifiers.");return response({id:deviceId,submissionId:s.id,publicToken,label,serialNumber,createdBy:actor.id,createdAt:stamp},201);
  }
  async addEvent(id:string){
    const s=await this.submission(id),actor=this.actor(),body=await bodyJson(this.ctx.request);if(typeof body.kind!=="string"||!TRACE_KINDS.includes(body.kind as TraceKind))fail(422,"VALIDATION","Select a supported lifecycle record type.");const kind=body.kind as TraceKind,note=text(body,"note",4000,3);
    const deviceId=body.deviceId===undefined||body.deviceId===null||body.deviceId===""?null:identifier(text(body,"deviceId",128,1));
    if(deviceId&&!await this.first("SELECT id FROM tracked_devices WHERE id=? AND submission_id=?",deviceId,s.id))fail(422,"VALIDATION","The device does not belong to this batch.");
    const suppliedFacility=body.facilityId===undefined||body.facilityId===null||body.facilityId===""?null:identifier(text(body,"facilityId",128,1)),facilityId=eventFacility(s,await this.access(s),kind,suppliedFacility);
    const stamp=new Date().toISOString(),rawTime=body.occurredAt===undefined?stamp:text(body,"occurredAt",40,20),parsed=Date.parse(rawTime);
    if(!Number.isFinite(parsed)||!/^\d{4}-\d{2}-\d{2}T/.test(rawTime)||parsed<Date.parse(s.createdAt)||parsed>Date.now()+60000)fail(422,"VALIDATION","Use an actual event time after submission and no later than the current time.");
    const occurredAt=new Date(parsed).toISOString(),eventId=crypto.randomUUID(),guard=writeGuard(actor,kind,facilityId);
    const result=await this.ctx.db.batch([this.stmt(`INSERT INTO lifecycle_events (id,submission_id,device_id,kind,status_snapshot,actor_id,facility_id,note,occurred_at,recorded_at) SELECT ?,?,?,?,s.status,?,?,?,?,? FROM submissions s WHERE s.id=? AND (${guard.sql})`,eventId,s.id,deviceId,kind,actor.id,facilityId,note,occurredAt,stamp,s.id,...guard.values),this.auditAfterChange("trace.event-recorded","submission",s.id)]);
    if(!result[0].meta?.changes)fail(409,"CONFLICT","The lifecycle stage or facility authorization changed. Refresh and try again.");return response({id:eventId,kind,deviceId,occurredAt,recordedAt:stamp},201);
  }
  async event(id:string){const event=await this.first<EventRow>(`SELECT ${EVENT} FROM lifecycle_events WHERE id=?`,identifier(id));if(!event)fail(404,"NOT_FOUND","Lifecycle record not found.");return event;}
  async upload(id:string){
    const actor=this.actor();
    const event=await this.event(id),s=await this.submission(event.submissionId);
    if(actor.role!=="admin"&&actor.id!==event.actorId)fail(403,"FORBIDDEN","Only the responsible staff member or administrator can add evidence to this record.");
    const facilityId=eventFacility(s,await this.access(s),event.kind,event.facilityId);
    if(!this.ctx.bucket)fail(503,"UPLOAD_UNAVAILABLE","Image storage is not configured.");const buffer=await boundedBody(this.ctx.request,5*1024*1024),mime=validateEvidenceImage(buffer,this.ctx.request.headers.get("content-type"));
    const slots=await this.all<{slot:number}>("SELECT slot FROM trace_evidence WHERE event_id=?",event.id),slot=[0,1,2,3,4].find(n=>!slots.some(s=>s.slot===n));if(slot===undefined)fail(409,"IMAGE_LIMIT","A lifecycle record may have at most five evidence photographs.");
    const evidenceId=crypto.randomUUID(),key=`trace/${s.id}/${event.id}/${evidenceId}`,stamp=new Date().toISOString(),guard=writeGuard(actor,event.kind,facilityId);
    await this.ctx.bucket.put(key,buffer,{httpMetadata:{contentType:mime},customMetadata:{actorId:actor.id}});
    try{const result=await this.ctx.db.batch([this.stmt(`INSERT INTO trace_evidence (id,event_id,slot,object_key,mime,size,uploaded_by,created_at) SELECT ?,?,?,?,?,?,?,? FROM submissions s JOIN lifecycle_events e ON e.submission_id=s.id WHERE s.id=? AND e.id=? AND (e.actor_id=? OR EXISTS (SELECT 1 FROM users WHERE id=? AND role='admin')) AND (${guard.sql})`,evidenceId,event.id,slot,key,mime,buffer.byteLength,actor.id,stamp,s.id,event.id,actor.id,actor.id,...guard.values),this.auditAfterChange("trace.evidence-added","submission",s.id)]);if(!result[0].meta?.changes)fail(409,"CONFLICT","The record or facility authorization changed before evidence was saved.");}
    catch(error){await this.ctx.bucket.delete(key);throw error;}return response({id:evidenceId,url:`/api/trace/evidence/${evidenceId}`,mime,size:buffer.byteLength},201);
  }
  async evidence(id:string){this.actor();const evidence=await this.first<{submissionId:string;objectKey:string;mime:string}>("SELECT e.submission_id AS submissionId,p.object_key AS objectKey,p.mime FROM trace_evidence p JOIN lifecycle_events e ON e.id=p.event_id WHERE p.id=?",identifier(id));if(!evidence)fail(404,"NOT_FOUND","Evidence not found.");await this.submission(evidence.submissionId);if(!this.ctx.bucket)fail(503,"UPLOAD_UNAVAILABLE","Image storage is not configured.");const object=await this.ctx.bucket.get(evidence.objectKey);if(!object)fail(404,"NOT_FOUND","Evidence not found.");return new Response(object.body,{headers:{...HEADERS,"Content-Type":evidence.mime,"Content-Security-Policy":"default-src 'none'; sandbox","Content-Disposition":"inline"}});}
  async tracking(value:string){
    if(!/^[0-9a-f]{64}$/.test(value))fail(404,"NOT_FOUND","Tracking record not found.");
    const match=await this.first<{submissionId:string;deviceId:string|null}>("SELECT submission_id AS submissionId,NULL AS deviceId FROM trace_batches WHERE public_token=? UNION ALL SELECT submission_id,id FROM tracked_devices WHERE public_token=? LIMIT 1",value,value);if(!match)fail(404,"NOT_FOUND","Tracking record not found.");
    if(this.ctx.user){try{return response(await this.privateTrace(await this.submission(match.submissionId),match.deviceId));}catch(error){if(!(error instanceof ApiError)||![403,404].includes(error.status))throw error;}}
    const batch=await this.batch(match.submissionId);if(!batch.publicEnabled)fail(404,"NOT_FOUND","Tracking record not found or public sharing is disabled.");
    const s=await this.first<Submission>("SELECT id,status,category,quantity,created_at AS createdAt FROM submissions WHERE id=?",match.submissionId);if(!s)fail(404,"NOT_FOUND","Tracking record not found.");const timeline=await this.timeline(s,match.deviceId,null);
    // Construct, never spread, the public projection. No free text, contacts,
    // device serials, staff identity, addresses, private IDs or evidence URLs.
    const result:PublicTrace={scope:"public",batchCode:batch.batchCode,status:s.status,category:s.category,quantity:s.quantity,individuallyTracked:match.deviceId!==null,events:timeline.events.map(e=>({kind:e.kind,label:e.label,occurredAt:e.occurredAt,provenance:e.provenance})),eventPage:timeline.eventPage};return response(result);
  }
}

export async function handleTraceability(ctx:TraceContext,path:string):Promise<Response|null>{
  const api=new Traceability(ctx),method=ctx.request.method;
  let match=path.match(/^\/api\/submissions\/([^/]+)\/trace$/);if(match){if(method==="GET")return api.read(match[1]);if(method==="PATCH")return api.sharing(match[1]);}
  match=path.match(/^\/api\/submissions\/([^/]+)\/devices$/);if(match&&method==="POST")return api.addDevice(match[1]);
  match=path.match(/^\/api\/submissions\/([^/]+)\/events$/);if(match&&method==="POST")return api.addEvent(match[1]);
  match=path.match(/^\/api\/trace\/events\/([^/]+)\/evidence$/);if(match&&method==="POST")return api.upload(match[1]);
  match=path.match(/^\/api\/trace\/evidence\/([^/]+)$/);if(match&&method==="GET")return api.evidence(match[1]);
  match=path.match(/^\/api\/track\/([^/]+)$/);if(match&&method==="GET")return api.tracking(match[1]);
  return null;
}
