"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- Auth dispatch and CSV downloads require native full navigation. */

import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Check, Download, FileCheck2, LogOut, ShieldCheck, Users, X } from "lucide-react";
import type { AdminData, Role, User } from "../lib/contracts";
import type { LocalRuntime } from "../lib/runtime";
import { api, json } from "./api-client";
import { SubmissionsTable } from "./data-views";
import { ContentAdmin } from "./content-admin";
import { Badge, Empty, FormField, Modal, Notice, PanelHeading, SubmitButton, dateLabel, titleCase } from "./ui";

type Notify = (message:string,error?:boolean)=>void;
type MemberRole = Exclude<Role,"admin">;
const roleOptions:MemberRole[] = ["consumer","collector","recycler"];

export function AdminView({data,onRefresh,onSelect,onNotify}:{data:AdminData;onRefresh:()=>void;onSelect:(id:string)=>void;onNotify:Notify}) {
  const [tab,setTab] = useState("approvals");
  const [busy,setBusy] = useState<string|null>(null);
  const [error,setError] = useState("");
  const [proposal,setProposal] = useState<{user:User;role:MemberRole}|null>(null);
  const pending = data.centers.filter(center=>center.status==="pending");
  const tabs=[{id:"approvals",label:"Approvals",count:pending.length},{id:"people",label:"People",count:data.counts.users},{id:"requests",label:"Requests",count:data.counts.submissions},{id:"content",label:"Content"},{id:"audit",label:"Audit trail"}];
  function moveTab(event:KeyboardEvent<HTMLButtonElement>,index:number) {
    let next=index;
    if(event.key==="ArrowRight")next=(index+1)%tabs.length;
    else if(event.key==="ArrowLeft")next=(index+tabs.length-1)%tabs.length;
    else if(event.key==="Home")next=0;
    else if(event.key==="End")next=tabs.length-1;
    else return;
    event.preventDefault();setTab(tabs[next].id);setError("");
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  async function reviewCenter(id:string,status:"approved"|"rejected") {
    setBusy(id);setError("");
    try {
      await api(`/admin/centers/${encodeURIComponent(id)}`,json("PATCH",{status}));
      onNotify(status==="approved"?"Facility approved. The operator role is now active.":"Facility application rejected.");
      await onRefresh();
    } catch (e) {
      const message=e instanceof Error?e.message:"The review could not be saved.";
      setError(message);onNotify(message,true);
    } finally {setBusy(null);}
  }

  async function confirmRole(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(!proposal)return;
    setBusy(proposal.user.id);setError("");
    try {
      await api(`/admin/users/${encodeURIComponent(proposal.user.id)}`,json("PATCH",{role:proposal.role}));
      onNotify(`${proposal.user.name} now has the ${proposal.role} role.`);
      setProposal(null);await onRefresh();
    } catch (e) {
      const message=e instanceof Error?e.message:"The role could not be changed.";
      setError(message);onNotify(message,true);
    } finally {setBusy(null);}
  }

  return <div className="admin-view">
    <div className="admin-tabs tabs" role="tablist" aria-label="Administration sections">
      {tabs.map((item,index)=><button key={item.id} type="button" role="tab" id={`admin-tab-${item.id}`} aria-selected={tab===item.id} aria-controls={`admin-panel-${item.id}`} tabIndex={tab===item.id?0:-1} className={tab===item.id?"active":""} onClick={()=>{setTab(item.id);setError("");}} onKeyDown={event=>moveTab(event,index)}>{item.label}{item.count!==undefined&&<span>{item.count}</span>}</button>)}
    </div>
    {error&&!proposal&&<Notice error>{error}</Notice>}
    <section className="panel" role="tabpanel" id={`admin-panel-${tab}`} aria-labelledby={`admin-tab-${tab}`}>
      {tab==="approvals"&&<>
        <PanelHeading title="Facility applications" subtitle="Review the operator and facility details before approving participation."/>
        {pending.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>Facility</th><th>Contact</th><th>Operating details</th><th>Review</th></tr></thead><tbody>{pending.map(center=><tr key={center.id}><td><strong>{center.name}</strong><small>{titleCase(center.kind)} · {center.district}</small><small>{center.address}</small></td><td><a href={`mailto:${center.email}`}>{center.email}</a><small><a href={`tel:${center.phone}`}>{center.phone}</a></small></td><td>{center.hours}<small>{center.capacityKg.toLocaleString()} kg declared capacity</small><small>{center.categories.map(titleCase).join(", ")}</small></td><td><div className="field-row"><button className="button button-primary" type="button" disabled={busy!==null} onClick={()=>reviewCenter(center.id,"approved")}><Check size={16}/>{busy===center.id?"Saving…":"Approve"}</button><button className="button button-outline" type="button" disabled={busy!==null} onClick={()=>reviewCenter(center.id,"rejected")}><X size={16}/>Reject</button></div></td></tr>)}</tbody></table></div>:<Empty icon={<FileCheck2 size={29}/>} title="All applications reviewed" description="New collection and recycling facility applications will appear here for review."/>}
        {data.centers.some(center=>center.status!=="pending")&&<>
          <PanelHeading title="Reviewed facilities" subtitle="Approved facilities can receive assignments. Active work must be resolved before access is revoked."/>
          <div className="table-scroll"><table className="data-table"><thead><tr><th>Facility</th><th>District</th><th>Status</th><th>Review decision</th></tr></thead><tbody>{data.centers.filter(center=>center.status!=="pending").map(center=><tr key={center.id}><td><strong>{center.name}</strong><small>{titleCase(center.kind)}</small></td><td>{center.district}</td><td><Badge status={center.status}/></td><td><button className={center.status==="approved"?"button button-danger":"button button-outline"} disabled={busy!==null} type="button" onClick={()=>reviewCenter(center.id,center.status==="approved"?"rejected":"approved")}>{busy===center.id?"Saving…":center.status==="approved"?"Revoke approval":"Approve facility"}</button></td></tr>)}</tbody></table></div>
        </>}
      </>}
      {tab==="people"&&<>
        <PanelHeading title="People & permissions" subtitle="Manage consumer and facility roles. Changes appear in the audit trail."/>
        {data.users.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>Account</th><th>District</th><th>Joined</th><th>Role</th></tr></thead><tbody>{data.users.map(user=><tr key={user.id}>
          <td><strong>{user.name}</strong><small>{user.email}</small></td><td>{user.district||"Not provided"}</td><td>{dateLabel(user.createdAt)}</td>
          <td>{user.role==="admin"?<><strong>Administrator</strong><small>Fixed owner role</small></>:<label>
            <span className="sr-only">Role for {user.name}</span>
            <select value={user.role} disabled={busy!==null} onChange={event=>{
              const next=roleOptions.find(role=>role===event.target.value);
              if(next && next!==user.role){setError("");setProposal({user,role:next});}
            }}>{roleOptions.map(role=><option key={role} value={role}>{titleCase(role)}</option>)}</select>
          </label>}</td>
        </tr>)}</tbody></table></div>:<Empty icon={<Users size={29}/>} title="No accounts yet" description="Accounts appear after a visitor signs in."/>}
      </>}
      {tab==="requests"&&<>
        <PanelHeading title="Platform requests" subtitle="The 200 most recent submissions. Open a request to inspect its lifecycle and assign an approved facility." action={<a className="button button-outline" href="/api/research/export" download><Download size={16}/>Export monthly aggregates</a>}/>
        <SubmissionsTable items={data.submissions} onSelect={onSelect}/>
      </>}
      {tab==="content"&&<ContentAdmin onNotify={onNotify} onChanged={onRefresh}/>}
      {tab==="audit"&&<>
        <PanelHeading title="Accountability, recorded" subtitle="The 100 most recent server-recorded actions. Processing records cannot be edited through the application."/>
        {data.audit.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>Action</th><th>Actor</th><th>Record</th><th>Details</th><th>When</th></tr></thead><tbody>{data.audit.map(log=><tr key={log.id}><td><strong>{titleCase(log.action.replace(/\./g," "))}</strong></td><td>{data.users.find(user=>user.id===log.actorId)?.name||"Account"}<small>{log.actorId.slice(0,12)}</small></td><td>{titleCase(log.entityType)}<small>{log.entityId.slice(0,12)}</small></td><td>{log.detail||"—"}</td><td>{dateLabel(log.createdAt)}<small>{new Date(log.createdAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Dhaka"})} BST</small></td></tr>)}</tbody></table></div>:<Empty icon={<ShieldCheck size={29}/>} title="A clear audit trail" description="Account, facility, collection, and processing changes will be recorded here."/>}
      </>}
    </section>
    {proposal&&<Modal busy={busy!==null} title="Change account permissions" description="Review the account and new role before saving this administrative change." onClose={()=>{if(!busy){setProposal(null);setError("");}}}>
      <form onSubmit={confirmRole} className="form-grid">
        <div><strong>{proposal.user.name}</strong><p>{proposal.user.email}</p></div>
        <Notice>The role will change from <strong>{titleCase(proposal.user.role)}</strong> to <strong>{titleCase(proposal.role)}</strong>. Active assignments must be resolved before changing an operator’s role.</Notice>
        {error&&<Notice error>{error}</Notice>}
        <div className="field-row"><button className="button button-outline" type="button" disabled={busy!==null} onClick={()=>{setProposal(null);setError("");}}>Keep current role</button><SubmitButton busy={busy!==null}>Confirm role change</SubmitButton></div>
      </form>
    </Modal>}
  </div>;
}

export function SettingsView({user,onSaved,onNotify,runtime}:{user:User;onSaved:(user:User)=>void;onNotify:Notify;runtime?:LocalRuntime|null}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const memberIdentifier=!runtime && user.email.endsWith("@members.ecocircuit.invalid");
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();const form=new FormData(event.currentTarget);setBusy(true);setError("");
    try {
      const result=await api<{user:User}>("/me",json("PATCH",{name:String(form.get("name")||"").trim(),phone:String(form.get("phone")||"").trim(),district:String(form.get("district")||"").trim()}));
      onSaved(result.user);onNotify("Your profile has been saved.");
    } catch(e) {const message=e instanceof Error?e.message:"Your profile could not be saved.";setError(message);onNotify(message,true);}
    finally {setBusy(false);}
  }
  return <div className="settings-view">
    <section className="panel">
      <PanelHeading title="Your profile" subtitle="Keep the details used to coordinate your collection requests up to date."/>
      <form className="form-grid" onSubmit={save} aria-busy={busy}><fieldset className="form-fields form-grid" disabled={busy}>
        <FormField label="Full name" required><input name="name" autoComplete="name" minLength={2} maxLength={100} required defaultValue={user.name}/></FormField>
        <div className="field-row"><FormField label="Phone number" hint="Optional. Include your country code when needed."><input name="phone" type="tel" autoComplete="tel" maxLength={30} defaultValue={user.phone}/></FormField><FormField label="District" hint="Your usual location. Each submission keeps its own address."><input name="district" autoComplete="address-level2" maxLength={80} defaultValue={user.district}/></FormField></div>
        {error&&<Notice error>{error}</Notice>}
        <div><SubmitButton busy={busy}>Save profile</SubmitButton></div>
      </fieldset></form>
    </section>
    <section className="panel">
      <PanelHeading title="Identity & account access"/>
      <div className="form-grid"><div className="field-row">
        <FormField label={runtime?"Local account identifier":memberIdentifier?"Member identifier":"Sign-in email"}><input readOnly value={user.email} aria-readonly="true"/></FormField>
        <FormField label="Account role"><input readOnly value={titleCase(user.role)} aria-readonly="true"/></FormField>
      </div><Notice>{runtime?"Sign in with the owner password configured for this portable installation.":memberIdentifier?"EcoCircuit uses this identifier for your workspace records. Sign in with the private email address you registered with.":user.role==="admin"?"This is the site owner account. Administrator access is managed through the server configuration.":"The site owner manages permissions for collection and recycling operators."}</Notice><div><a className="button button-outline" href="/signout-with-chatgpt?return_to=%2F" target="_top"><LogOut size={17}/>Sign out</a></div></div>
    </section>
  </div>;
}

