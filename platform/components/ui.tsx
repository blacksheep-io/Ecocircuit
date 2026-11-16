"use client";

import { Children, cloneElement, createContext, isValidElement, useContext, useEffect, useId, useRef, type ReactElement, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Battery, Check, CheckCircle2, ChevronRight, CircleHelp, Computer, Cpu, Laptop, Loader2, Monitor, Network, Package, Recycle, Smartphone, X } from "lucide-react";

export const categoryLabels: Record<string,string> = {computers:"Computers & laptops",phones:"Phones & tablets",batteries:"Batteries",displays:"TVs & displays",household:"Household electronics",networking:"Networking equipment",peripherals:"Peripherals & accessories",other:"Other electronics"};
export type CategoryOption = {id:string;name:string;enabled:boolean};
export const CategoryNamesContext = createContext(categoryLabels);
export const useCategoryNames = () => useContext(CategoryNamesContext);
export function CategoryLabel({category}:{category:string}) {const names=useCategoryNames();return <>{names[category] || titleCase(category)}</>;}
export const categoryIcons = {computers:Laptop,phones:Smartphone,batteries:Battery,displays:Monitor,household:Computer,networking:Network,peripherals:Cpu,other:Package};
export const districts = ["Dhaka","Chattogram","Gazipur","Narayanganj","Rajshahi","Khulna","Sylhet","Barishal","Rangpur","Mymensingh","Cumilla","Other"];
export const titleCase = (s:string) => s.replace(/[-_]/g," ").replace(/\b\w/g,c=>c.toUpperCase());
export const dateLabel = (s:string) => new Date(s).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Dhaka"});
export function numberLabel(n:number,digits=1) {
  if(!Number.isFinite(n))return "—";
  const requested=Number.isFinite(digits)?Math.max(0,Math.min(6,Math.trunc(digits))):1;
  const precision=n!==0&&Math.abs(n)<1?Math.max(requested,Math.min(6,Math.ceil(-Math.log10(Math.abs(n)))+1)):requested;
  return new Intl.NumberFormat("en-GB",{maximumFractionDigits:precision}).format(n);
}

export function Brand({small=false}:{small?:boolean}) { return <Link className={`brand ${small?"brand-small":""}`} href="/" aria-label="EcoCircuit home"><span className="brand-mark"><Recycle size={small?22:27} strokeWidth={2}/></span><span>eco<span className="brand-light">circuit</span><span className="brand-dot">.</span></span></Link>; }
export function Badge({status}:{status:string}) { return <span className={`badge badge-${status}`}><span/>{titleCase(status)}</span>; }
export function CategoryIcon({category,size=21}:{category:string;size?:number}) { const Icon = categoryIcons[category as keyof typeof categoryIcons] || Package; return <Icon size={size} strokeWidth={1.7}/>; }
export function Empty({icon,title,description,action}:{icon?:ReactNode;title:string;description:string;action?:ReactNode}) { return <div className="empty"><span className="empty-icon">{icon || <Package size={29} strokeWidth={1.4}/>}</span><h3>{title}</h3><p>{description}</p>{action}</div>; }
export function LoadingSkeleton({label="Loading your workspace",variant="workspace"}:{label?:string;variant?:"workspace"|"table"|"metrics"}) {
  return <div className={`loading-state skeleton-${variant}`} role="status" aria-live="polite" aria-busy="true"><div className="loading-caption"><Loader2 className="spin" size={18} aria-hidden="true"/><span>{label}…</span></div><div className="loading-skeleton" aria-hidden="true">{variant==="workspace"&&<div className="skeleton-heading"><span/><span/></div>}{variant!=="table"&&<div className="skeleton-metrics">{[0,1,2,3].map(item=><div key={item}><span/><span/><span/></div>)}</div>}{variant!=="metrics"&&<div className="skeleton-table">{[0,1,2,3].map(row=><div key={row}><span/><span/><span/></div>)}</div>}</div></div>;
}
export function Loading({label="Loading your workspace",variant="workspace"}:{label?:string;variant?:"workspace"|"table"|"metrics"}) {return <LoadingSkeleton label={label} variant={variant}/>;}
export function PageHeading({eyebrow,title,description,action}:{eyebrow?:string;title:string;description?:string;action?:ReactNode}) {return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;}
export function PanelHeading({title,subtitle,action}:{title:string;subtitle?:string;action?:ReactNode}) {return <div className="panel-heading"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>;}
export function Modal({title,description,children,onClose,wide=false,busy=false}:{title:string;description?:string;children:ReactNode;onClose:()=>void;wide?:boolean;busy?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),id=useId();
  const headingId=`dialog-${id}-heading`,descriptionId=`dialog-${id}-description`;
  useEffect(()=>{
    const dialog=ref.current,trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    if(!dialog)return;
    if(!dialog.open)dialog.showModal();
    const firstField=dialog.querySelector<HTMLElement>("[autofocus], [data-dialog-initial-focus], form input:not([type='hidden']):not([type='file']):not([disabled]), form select:not([disabled]), form textarea:not([disabled])");
    (firstField||heading.current)?.focus({preventScroll:true});
    return ()=>{
      if(dialog.open)dialog.close();
      requestAnimationFrame(()=>{if(trigger?.isConnected&&!document.querySelector("dialog[open]"))trigger.focus({preventScroll:true});});
    };
  },[]);
  return <dialog className={`modal ${wide?"modal-wide":""}`} ref={ref} onCancel={event=>{event.preventDefault();if(!busy)onClose();}} onClick={event=>{if(event.target===ref.current&&!busy)onClose();}} aria-labelledby={headingId} aria-describedby={description?descriptionId:undefined} aria-modal="true" aria-busy={busy||undefined}><div className="modal-inner"><div className="modal-head"><div><span className="eyebrow">ECOCIRCUIT</span><h2 ref={heading} tabIndex={-1} id={headingId}>{title}</h2>{description&&<p id={descriptionId}>{description}</p>}</div><button className="icon-button" type="button" disabled={busy} aria-label="Close dialog" onClick={()=>{if(!busy)onClose();}}><X size={21} aria-hidden="true"/></button></div>{children}</div></dialog>;
}
type FieldControlProps={id?:string;required?:boolean;children?:ReactNode;"aria-describedby"?:string};
function nativeControls(children:ReactNode):ReactElement<FieldControlProps>[] {
  const found:ReactElement<FieldControlProps>[]=[];
  Children.forEach(children,child=>{
    if(!isValidElement<FieldControlProps>(child)||typeof child.type!=="string")return;
    if(["input","select","textarea"].includes(child.type))found.push(child);
    else if(child.props.children)found.push(...nativeControls(child.props.children));
  });
  return found;
}
function connectControl(children:ReactNode,target:ReactElement<FieldControlProps>,props:FieldControlProps):ReactNode {
  return Children.map(children,child=>{
    if(!isValidElement<FieldControlProps>(child))return child;
    if(child===target)return cloneElement(child,props);
    if(typeof child.type==="string"&&child.props.children)return cloneElement(child,{},connectControl(child.props.children,target,props));
    return child;
  });
}
export function FormField({label,children,hint,required=false}:{label:string;children:ReactNode;hint?:string;required?:boolean}) {
  const generated=useId(),controls=nativeControls(children),control=controls.length===1?controls[0]:null;
  const labelId=`field-${generated}-label`,hintId=`field-${generated}-hint`,controlId=control?.props.id||`field-${generated}`;
  const describedBy=[control?.props["aria-describedby"],hint?hintId:undefined].filter(Boolean).join(" ")||undefined;
  const connected=control?connectControl(children,control,{id:controlId,required:control.props.required===undefined?required:control.props.required,"aria-describedby":describedBy}):children;
  const labelContent=<>{label}{required&&<b aria-hidden="true"> *</b>}</>;
  return <div className="field" role={control?undefined:"group"} aria-labelledby={control?undefined:labelId} aria-describedby={!control&&hint?hintId:undefined}>{control?<label className="field-label" id={labelId} htmlFor={controlId}>{labelContent}</label>:<span className="field-label" id={labelId}>{labelContent}</span>}{connected}{hint&&<small id={hintId}>{hint}</small>}</div>;
}
export function Notice({children,error=false}:{children:ReactNode;error?:boolean}) {return <div className={`notice ${error?"notice-error":""}`} role={error?"alert":"note"}>{error?<CircleHelp size={18}/>:<CheckCircle2 size={18}/>}<div>{children}</div></div>;}
export function SubmitButton({busy,children}:{busy:boolean;children:ReactNode}) {return <button className="button button-primary" disabled={busy} aria-busy={busy} type="submit">{busy?<Loader2 size={17} className="spin" aria-hidden="true"/>:<Check size={17} aria-hidden="true"/>} {busy?"Saving…":children}</button>;}
export function TextLink({children,onClick}:{children:ReactNode;onClick:()=>void}) {return <button className="text-link" onClick={onClick}>{children}<ArrowUpRight size={16}/></button>;}
export function StepTrail({current}:{current:number}) {return <ol className="step-trail" aria-label={`Submission progress, step ${current+1} of 3`}>{["Your device","Collection","Review"].map((name,i)=><li key={name} aria-current={i===current?"step":undefined} className={i===current?"current":i<current?"done":""}><span aria-hidden="true">{i<current?<Check size={13}/>:i+1}</span>{name}{i<2&&<ChevronRight size={13} aria-hidden="true"/>}</li>)}</ol>;}

export function CircuitArt({compact=false}:{compact?:boolean}) {
  return <div className={`circuit-art ${compact?"circuit-compact":""}`} aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-orbit orbit-three"/><div className="art-cross cross-one">+</div><div className="art-cross cross-two">+</div><div className="art-cross cross-three">+</div><div className="art-board"><svg viewBox="0 0 360 240" fill="none"><g stroke="#96bd85" strokeWidth="1.3" opacity=".55"><path d="M0 36h65l25 25h60M0 51h55l25 25h70M0 66h45l26 26h79M0 82h30l29 29h91M360 28h-72l-27 27h-50M360 45h-59l-27 27h-63M360 64h-42l-28 28h-79M360 83h-27l-30 30h-92M20 240v-63l43-43h87M45 240v-50l39-39h66M72 240v-36l37-37h41M360 209h-72l-45-45h-31M360 227h-84l-47-47h-18M160 0v55M180 0v55M200 0v55M160 178v62M180 178v62M200 178v62"/></g><g fill="#b3ce93">{[[43,36],[22,51],[328,28],[338,64],[20,210],[45,222],[180,20],[200,225],[326,227]].map(([x,y])=><circle key={`${x}-${y}`} cx={x} cy={y} r="3"/>)}</g><rect x="125" y="58" width="108" height="120" rx="4" fill="#132f26" stroke="#c2d5a8"/><rect x="137" y="70" width="84" height="96" rx="3" stroke="#708d62"/><path d="m156 111 13-20 13 20h-10v16h-15v-16ZM203 127l-13 20-13-20h10v-16h15v16Z" fill="#caeb9e"/>{[0,1,2,3,4,5,6,7].map(i=><g key={i} stroke="#d4debd" strokeWidth="4"><path d={`M115 ${72+i*13}h10M233 ${72+i*13}h10`}/></g>)}</svg></div><div className="art-phone"><div className="phone-speaker"/><Recycle size={40} strokeWidth={1}/><div className="phone-line"/></div><div className="art-chip"><Cpu size={37} strokeWidth={1}/></div><div className="art-battery"><span/><span/><span/><span/></div><span className="art-label"><span/>DESIGNED FOR A SECOND LIFE</span></div>;
}
