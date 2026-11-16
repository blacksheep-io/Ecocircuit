import assert from "node:assert/strict";
import {test} from "node:test";
import {createContext,Script} from "node:vm";
import {THEME_STORAGE_KEY,parseThemePreference,resolveTheme,buildThemeBootstrap} from "../lib/theme-preference.ts";

function runBootstrap({stored=null,darkSystem=false,storageThrows=false,storageAccessorThrows=false,mediaThrows=false,mediaMissing=false}={}){
  const attributes=new Map([["data-theme","light"]]),classes=new Set(["existing-root-class"]),reads=[],writes=[],mediaCalls=[],changes=[];
  const style={colorScheme:"light",setProperty(name,value){this[name.replace(/-([a-z])/g,(_match,letter)=>letter.toUpperCase())]=value;}};
  const root={style,setAttribute(name,value){attributes.set(name,String(value));changes.push([name,String(value)]);},getAttribute(name){return attributes.get(name)??null;},removeAttribute(name){attributes.delete(name);}};
  root.dataset=new Proxy({}, {get:(_target,key)=>attributes.get("data-"+String(key).replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase())),set:(_target,key,value)=>{root.setAttribute("data-"+String(key).replace(/[A-Z]/g,letter=>"-"+letter.toLowerCase()),value);return true;}});
  root.classList={add(...names){for(const name of names)classes.add(name);},remove(...names){for(const name of names)classes.delete(name);},contains(name){return classes.has(name);},toggle(name,force){const next=force===undefined?!classes.has(name):Boolean(force);if(next)classes.add(name);else classes.delete(name);return next;}};
  Object.defineProperty(root,"className",{get:()=>[...classes].join(" "),set:value=>{classes.clear();for(const name of String(value).split(/\s+/).filter(Boolean))classes.add(name);}});
  const storage={getItem(key){reads.push(key);if(storageThrows)throw new Error("Storage read blocked");return key===THEME_STORAGE_KEY?stored:null;},setItem(key,value){writes.push([key,value]);throw new Error("Bootstrap must not rewrite preferences");},removeItem(key){writes.push([key,null]);throw new Error("Bootstrap must not remove preferences");}};
  const sandbox={document:{documentElement:root,querySelector:selector=>selector==="html"?root:null}};
  if(storageAccessorThrows)Object.defineProperty(sandbox,"localStorage",{get(){throw new Error("Storage access denied");}});else sandbox.localStorage=storage;
  if(!mediaMissing)sandbox.matchMedia=query=>{mediaCalls.push(query);if(mediaThrows)throw new Error("Media API unavailable");return {matches:darkSystem};};
  sandbox.window=sandbox;
  const context=createContext(sandbox,{codeGeneration:{strings:false,wasm:false}});
  new Script(buildThemeBootstrap()).runInContext(context,{timeout:100});
  return {theme:root.getAttribute("data-theme"),root,reads,writes,mediaCalls,changes,sandbox};
}

test("theme preferences accept only explicit supported stored values",()=>{
  assert.equal(THEME_STORAGE_KEY,"ecocircuit-theme");
  for(const value of ["light","dark","system"])assert.equal(parseThemePreference(value),value);
  for(const value of [null,undefined,"","Dark"," dark ","auto",0,false,{},[],Symbol("dark")])assert.equal(parseThemePreference(value),null);
});

test("first-visit and invalid preference remain light even on a dark system",()=>{
  assert.equal(resolveTheme(null,false),"light");assert.equal(resolveTheme(null,true),"light");
  for(const value of [undefined,"invalid","Dark",{}])assert.equal(resolveTheme(parseThemePreference(value),true),"light");
});

test("manual themes override the system while explicit system mode follows it",()=>{
  for(const system of [false,true]){assert.equal(resolveTheme("light",system),"light");assert.equal(resolveTheme("dark",system),"dark");}
  assert.equal(resolveTheme("system",false),"light");assert.equal(resolveTheme("system",true),"dark");
});

test("pre-paint bootstrap is self-contained, deterministic, and establishes a stored dark theme",()=>{
  const source=buildThemeBootstrap();assert.equal(typeof source,"string");assert.ok(source.length);assert.equal(buildThemeBootstrap(),source);
  const result=runBootstrap({stored:"dark",darkSystem:false,mediaThrows:true});assert.equal(result.theme,"dark");assert.deepEqual(result.reads,[THEME_STORAGE_KEY]);assert.equal(result.mediaCalls.length,0);assert.equal(result.writes.length,0);assert.ok(result.changes.some(([name,value])=>name==="data-theme"&&value==="dark"));assert.ok(result.root.classList.contains("existing-root-class"));
});

test("bootstrap defaults to light without consulting an operating-system dark preference",()=>{
  for(const stored of [null,"","invalid","DARK"]){const result=runBootstrap({stored,darkSystem:true});assert.equal(result.theme,"light");assert.equal(result.mediaCalls.length,0);assert.equal(result.writes.length,0);}
});

test("bootstrap preserves manual overrides and consults media only for saved system mode",()=>{
  for(const darkSystem of [false,true]){
    for(const stored of ["light","dark"]){const result=runBootstrap({stored,darkSystem});assert.equal(result.theme,stored);assert.equal(result.mediaCalls.length,0);assert.equal(result.writes.length,0);}
    const result=runBootstrap({stored:"system",darkSystem});assert.equal(result.theme,darkSystem?"dark":"light");assert.deepEqual(result.mediaCalls,["(prefers-color-scheme: dark)"]);assert.equal(result.writes.length,0,"Resolved appearance must not replace the persisted system preference");
  }
});

test("blocked storage and unavailable media APIs cannot break initial light rendering",()=>{
  for(const options of [{storageThrows:true,darkSystem:true},{storageAccessorThrows:true,darkSystem:true},{stored:"system",mediaMissing:true},{stored:"system",mediaThrows:true}]){const result=runBootstrap(options);assert.equal(result.theme,"light");assert.equal(result.writes.length,0);}
});

test("untrusted stored text never becomes code, a theme attribute, or a root-class replacement",()=>{
  for(const stored of ['dark";globalThis.injected=true;//',"</script><script>globalThis.injected=true</script>","__proto__","constructor"]){const result=runBootstrap({stored,darkSystem:true});assert.equal(result.theme,"light");assert.equal(result.sandbox.injected,undefined);assert.ok(result.root.classList.contains("existing-root-class"));assert.equal(result.writes.length,0);}
});
