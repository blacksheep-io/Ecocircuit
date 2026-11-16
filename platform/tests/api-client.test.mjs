import test from "node:test";
import assert from "node:assert/strict";
import {api,ApiError,json} from "../components/api-client.ts";

test("empty successful collections remain valid data",async t=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({data:[]}));
  assert.deepEqual(await api("/centers"),[]);
});

test("a malformed success cannot masquerade as a completed action",async t=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({ok:true}));
  await assert.rejects(api("/submissions",json("POST",{title:"Device"})),error=>error instanceof ApiError&&error.message.includes("incomplete response"));
});

test("safe server validation messages and fields reach the form",async t=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({error:{message:"Outcome weights must balance.",fields:{measuredWeightKg:"Check the total."}}},{status:422}));
  await assert.rejects(api("/processing",json("POST",{})),error=>error instanceof ApiError&&error.message==="Outcome weights must balance."&&error.fields.measuredWeightKg==="Check the total.");
});

test("network failures provide actionable feedback without exposing browser errors",async t=>{
  t.mock.method(globalThis,"fetch",async()=>{throw new TypeError("Failed to fetch");});
  await assert.rejects(api("/impact"),error=>error instanceof ApiError&&error.message.includes("Check your connection")&&!error.message.includes("TypeError"));
});

test("cancelled obsolete searches preserve their cancellation signal",async t=>{
  const controller=new AbortController();controller.abort();
  const cancelled=new DOMException("Search superseded","AbortError");
  t.mock.method(globalThis,"fetch",async()=>{throw cancelled;});
  await assert.rejects(api("/submissions?search=old",{signal:controller.signal}),error=>error===cancelled);
});

test("JSON requests preserve Headers inputs and explicitly disable response caching",async t=>{
  let observed;
  t.mock.method(globalThis,"fetch",async(url,options)=>{observed={url,options};return Response.json({data:{saved:true}});});
  const result=await api("/me",{...json("PATCH",{name:"New name"}),headers:new Headers({"X-Request-Context":"profile"})});
  assert.equal(result.saved,true);
  assert.equal(observed.url,"/api/me");
  assert.equal(observed.options.headers.get("Content-Type"),"application/json");
  assert.equal(observed.options.headers.get("X-Request-Context"),"profile");
  assert.equal(observed.options.cache,"no-store");
  assert.deepEqual(JSON.parse(observed.options.body),{name:"New name"});
});
