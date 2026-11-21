import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {randomUUID} from "node:crypto";
import {readdir, readFile, rm} from "node:fs/promises";
import {createRequire} from "node:module";
import {basename, dirname, join, resolve} from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {makeVerifier} from "../platform/lib/hosted-password.ts";
import {applyMigrations} from "../tools/portable/migrations.mjs";

const platform = fileURLToPath(new URL("../platform/", import.meta.url));
const requirePlatform = createRequire(join(platform, "package.json"));
const {Miniflare} = requirePlatform("miniflare");
const sharp = requirePlatform("sharp");

test("compiled hosted Worker admits the owner and routes a member facility application through approval", {timeout:60_000}, async () => {
  const {stdout} = await promisify(execFile)(process.execPath, [join(platform, "scripts/prepare-hosted.mjs"), "--local"], {
    env:{...process.env,ECOCIRCUIT_FILE_STORE:"d1"},
  });
  const configFile = stdout.trim();
  const server = dirname(configFile);
  const stage = dirname(server);
  assert.equal(dirname(stage), resolve(platform, ".hosted-build"));
  assert.match(basename(stage), /^local-[a-zA-Z0-9]+$/);
  const config = JSON.parse(await readFile(configFile, "utf8"));
  assert.equal(config.vars.ECOCIRCUIT_FILE_STORE,"d1");
  assert.equal(config.r2_buckets?.length ?? 0,0);
  const origin = config.vars.ECOCIRCUIT_PUBLIC_ORIGIN;
  const owner = {email:"owner@integration.invalid", password:randomUUID()};
  const member = {email:"member@integration.invalid", password:randomUUID(), name:"Integration member"};
  const files = await readdir(server, {recursive:true});
  const scripts = files.filter(name => name !== config.main && /\.(?:m?js|wasm)$/.test(name));
  const modules = [config.main, ...scripts].map(name => ({
    type:name.endsWith(".wasm") ? "CompiledWasm" : "ESModule",
    path:join(server,name),
  }));
  const mf = new Miniflare({
    name:config.name, modules, modulesRoot:server,
    compatibilityDate:config.compatibility_date, compatibilityFlags:config.compatibility_flags,
    host:"127.0.0.1", port:0, cf:false, outboundService:{network:{allow:[]}},
    d1Databases:["DB"],
    bindings:{...config.vars, ECOCIRCUIT_ADMIN_EMAIL:owner.email, ECOCIRCUIT_ADMIN_PASSWORD_HASH:await makeVerifier(owner.password)},
    assets:{directory:resolve(server,config.assets.directory),workerName:config.name,routerConfig:{has_user_worker:true}},
  });
  try {
    await mf.ready;
    const db = await mf.getD1Database("DB",config.name);
    await applyMigrations(db,join(platform,"drizzle"));
    const send = (path, options={}) => mf.dispatchFetch("https://origin.test.invalid"+path,{...options,redirect:"manual"});
    const form = (path, values, cookie="") => send(path,{method:"POST",headers:{origin,cookie},body:new URLSearchParams(values)});
    async function api(path, {cookie="", method="GET", body, expected=200}={}) {
      const response = await send(path,{
        method, headers:{cookie,origin,"Content-Type":"application/json"}, body:JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status,expected,path+" "+JSON.stringify(result.error));
      return result.data;
    }
    function session(response) {
      assert.equal(response.status,303);
      assert.match(response.headers.get("set-cookie"), /Secure; HttpOnly/);
      return response.headers.get("set-cookie").split(";")[0];
    }

    assert.match(await (await send("/")).text(), /EcoCircuit/);
    assert.equal((await api("/api/me")).user,null);
    await api("/api/admin",{expected:401});
    assert.equal((await form("/signin-with-chatgpt",{...owner,password:randomUUID()})).status,401);
    const ownerCookie = session(await form("/signin-with-chatgpt",owner));
    assert.equal((await api("/api/me",{cookie:ownerCookie})).user.role,"admin");
    const memberCookie = session(await form("/join-network",member));
    assert.equal((await api("/api/me",{cookie:memberCookie})).user.role,"consumer");
    await api("/api/admin",{cookie:memberCookie,expected:403});
    const submission = await api("/api/submissions",{
      cookie:memberCookie,method:"POST",expected:201,body:{
        title:"Integration laptop",category:"computers",condition:"repairable",quantity:1,
        estimatedWeightKg:2,description:"Isolated integration fixture.",method:"pickup",
        district:"Dhaka",address:"Synthetic pickup address",
      },
    });
    // A valid, uncompressed RGB PNG exercises every supported chunk index,
    // including the final partial chunk of a near-limit private image.
    const png = await sharp({create:{width:1320,height:1320,channels:3,background:"#729080"}})
      .png({compressionLevel:0}).toBuffer();
    assert.ok(png.length > 13 * 384 * 1024 && png.length <= 5 * 1024 * 1024);
    const photo = await send(`/api/submissions/${submission.id}/images`,{
      method:"POST",headers:{origin,cookie:memberCookie,"Content-Type":"image/png"},body:png,
    });
    assert.equal(photo.status,201);
    const {data:{url:photoPath}} = await photo.json();
    assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM hosted_file_chunks").first()).n,14);
    assert.equal((await send(photoPath)).status,401);
    const confirmed = await send(photoPath,{headers:{cookie:memberCookie}});
    assert.equal(confirmed.status,200);
    assert.deepEqual(Buffer.from(await confirmed.arrayBuffer()),png);
    const facility = await api("/api/centers",{
      cookie:memberCookie,method:"POST",expected:201,body:{
        name:"Integration facility",kind:"collection",district:"Dhaka",address:"Synthetic collection address",
        email:member.email,phone:"00000000000",hours:"By appointment",categories:["computers"],capacityKg:100,
      },
    });
    assert.equal(facility.status,"pending");
    const approved = await api("/api/admin/centers/"+facility.id,{method:"PATCH",cookie:ownerCookie,body:{status:"approved"}});
    assert.equal(approved.status,"approved");
    assert.equal((await api("/api/me",{cookie:memberCookie})).user.role,"collector");
    assert.equal((await form("/signout-with-chatgpt",{},ownerCookie)).status,303);
    await api("/api/admin",{cookie:ownerCookie,expected:401});
  } finally {
    await mf.dispose();
    await rm(stage,{recursive:true,force:true});
  }
});
