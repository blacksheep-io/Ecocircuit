"use client";

import {useEffect, useMemo, useRef, useState, useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import Image from "next/image";
import Link from "next/link";
import {ArrowUpRight, Printer} from "lucide-react";
import type {PrivateTrace} from "../lib/trace-contracts";
import {qrSvgDataUrl} from "../lib/qr";
import {FormField, Notice, dateLabel} from "./ui";

const subscribeToOrigin = () => () => {};
const readOrigin = () => window.location.origin;
const serverOrigin = () => "";

type Label = {batchCode:string; deviceId?:string; url:string; image:string};

function LabelCard({label, print = false}: {label:Label; print?:boolean}) {
  return <article className="trace-label">
    <div className="trace-label-art">
      <Image src={label.image} width={148} height={148} loading="eager" unoptimized alt="EcoCircuit tracking QR code"/>
    </div>
    <div>
      <span className="eyebrow">EcoCircuit · {label.deviceId ? "Device" : "Batch"}</span>
      <strong>{label.batchCode}</strong>
      {label.deviceId && <small>Device {label.deviceId}</small>}
      {print
        ? <span className="trace-print-url">{label.url}</span>
        : <Link className="text-link trace-label-link" href={new URL(label.url).pathname} prefetch={false}>Open tracking<ArrowUpRight size={14}/></Link>}
    </div>
  </article>;
}

export function TraceLabels({trace}: {trace:PrivateTrace}) {
  const origin=useSyncExternalStore(subscribeToOrigin,readOrigin,serverOrigin);
  const [selectedId,setSelectedId]=useState(trace.selectedDeviceId ?? "");
  const [printing,setPrinting]=useState(false);
  const [printError,setPrintError]=useState("");
  const printRoot=useRef<HTMLDivElement>(null);
  const selected=trace.devices.find(device => device.id === selectedId);
  const token=selected?.publicToken ?? trace.batch.publicToken;
  const url=origin ? `${origin}/track/${token}` : "";
  const image=useMemo(() => url ? qrSvgDataUrl(url) : "",[url]);
  const label={batchCode:trace.batch.batchCode,deviceId:selected?.id,image,url};
  const loopback=origin && ["localhost","127.0.0.1","[::1]"].includes(new URL(origin).hostname);

  useEffect(() => {
    if(!printing)return;
    let active=true;
    const finish=()=>setPrinting(false);
    window.addEventListener("afterprint",finish);
    async function printLabel() {
      try {
        const imageElement=printRoot.current?.querySelector("img");
        if(!imageElement)throw new Error("Missing label");
        await imageElement.decode();
        if(active)window.print();
      } catch {
        if(active){setPrintError("The QR image could not be printed. Reopen the label and try again.");setPrinting(false);}
      }
    }
    void printLabel();
    return () => {active=false;window.removeEventListener("afterprint",finish);};
  },[printing]);

  return <div className="trace-label-picker">
    {trace.devices.length > 0 && <FormField label="Choose a QR label">
      <select value={selected?.id ?? ""} onChange={event=>{setSelectedId(event.target.value);setPrintError("");}}>
        <option value="">Entire batch</option>
        {trace.devices.map(device=><option key={device.id} value={device.id}>{device.label} · {device.id.slice(-8)}</option>)}
      </select>
    </FormField>}
    {image && <LabelCard label={label}/>}
    {selected && <details className="trace-device-details" key={selected.id}><summary>Private device details</summary><dl className="detail-grid"><div><dt>Device label</dt><dd>{selected.label}</dd></div>{selected.serialNumber && <div><dt>Serial number</dt><dd>{selected.serialNumber}</dd></div>}<div><dt>Registered</dt><dd>{dateLabel(selected.createdAt)}</dd></div></dl></details>}
    {loopback && <p className="trace-intro">This label opens on this computer. Use a USB QR scanner here, or paste the scanned link on the <Link href="/track">tracking page</Link>.</p>}
    <button type="button" className="button button-outline" disabled={!image || printing} onClick={()=>{setPrintError("");setPrinting(true);}}>
      <Printer size={16}/>Print {selected ? "device" : "batch"} label
    </button>
    {printError && <Notice error>{printError}</Notice>}
    {printing && createPortal(<div ref={printRoot} className="trace-label-print-root"><LabelCard print label={label}/></div>,document.body)}
  </div>;
}
