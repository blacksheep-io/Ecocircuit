"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Expand, Layers3, PackageCheck, Pause, Play, Recycle, ScanLine, Smartphone, Truck } from "lucide-react";

const stages = [
  {id:"intake",name:"Device intake",short:"Intake",icon:Smartphone,x:150,y:335,width:100,depth:75,height:48,
    title:"Start with what you have.",description:"Describe the device, its condition and quantity. A submission creates a traceable request; its weight is an estimate until an operator measures it.",record:"Platform checkpoint: request submitted",route:"A clear device record gives the next operator useful context."},
  {id:"collection",name:"Collection",short:"Collection",icon:Truck,x:300,y:235,width:115,depth:75,height:57,
    title:"A responsible next stop.",description:"An administrator assigns an approved organization. The operator accepts the work and records collection before devices continue toward processing.",record:"Platform checkpoint: assigned → collected",route:"Pickup and drop-off preferences support coordination; they do not guarantee a collection."},
  {id:"assessment",name:"Assessment",short:"Assessment",icon:ScanLine,x:480,y:230,width:100,depth:85,height:96,
    title:"Assess the possible next life.",description:"An authorized recycler inspects the devices. Reuse, refurbishment and material recovery are possible routes; the appropriate outcome depends on the actual equipment.",record:"Workflow context: accepted recycling assignment",route:"Assessment is illustrated as a physical activity, not a separate software status or an automated diagnosis."},
  {id:"processing",name:"Processing",short:"Processing",icon:Layers3,x:470,y:360,width:130,depth:95,height:110,
    title:"Measure the work, not a promise.",description:"The recycler starts processing and records measured input and outcome weights. The application checks that the recorded outcome mass balances with the input.",record:"Platform checkpoint: processing",route:"Device estimates remain separate from operator measurements."},
  {id:"recovery",name:"Recorded outcomes",short:"Outcomes",icon:Recycle,x:680,y:385,width:80,depth:60,height:68,
    title:"Account for the final outcome.",description:"A completed record distinguishes reuse, refurbishment, material recovery and residual disposal. Possible circular routes are shown here; recovery is never assumed for every device.",record:"Platform checkpoint: completed",route:"Measured outcomes feed platform analytics. The illustration makes no carbon, certification or landfill-diversion claim."},
] as const;

const connections = [
  "M250 384 L321 344 L367 319",
  "M436 299 L484 326 L550 288",
  "M625 278 L674 307 L585 358",
  "M631 441 L671 463 L734 427",
];
const circularRoute="M783 426 L710 461 L532 558 L217 387";

function Station({stage,index,active}:{stage:typeof stages[number];index:number;active:boolean}) {
  const {x,y,width:w,depth:d,height:h}=stage;
  const roof=`0,${-h} ${w},${w*.5-h} ${w+d},${w*.5-d*.5-h} ${d},${-d*.5-h}`;
  const front=`0,${-h} ${w},${w*.5-h} ${w},${w*.5} 0,0`;
  const side=`${w},${w*.5-h} ${w+d},${w*.5-d*.5-h} ${w+d},${w*.5-d*.5} ${w},${w*.5}`;
  const panel=`${d*.3},${-h-d*.15} ${d*.3+w*.6},${-h-d*.15+w*.3} ${d*.72+w*.6},${-h-d*.36+w*.3} ${d*.72},${-h-d*.36}`;
  return <g className={`scene-node ${active?"scene-node-active":""}`} transform={`translate(${x} ${y})`}>
    <polygon className="scene-station-pad" points={`-15,8 ${w},${w*.5+17} ${w+d+17},${w*.5-d*.5+7} ${d},${-d*.5-11}`}/>
    <g className="scene-structure">
      <polygon className="scene-building-front" points={front}/><polygon className="scene-building-side" points={side}/><polygon className="scene-building-roof" points={roof}/>
      <polygon className={`scene-roof-panel ${index===3?"scene-solar-panel":""}`} points={panel}/>
      {[0,1,2].map(window=>{
        const start=w*(.15+window*.24),end=start+w*.13,top=-h+19;
        return <polygon key={window} className="scene-window" points={`${start},${start*.5+top} ${end},${end*.5+top} ${end},${end*.5+top+17} ${start},${start*.5+top+17}`}/>;
      })}
      <path className="scene-building-seam" d={`M0 -9 ${w} ${w*.5-9} ${w+d} ${w*.5-d*.5-9}`}/>
      {index===3&&<g className="scene-roof-machinery"><path d={`M${w*.54} ${w*.27-h-11}v-21l26-15 21 11v22l-26 15z`}/><path d={`M${w*.54} ${w*.27-h-32}l21 11 26-15m-26 15v22`}/></g>}
      {index===4&&<g className="scene-recovery-symbol" transform={`translate(${w*.3} ${w*.15-h+23})`}><path d="m0 0 8-6 7 12-6 1m8 5-1 9-15-1 2-6m-6 1-7-4 7-13 4 5"/></g>}
      <g className="scene-station-marker" transform={`translate(${d*.55+w*.48} ${w*.24-d*.275-h-7})`}><circle r="13"/><text y="3.7" textAnchor="middle">0{index+1}</text></g>
    </g>
    <text className="scene-station-label" x={(w+d)*.5} y={w*.5+34} textAnchor="middle">{stage.short.toUpperCase()}</text>
  </g>;
}

export function EcosystemScene({compact=false}:{compact?:boolean}) {
  const [selected,setSelected]=useState(0),[tracing,setTracing]=useState(false),[focused,setFocused]=useState(false);
  const root=useRef<HTMLElement>(null),unique=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const stage=stages[selected],panelId=`ecosystem-detail-${unique}`,headingId=`ecosystem-heading-${unique}`;
  const clipId=`ecosystem-ground-${unique}`,arrowId=`ecosystem-arrow-${unique}`;
  const focusBox=`${stage.x-55} ${stage.y-stage.height-100} ${stage.width+stage.depth+110} ${stage.height+210}`;
  useEffect(()=>{
    const element=root.current;if(!element)return;
    const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{element.dataset.inView=entries[0]?.isIntersecting?"true":"false";},{threshold:.08}):null;
    if(observer)observer.observe(element);else element.dataset.inView="true";
    const visibility=()=>{element.dataset.pageActive=document.hidden?"false":"true";};
    visibility();document.addEventListener("visibilitychange",visibility);
    return ()=>{observer?.disconnect();document.removeEventListener("visibilitychange",visibility);};
  },[]);

  return <section ref={root} className={`ecosystem-section ${compact?"ecosystem-compact":""} ${tracing?"ecosystem-tracing":""}`} aria-labelledby={headingId} data-in-view="false" data-page-active="true">
    <div className="section-title ecosystem-heading"><div><div className="eyebrow">THE CIRCULAR SYSTEM, EXPLAINED</div><h2 id={headingId}>One connected journey.<br/>More possible futures.</h2></div><p>Explore how the digital record connects<br className="desktop-break"/> with the work behind responsible recovery.</p></div>
    <div className="ecosystem-experience">
      <div className="ecosystem-visual">
        <div className="scene-toolbar"><span className="scene-illustration-label"><span/>ILLUSTRATIVE ECOSYSTEM</span><div><button type="button" className="scene-tool" aria-pressed={tracing} onClick={()=>setTracing(value=>!value)}>{tracing?<Pause size={13} aria-hidden="true"/>:<Play size={13} aria-hidden="true"/>}{tracing?"Clear trace":"Trace flow"}</button><button type="button" className="scene-tool" aria-pressed={focused} onClick={()=>setFocused(value=>!value)}><Expand size={13} aria-hidden="true"/>{focused?"Overview":"Focus stage"}</button></div></div>
        <svg className="ecosystem-canvas" viewBox={focused?focusBox:"0 0 1000 640"} role="img" aria-labelledby={`ecosystem-title-${unique} ecosystem-desc-${unique}`} preserveAspectRatio="xMidYMid meet">
          <title id={`ecosystem-title-${unique}`}>{`Illustrative circular electronics ecosystem: ${stage.name}`}</title>
          <desc id={`ecosystem-desc-${unique}`}>An isometric concept campus connects device intake, collection, assessment, processing, and recorded outcomes. Use the stage buttons to explore each activity. This is an educational illustration, not an actual facility or live operational map.</desc>
          <defs><clipPath id={clipId}><polygon points="90,335 485,120 915,353 523,573"/></clipPath><marker id={arrowId} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 5 2.5 0 5z" fill="#90ad70"/></marker></defs>
          <g className="scene-campus-base"><polygon points="90,335 523,573 523,593 90,355"/><polygon points="523,573 915,353 915,373 523,593"/><polygon className="scene-campus-floor" points="90,335 485,120 915,353 523,573"/></g>
          <g clipPath={`url(#${clipId})`} className="scene-floor-grid">{[0,1,2,3,4,5,6,7,8,9].map(line=><g key={line}><path d={`M${65+line*95} 65l620 340`}/><path d={`M${-195+line*110} 650l850-475`}/></g>)}</g>
          <g className="scene-roads"><path d="M130 335 521 548 876 349"/><path d="m229 282 530 286M387 196l395 215"/></g>
          <g className="scene-connections">{connections.map((path,index)=><g key={path} className={`scene-connection ${index<selected?"scene-connection-past":""}`}><path className="scene-flow-track" d={path}/><path className="scene-flow-trace" d={path} markerEnd={`url(#${arrowId})`}/></g>)}<path className="scene-circular-route" d={circularRoute} markerEnd={`url(#${arrowId})`}/></g>
          <g className="scene-small-garden"><path d="m115 327 29-16 35 19-30 16zM825 335l24-14 32 17-24 14z"/><path d="m129 324 9 5m-1-10 10 5m696 11 10 5"/></g>
          {stages.map((item,index)=><Station key={item.id} stage={item} index={index} active={selected===index}/>)}
          <g className="scene-vehicle" transform="translate(286 358)"><path d="m0-22 28-16 39 21-28 16z"/><path d="M0-22v20l39 21V-1z"/><path d="m39-1 28-16v20L39 19z"/><path d="m44-2 16-9v9L44 7z"/><ellipse cx="13" cy="8" rx="4" ry="6"/><ellipse cx="53" cy="14" rx="4" ry="6"/></g>
          <g className="scene-materials" transform="translate(815 365)"><path d="m0-17 14-8 16 9-14 8zM0-17v20l16 9V-8m0 20 14-8v-20"/><path d="m-31-1 14-8 16 9-14 8zM-31-1v20l16 9V8m0 20 14-8V0"/></g>
          {!focused&&<text className="scene-route-label" x="468" y="524" textAnchor="middle" transform="rotate(29 468 524)">POSSIBLE CIRCULAR ROUTES</text>}
        </svg>
        <div className="scene-caption"><span><i/>Connected workflow</span><span><i/>Possible return routes</span><small>Concept diagram · not a real facility</small></div>
      </div>
      <div className="ecosystem-controls"><span className="eyebrow">EXPLORE THE LIFECYCLE</span><div className="scene-stages" role="group" aria-label="Select a lifecycle stage">{stages.map((item,index)=>{const Icon=item.icon;return <button key={item.id} type="button" aria-pressed={selected===index} aria-controls={panelId} onClick={()=>setSelected(index)}><span className="scene-stage-number">0{index+1}</span><Icon size={17} aria-hidden="true"/><span>{item.name}</span><ArrowUpRight size={13} aria-hidden="true"/></button>;})}</div><div className="scene-detail" id={panelId} aria-live="polite" aria-atomic="true"><span className="scene-checkpoint"><PackageCheck size={13} aria-hidden="true"/>{stage.record}</span><h3>{stage.title}</h3><p>{stage.description}</p><p className="scene-route-note">{stage.route}</p></div></div>
    </div><p className="ecosystem-footnote">Explore stages or focus a station for a closer view. Flow tracing is optional and follows your reduced-motion preference. This conceptual scene does not represent operating locations or measured platform activity.</p>
  </section>;
}
