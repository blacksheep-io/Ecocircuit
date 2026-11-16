"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";

const revealSelector = [
  ".mission-strip", ".home-section", ".category-section", ".global-section", ".community-cta",
  ".panel", ".metrics-grid", ".dashboard-two-col", ".dashboard-bottom", ".centers-grid",
  ".article-grid", ".network-banner", ".operations-summary", ".methodology-card", ".methodology-details", ".ecosystem-section",
].join(",");

/** Progressive enhancement: content stays visible without JavaScript or animation support. */
export function MotionScope({viewKey,children}:{viewKey:string;children:ReactNode}) {
  const scope = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const root=scope.current;
    if(!root)return;
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const seen=new WeakSet<Element>(),observed=new Set<HTMLElement>(),animations=new Map<HTMLElement,Animation>();
    let scrollFrame=0,scanFrame=0;
    const updateHeader=()=>{
      scrollFrame=0;
      document.documentElement.dataset.ecocircuitScrolled=window.scrollY>12?"true":"false";
    };
    const onScroll=()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(updateHeader);};
    updateHeader();window.addEventListener("scroll",onScroll,{passive:true});

    const finish=(element:HTMLElement)=>{
      seen.add(element);observed.delete(element);observer?.unobserve(element);
      animations.get(element)?.cancel();animations.delete(element);element.removeAttribute("data-motion-reveal");
    };
    const observer=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const element=entry.target as HTMLElement;
        observer?.unobserve(element);observed.delete(element);seen.add(element);
        if(preference.matches||element.contains(document.activeElement)||typeof element.animate!=="function"){
          finish(element);continue;
        }
        try {
          const animation=element.animate([{opacity:.35,transform:"translate3d(0,12px,0)"},{opacity:1,transform:"translate3d(0,0,0)"}],{duration:380,easing:"cubic-bezier(.22,1,.36,1)"});
          animations.set(element,animation);animation.finished.then(()=>finish(element),()=>finish(element));
        }catch{finish(element);}
      }
    },{threshold:.04}):null;
    const scan=()=>{
      scanFrame=0;if(preference.matches||!observer)return;
      for(const element of root.querySelectorAll<HTMLElement>(revealSelector)){
        if(seen.has(element)||observed.has(element))continue;
        const ancestor=element.parentElement?.closest(revealSelector);
        if(ancestor&&root.contains(ancestor))continue;
        const bounds=element.getBoundingClientRect();
        if(bounds.top<window.innerHeight+16||element.contains(document.activeElement)){seen.add(element);continue;}
        element.dataset.motionReveal="observed";observed.add(element);observer.observe(element);
      }
    };
    const scheduleScan=()=>{if(!scanFrame)scanFrame=requestAnimationFrame(scan);};
    // Numeric text animation never triggers another layout scan.
    const mutationObserver=typeof MutationObserver!=="undefined"?new MutationObserver(records=>{
      if(records.some(record=>Array.from(record.addedNodes).some(node=>node.nodeType===1)))scheduleScan();
    }):null;
    mutationObserver?.observe(root,{childList:true,subtree:true});
    const focusVisible=(event:FocusEvent)=>{
      if(!(event.target instanceof Element))return;
      for(const element of [...observed,...animations.keys()])if(element.contains(event.target))finish(element);
    };
    const preferenceChanged=()=>{
      if(preference.matches)for(const element of [...observed,...animations.keys()])finish(element);
      else scheduleScan();
    };
    root.addEventListener("focusin",focusVisible);preference.addEventListener("change",preferenceChanged);scan();
    return ()=>{
      observer?.disconnect();mutationObserver?.disconnect();window.removeEventListener("scroll",onScroll);
      root.removeEventListener("focusin",focusVisible);preference.removeEventListener("change",preferenceChanged);
      cancelAnimationFrame(scrollFrame);cancelAnimationFrame(scanFrame);
      for(const element of [...observed,...animations.keys()])finish(element);
    };
  },[viewKey]);
  return <div ref={scope} className="motion-scope" data-motion-view={viewKey}>{children}</div>;
}

/** Initial output and accessible text always contain the actual supplied value. */
export function AnimatedNumber({value,maximumFractionDigits=1,className=""}:{value:number;maximumFractionDigits?:number;className?:string}) {
  const visual=useRef<HTMLSpanElement>(null),lastValue=useRef(value),displayedValue=useRef(value);
  const digits=Number.isFinite(maximumFractionDigits)?Math.max(0,Math.min(6,Math.trunc(maximumFractionDigits))):1;
  const formatter=useMemo(()=>new Intl.NumberFormat("en-GB",{maximumFractionDigits:digits}),[digits]);
  const finalLabel=Number.isFinite(value)?formatter.format(value):"—";
  useEffect(()=>{
    const node=visual.current,previous=lastValue.current;
    lastValue.current=value;if(!node)return;
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");let frame=0;
    const finish=()=>{cancelAnimationFrame(frame);node.textContent=finalLabel;displayedValue.current=value;};
    if(Object.is(previous,value)||!Number.isFinite(value)||!Number.isFinite(displayedValue.current)||preference.matches){finish();return;}
    const from=displayedValue.current,started=performance.now();
    const tick=(time:number)=>{
      const progress=Math.min(1,(time-started)/250),eased=1-Math.pow(1-progress,3);
      displayedValue.current=from+(value-from)*eased;node.textContent=formatter.format(displayedValue.current);
      if(progress<1)frame=requestAnimationFrame(tick);else finish();
    };
    const preferenceChanged=()=>{if(preference.matches)finish();};
    preference.addEventListener("change",preferenceChanged);frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);preference.removeEventListener("change",preferenceChanged);};
  },[value,formatter,finalLabel]);
  return <span className={`animated-number ${className}`.trim()}><span ref={visual} aria-hidden="true">{finalLabel}</span><span className="sr-only">{finalLabel}</span></span>;
}
