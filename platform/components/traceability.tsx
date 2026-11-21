"use client";

import {useCallback, useEffect, useId, useState, type FormEvent} from "react";
import {TraceLabels} from "./trace-labels";
import {ArrowUpRight, ChevronLeft, ChevronRight, FileImage, Package, Plus, RefreshCw, ShieldCheck, Upload} from "lucide-react";
import type {PrivateTrace, PublicTrace, TraceEvent, TraceKind} from "../lib/trace-contracts";
import {ApiError, api, json} from "./api-client";
import {Badge, Empty, FormField, Loading, Notice, PanelHeading, SubmitButton, titleCase} from "./ui";

const eventLabels: Record<TraceKind, string> = {transport:"Transport", received:"Facility receiving", inspection:"Inspection", decision:"Processing decision", destination:"Final destination"};
const messageOf = (error: unknown) => error instanceof Error ? error.message : "The journey could not be updated. Please try again.";
const timestamp = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time not available" : date.toLocaleString("en-GB", {dateStyle:"medium", timeStyle:"short", timeZone:"Asia/Dhaka"}) + " BST";
};

type JourneyEvent = TraceEvent | PublicTrace["events"][number];
export function TraceTimeline({events, devices=[], busy=false, onEvidence}: {
  events: JourneyEvent[];
  devices?: PrivateTrace["devices"];
  busy?: boolean;
  onEvidence?: (eventId: string, file: File) => void;
}) {
  if (!events.length) return <Empty title="The next checkpoint is waiting." description="Recorded lifecycle events will appear here. A missing event does not establish that a physical operation occurred."/>;
  return <ol className="trace-timeline" aria-label="Recorded lifecycle timeline">{events.map((event, index) => {
    const privateEvent = "id" in event ? event : null;
    const device = privateEvent?.deviceId ? devices.find(item => item.id === privateEvent.deviceId) : null;
    return <li key={privateEvent?.id || `${event.kind}-${event.occurredAt}-${index}`}>
      <span className="trace-timeline-mark" aria-hidden="true"><Package size={15}/></span>
      <div className="trace-event-content"><div className="trace-event-heading"><strong>{event.label || titleCase(event.kind)}</strong>{privateEvent?.status && <Badge status={privateEvent.status}/>}</div>
        <p className="trace-time"><time dateTime={event.occurredAt}>{timestamp(event.occurredAt)}</time>{event.provenance === "legacy" && <span>Historical record</span>}{event.provenance === "audit" && <span>Audit checkpoint</span>}</p>
        {privateEvent && <>
          {(privateEvent.actorName || privateEvent.facilityName || device) && <p className="trace-event-meta">{[privateEvent.actorName, privateEvent.facilityName, device?.label].filter(Boolean).join(" · ")}</p>}
          {privateEvent.note && <p className="trace-event-note">{privateEvent.note}</p>}
          {privateEvent.recordedAt !== privateEvent.occurredAt && <small className="trace-recorded">Recorded {timestamp(privateEvent.recordedAt)}</small>}
          {privateEvent.evidence.length > 0 && <div className="photo-list trace-evidence">{privateEvent.evidence.map((file, fileIndex) => <a key={file.id} href={file.url} target="_blank" rel="noreferrer"><FileImage size={15}/>Evidence {fileIndex + 1}<ArrowUpRight size={13}/></a>)}</div>}
          {privateEvent.canAddEvidence && onEvidence && <label className="button button-outline upload-button trace-evidence-upload"><Upload size={14}/>{busy ? "Please wait…" : "Attach evidence"}<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" aria-label={`Attach evidence to ${event.label}`} onChange={e => {const file=e.target.files?.[0];e.target.value="";if(file)onEvidence(privateEvent.id,file);}}/></label>}
        </>}
      </div>
    </li>;
  })}</ol>;
}

export function TraceabilityPanel({submissionId, initialTrace, endpoint, onBusyChange, disabled=false}: {
  submissionId:string;
  initialTrace?:PrivateTrace;
  endpoint?:string;
  onBusyChange?:(busy:boolean)=>void;
  disabled?:boolean;
}) {
  const [trace,setTrace]=useState<PrivateTrace|null>(initialTrace || null);
  const [loading,setLoading]=useState(!initialTrace),[busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState("");
  const [page,setPage]=useState(initialTrace?.eventPage.page || 1),[retry,setRetry]=useState(0);
  const [showDevice,setShowDevice]=useState(false),[showEvent,setShowEvent]=useState(false);
  const [fields,setFields]=useState<Record<string,string>>({});
  const [deviceDraft,setDeviceDraft]=useState({label:"",serialNumber:""});
  const [eventDraft,setEventDraft]=useState({kind:"inspection" as TraceKind,deviceId:"",facilityId:"",note:"",occurredAt:""});
  const fieldId=useId();
  const blocked=busy||disabled;
  const source=endpoint || `/submissions/${encodeURIComponent(submissionId)}/trace`;
  const tracePath=useCallback((selectedPage:number) => `${source}${source.includes("?")?"&":"?"}page=${selectedPage}&limit=20`,[source]);
  useEffect(() => {
    const controller=new AbortController();
    api<PrivateTrace>(tracePath(page),{signal:controller.signal}).then(next => {
      if (controller.signal.aborted) return;
      if (next.scope !== "private") {setTrace(null);setError("Your access to this private journey has changed. Reopen the tracking link to continue.");return;}
      setTrace(next);setError("");
    }).catch(cause => {if(!controller.signal.aborted){setTrace(null);setError(messageOf(cause));}}).finally(() => {if(!controller.signal.aborted)setLoading(false);});
    return () => controller.abort();
  },[tracePath,page,retry]);
  async function save(operation:()=>Promise<unknown>, message:string) {
    if(busy||disabled)return;
    setBusy(true);onBusyChange?.(true);setError("");setSaved("");setFields({});
    try {
      await operation();
      setSaved(message);setShowDevice(false);setShowEvent(false);setDeviceDraft({label:"",serialNumber:""});setEventDraft({kind:"inspection",deviceId:"",facilityId:"",note:"",occurredAt:""});
      try {
        const next=await api<PrivateTrace>(tracePath(1));
        if(next.scope!=="private") {setTrace(null);setError("Saved. Reopen the tracking link because your access has changed.");}
        else {setTrace(next);setPage(1);}
      } catch {setTrace(null);setError("Your change was saved, but the journey could not refresh. Reload before repeating this action.");}
    } catch(cause) {setError(messageOf(cause));if(cause instanceof ApiError)setFields(cause.fields || {});}
    finally {setBusy(false);onBusyChange?.(false);}
  }
  function addDevice(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();void save(()=>api(`/submissions/${encodeURIComponent(submissionId)}/devices`,json("POST",deviceDraft)),"Individual device registered. Its QR label now belongs to this batch.");
  }
  function addEvent(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let occurredAt:string|undefined;
    if(eventDraft.occurredAt) {
      const date=new Date(eventDraft.occurredAt);
      if(Number.isNaN(date.getTime())) {setError("Choose a valid event date and time.");return;}
      occurredAt=date.toISOString();
    }
    void save(()=>api(`/submissions/${encodeURIComponent(submissionId)}/events`,json("POST",{...eventDraft,kind:activeKind,deviceId:eventDraft.deviceId || null,facilityId:activeFacilityId || null,occurredAt})),"Lifecycle checkpoint recorded. Earlier records remain unchanged.");
  }
  function uploadEvidence(eventId:string,file:File) {
    if(!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size>5*1024*1024 || !file.size) {setError("Choose one JPEG, PNG, or WebP image up to 5 MB.");return;}
    void save(()=>api(`/trace/events/${encodeURIComponent(eventId)}/evidence`,{method:"POST",body:file,headers:{"Content-Type":file.type}}),"Private processing evidence attached.");
  }

  if(!trace) return <section className="detail-section traceability-panel" aria-label="Traceability"><PanelHeading title="The recorded journey"/>{loading ? <Loading label="Loading the lifecycle record" variant="table"/> : <Notice error>{error || "This journey is not available."} <button type="button" className="text-link" onClick={()=>{setLoading(true);setRetry(value=>value+1);}}>Try again</button></Notice>}</section>;
  const kinds=trace.permissions.allowedEventKinds;
  const activeKind=kinds.includes(eventDraft.kind) ? eventDraft.kind : kinds[0];
  const facilities=trace.facilities.filter(facility=>facility.allowedEventKinds.includes(activeKind));
  const activeFacilityId=facilities.some(facility=>facility.id===eventDraft.facilityId) ? eventDraft.facilityId : "";
  const totalPages=Math.max(1,Math.ceil(trace.eventPage.total/trace.eventPage.limit));
  return <section className="detail-section traceability-panel" aria-label="Traceability" aria-busy={busy || loading}>
    <PanelHeading title="The recorded journey" subtitle={`Batch ${trace.batch.batchCode} · ${trace.submission.quantity} ${trace.submission.quantity===1?"device":"devices"}`} action={<button type="button" className="icon-button" disabled={blocked || loading} aria-label="Refresh lifecycle record" onClick={()=>{setLoading(true);setRetry(value=>value+1);}}><RefreshCw size={16}/></button>}/>
    <p className="trace-intro">The batch travels together. Register individual devices only when separate identification is useful.</p>
    <fieldset disabled={blocked} className="form-fields trace-controls">
      <TraceLabels key={trace.batch.submissionId} trace={trace}/>
      <div className="trace-actions">{trace.permissions.addDevice && <button type="button" className="button button-outline" onClick={()=>{setShowDevice(value=>!value);setShowEvent(false);setFields({});setError("");}} aria-expanded={showDevice}><Plus size={16}/>Track an individual device</button>}{kinds.length>0 && <button type="button" className="button button-outline" onClick={()=>{setShowEvent(value=>!value);setShowDevice(false);setEventDraft(value=>({...value,deviceId:trace.selectedDeviceId||""}));setFields({});setError("");}} aria-expanded={showEvent}><Plus size={16}/>Record a checkpoint</button>}</div>
      <div className="trace-sharing"><ShieldCheck size={18} aria-hidden="true"/><div><strong>{trace.batch.publicEnabled?"Public tracking is enabled":"Public tracking is off"}</strong><p>{trace.batch.publicEnabled?"Anyone with this QR link can view approved status checkpoints. Addresses, contacts, notes, serial numbers, personnel, and evidence remain private.":"Only authorized accounts can open the journey. Enable sharing to show non-sensitive checkpoints to anyone with its QR link."}</p>{trace.permissions.manageSharing && <button type="button" className="text-link" onClick={()=>void save(()=>api(`/submissions/${encodeURIComponent(submissionId)}/trace`,json("PATCH",{publicEnabled:!trace.batch.publicEnabled})),trace.batch.publicEnabled?"Public tracking disabled.":"Non-sensitive public tracking enabled.")}>{trace.batch.publicEnabled?"Disable public tracking":"Enable public tracking"}</button>}</div></div>
      {showDevice && <form className="form-grid trace-entry-form" onSubmit={addDevice}><h3>Identify one device</h3><p>A separate label does not split the batch or create another collection request.</p><FormField label="Device label" required><input required minLength={1} maxLength={120} value={deviceDraft.label} onChange={e=>setDeviceDraft({...deviceDraft,label:e.target.value})} placeholder="e.g. Reception laptop" aria-invalid={!!fields.label} aria-describedby={fields.label?`${fieldId}-label-error`:undefined}/>{fields.label&&<small id={`${fieldId}-label-error`} className="trace-field-error">{fields.label}</small>}</FormField><FormField label="Serial number" hint="Optional. Visible only to authorized accounts."><input maxLength={120} value={deviceDraft.serialNumber} onChange={e=>setDeviceDraft({...deviceDraft,serialNumber:e.target.value})} aria-invalid={!!fields.serialNumber} aria-describedby={fields.serialNumber?`${fieldId}-serial-error`:undefined}/>{fields.serialNumber&&<small id={`${fieldId}-serial-error`} className="trace-field-error">{fields.serialNumber}</small>}</FormField><div className="button-group"><SubmitButton busy={busy}>Register device</SubmitButton><button type="button" className="button button-quiet" onClick={()=>setShowDevice(false)}>Cancel</button></div></form>}
      {showEvent && kinds.length>0 && <form className="form-grid trace-entry-form" onSubmit={addEvent}><h3>Record a lifecycle checkpoint</h3><Notice>Record only an action that has actually occurred. A checkpoint documents the journey; existing collection and final-processing controls still manage its operational status.</Notice><div className="field-row"><FormField label="Checkpoint type" required><select value={activeKind} onChange={e=>setEventDraft({...eventDraft,kind:e.target.value as TraceKind})}>{kinds.map(kind=><option key={kind} value={kind}>{eventLabels[kind]}</option>)}</select></FormField><FormField label="Applies to"><select value={eventDraft.deviceId} onChange={e=>setEventDraft({...eventDraft,deviceId:e.target.value})}><option value="">Entire batch</option>{trace.devices.map(device=><option key={device.id} value={device.id}>{device.label}</option>)}</select></FormField></div><div className="field-row"><FormField label="Facility" hint="Choose a facility involved in this action, if applicable."><select value={activeFacilityId} onChange={e=>setEventDraft({...eventDraft,facilityId:e.target.value})}><option value="">Use assigned facility if applicable</option>{facilities.map(facility=><option key={facility.id} value={facility.id}>{facility.name}</option>)}</select></FormField><FormField label="Occurred at (your local time)" hint="Leave blank to use the time this checkpoint is recorded."><input type="datetime-local" value={eventDraft.occurredAt} onChange={e=>setEventDraft({...eventDraft,occurredAt:e.target.value})}/></FormField></div><FormField label="Record and observations" required hint="Private operational notes. Do not include passwords or unnecessary personal information."><textarea required minLength={3} maxLength={4000} rows={4} value={eventDraft.note} onChange={e=>setEventDraft({...eventDraft,note:e.target.value})} aria-invalid={!!fields.note} aria-describedby={fields.note?`${fieldId}-note-error`:undefined}/>{fields.note&&<small id={`${fieldId}-note-error`} className="trace-field-error">{fields.note}</small>}</FormField><div className="button-group"><SubmitButton busy={busy}>Record checkpoint</SubmitButton><button type="button" className="button button-quiet" onClick={()=>setShowEvent(false)}>Cancel</button></div></form>}
    </fieldset>
    {error&&<Notice error>{error}</Notice>}{saved&&<div className="trace-feedback" role="status">{saved}</div>}
    <div className="trace-timeline-section"><h3>Lifecycle timeline</h3>{loading?<Loading label="Loading checkpoints" variant="table"/>:<TraceTimeline events={trace.events} devices={trace.devices} busy={blocked} onEvidence={uploadEvidence}/>}<div className="pagination"><span>{trace.eventPage.total} checkpoints · Page {trace.eventPage.page} of {totalPages}</span><div><button type="button" className="icon-button" disabled={blocked||loading||page<=1} aria-label="Previous lifecycle page" onClick={()=>{setLoading(true);setPage(value=>value-1);}}><ChevronLeft size={17}/></button><button type="button" className="icon-button" disabled={blocked||loading||page>=totalPages} aria-label="Next lifecycle page" onClick={()=>{setLoading(true);setPage(value=>value+1);}}><ChevronRight size={17}/></button></div></div></div>
  </section>;
}
