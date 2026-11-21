"use client";

import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowLeft,ArrowRight,ChevronLeft,ChevronRight,QrCode,ShieldCheck} from "lucide-react";
import type {TrackingResult} from "../lib/trace-contracts";
import {api} from "./api-client";
import {ThemeControl} from "./theme-control";
import {TraceabilityPanel,TraceTimeline} from "./traceability";
import {Badge,Brand,CategoryLabel,FormField,Loading,Notice,PageHeading,PanelHeading} from "./ui";

function tokenFromInput(value:string) {
  const trimmed=value.trim();
  if(/^[a-f0-9]{64}$/i.test(trimmed))return trimmed.toLowerCase();
  try {return new URL(trimmed,window.location.origin).pathname.match(/^\/track\/([a-f0-9]{64})\/?$/i)?.[1]?.toLowerCase() || null;} catch {return null;}
}

export function TrackingPage({token}:{token?:string}) {
  const router=useRouter();
  const [result,setResult]=useState<TrackingResult|null>(null),[loading,setLoading]=useState(!!token),[error,setError]=useState("");
  const [input,setInput]=useState(""),[inputError,setInputError]=useState(""),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!token)return;
    const controller=new AbortController();
    api<TrackingResult>(`/track/${token}?page=${page}&limit=20`,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted){setResult(data);setError("");}}).catch(cause=>{if(!controller.signal.aborted){setResult(null);setError(cause instanceof Error?cause.message:"This tracking record could not be loaded.");}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[token,page,retry]);
  function openTracking(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();const next=tokenFromInput(input);
    if(!next){setInputError("Enter a complete EcoCircuit tracking link or its 64-character tracking code.");return;}
    router.push(`/track/${next}`);
  }
  const pages=result?.scope==="public"?Math.max(1,Math.ceil(result.eventPage.total/result.eventPage.limit)):1;
  return <div className="public-shell tracking-shell"><a className="skip-link" href="#tracking-content">Skip to tracking</a><header className="public-header"><Brand/><div className="button-group"><Link className="text-link" href="/track"><QrCode size={17}/>Scan or enter a code</Link><ThemeControl placement="standalone"/></div></header><main id="tracking-content" className="public-content tracking-content">
    <PageHeading eyebrow="FROM REQUEST TO RECOVERY" title={token?"A journey, accounted for.":"Follow the next chapter."} description={token?"Recorded checkpoints from the EcoCircuit lifecycle.":"Open a QR tracking link or enter its code to view a batch or individually tracked device."}/>
    {!token&&<section className="panel tracking-entry"><PanelHeading title="Scan or enter a tracking code" subtitle="Enter the code or link from a printed label. In the portable edition, scan with a USB QR scanner connected to the PC running EcoCircuit."/><form className="form-grid" onSubmit={openTracking}><FormField label="Tracking link or code" required><input required value={input} onChange={event=>{setInput(event.target.value);setInputError("");}} placeholder="Paste an EcoCircuit tracking link" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={!!inputError} aria-describedby={inputError?"tracking-input-error":undefined}/>{inputError&&<small id="tracking-input-error" className="trace-field-error">{inputError}</small>}</FormField><div><button type="submit" className="button button-primary">View journey<ArrowRight size={17}/></button></div></form><Notice>A QR link identifies the record; it does not grant access to private details. Public checkpoints appear only when the record owner has enabled sharing.</Notice></section>}
    {token&&loading&&<Loading label="Finding the recorded journey"/>}
    {token&&!loading&&error&&<section className="panel"><PanelHeading title="This journey is not available here"/><Notice error>{error}</Notice><p className="tracking-help">Public sharing may be disabled. If you are responsible for this record, sign in with an authorized account.</p><div className="button-group"><a className="button button-primary" href={`/signin-with-chatgpt?return_to=${encodeURIComponent(`/track/${token}`)}`}>Sign in to view<ArrowRight size={16}/></a><button type="button" className="button button-outline" onClick={()=>{setLoading(true);setError("");setRetry(value=>value+1);}}>Try again</button></div></section>}
    {token&&!loading&&result?.scope==="private"&&<section className="panel"><Notice><ShieldCheck size={16}/>You are viewing the private journey as an authorized account. Printed QR labels respect the record’s public-sharing setting.</Notice><TraceabilityPanel key={token} submissionId={result.submission.id} initialTrace={result} endpoint={`/track/${token}`}/></section>}
    {token&&!loading&&result?.scope==="public"&&<section className="panel public-tracking-record"><PanelHeading title={`Batch ${result.batchCode}`} action={<Badge status={result.status}/>}/><Notice>This is a public view of approved checkpoints. Personal information, operational notes, serial numbers, and evidence are restricted.</Notice><dl className="detail-grid"><div><dt>Device category</dt><dd><CategoryLabel category={result.category}/></dd></div><div><dt>Tracking scope</dt><dd>{result.individuallyTracked?"Individually tracked device":`${result.quantity} devices in this batch`}</dd></div></dl><h2 className="trace-section-title">Recorded checkpoints</h2><TraceTimeline events={result.events}/><div className="pagination"><span>Page {result.eventPage.page} of {pages}</span><div><button type="button" className="icon-button" disabled={page<=1} aria-label="Previous lifecycle page" onClick={()=>{setLoading(true);setError("");setPage(value=>value-1);}}><ChevronLeft size={18}/></button><button type="button" className="icon-button" disabled={page>=pages} aria-label="Next lifecycle page" onClick={()=>{setLoading(true);setError("");setPage(value=>value+1);}}><ChevronRight size={18}/></button></div></div></section>}
    <Link className="text-link tracking-back" href="/dashboard"><ArrowLeft size={16}/>Back to your workspace</Link>
  </main><footer className="workspace-footer"><span>Every device deserves a responsible next chapter.</span><span>EcoCircuit © 2026</span></footer></div>;
}
