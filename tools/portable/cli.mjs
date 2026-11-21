import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {Writable} from "node:stream";
import {startPortable,stopPortable,portableStatus} from "./server.mjs";
import {APP_ID,VERSION,DEFAULT_PORT,datasetName} from "./common.mjs";
import {readOwner,configureOwner} from "./owner.mjs";

async function consoleOwner(root,{needPassword=false}={}){
  const current=await readOwner(root);
  if(current&&!needPassword)return;
  let hide=false;
  const output=new Writable({write(chunk,_encoding,done){if(!hide)process.stdout.write(chunk);done();}});
  const reader=createInterface({input:process.stdin,output,terminal:Boolean(process.stdin.isTTY),historySize:0});
  reader.once("SIGINT",()=>reader.close());
  const lines=reader[Symbol.asyncIterator]();
  async function ask(prompt,secret=false){
    hide=secret;
    process.stdout.write(prompt);
    const answer=await lines.next();
    if(secret)process.stdout.write("\n");
    if(answer.done)throw new Error("Owner setup or sign-in was interrupted. Reopen the launcher in a local console.");
    return answer.value;
  }
  try{
    if(!current)console.log("Set up the owner for this installation. Choose a password of 12 to 256 characters.");
    const email=await ask("Owner email: "),password=await ask("Owner password (hidden): ",true);
    if(!current){
      if(password!==await ask("Confirm password (hidden): ",true))throw new Error("The passwords did not match. Run the launcher again.");
      await configureOwner(root,email,password);
      console.log("Owner configured. Use these credentials in the local browser.");
    }
    return {email,password};
  }finally{reader.close();}
}

function openBrowser(url){if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(url))throw new Error("Refusing an unexpected browser address.");if(process.platform!=="win32"||!process.env.SystemRoot){console.log("Open the printed local URL in your browser.");return;}const executable=resolve(process.env.SystemRoot,"System32","rundll32.exe"),child=spawn(executable,["url.dll,FileProtocolHandler",url],{stdio:"ignore",detached:true,windowsHide:true});child.once("error",()=>console.log("The browser could not open automatically. Open the printed local URL."));child.unref();}

function argumentsFor(values){const options={positional:[]};for(let index=0;index<values.length;index++){const item=values[index];if(["--no-browser","--as-new","--switch"].includes(item)){options[item.slice(2)]=true;continue;}if(["--root","--app-root","--port","--dataset","--backup","--directory"].includes(item)){const value=values[++index];if(value===undefined||value.startsWith("--"))throw new Error(`A value is required for ${item}.`);options[item.slice(2)]=value;continue;}if(item.startsWith("--"))throw new Error(`Unsupported option: ${item}`);options.positional.push(item);}return options;}
function deferOperationInterrupt(){let announced=false;const handler=()=>{if(!announced){announced=true;console.log("Finishing the current safe data operation before exiting. Original datasets will be preserved.");}};process.on("SIGINT",handler);process.on("SIGTERM",handler);return ()=>{process.off("SIGINT",handler);process.off("SIGTERM",handler);};}

async function main(){
  const [command="help",...rest]=process.argv.slice(2),options=argumentsFor(rest),root=resolve(options.root??resolve(dirname(fileURLToPath(import.meta.url)),".."));
  const appRoot=options["app-root"]?resolve(options["app-root"]):undefined;
  if(command==="start"){
    const dataset=options.dataset?datasetName(options.dataset):undefined;
    const current=await portableStatus(root);if(current.running){if(dataset&&current.dataset!==dataset)throw new Error("Stop EcoCircuit before switching datasets.");console.log(`READY ${current.url} DATASET ${current.dataset}`);if(!options["no-browser"])openBrowser(current.url);return;}
    await consoleOwner(root);
    let runtime,interrupted=false;const stop=()=>{interrupted=true;if(runtime)void runtime.close();};process.on("SIGINT",stop);process.on("SIGTERM",stop);
    try{runtime=await startPortable({root,appRoot,port:options.port===undefined?DEFAULT_PORT:Number(options.port),dataset,onStage:stage=>console.log(stage)});if(interrupted){await runtime.close();return;}console.log(`${APP_ID} ${VERSION}`);console.log(`READY ${runtime.url} DATASET ${runtime.dataset}`);console.log("Sign in with your installation owner account. Keep this console open. Use Stop EcoCircuit or Ctrl+C to stop.");if(!options["no-browser"])openBrowser(runtime.url);await runtime.closed;}finally{process.off("SIGINT",stop);process.off("SIGTERM",stop);}
  }else if(command==="setup-owner"){
    if(await readOwner(root))throw new Error("This installation already has an owner.");
    await consoleOwner(root);
  }else if(command==="stop"){
    const result=await stopPortable(root);console.log(result.stopped?"EcoCircuit stopped safely.":result.message);
  }else if(command==="status"){
    const status=await portableStatus(root);console.log(status.running?`RUNNING ${status.url} DATASET ${status.dataset}`:"STOPPED No matching portable runtime is running.");
  }else if(command==="recover-lock"){
    const locks=await import("./locks.mjs"),result=await locks.recoverOperationLock(root);console.log(result.recovered?"Recovered an interrupted operation lock. No process was signaled and no dataset was changed.":"No interrupted operation lock exists.");
  }else if(["mode","backup","restore","init-demo"].includes(command)){
    const releaseSignals=deferOperationInterrupt();try{
    const operations=await import("./datasets.mjs");
    if(command==="mode"){const dataset=datasetName(options.dataset??options.positional[0]);await operations.selectDataset({root,dataset,directoryName:options.directory});console.log(`Selected ${dataset}. No records were deleted. Start EcoCircuit to open it.`);}
    if(command==="backup"){const result=await operations.backupDataset({root,dataset:options.dataset});console.log(`BACKUP ${result.path}`);console.log("The backup includes local session keys; keep it private.");}
    if(command==="restore"){if(!options.backup)throw new Error("Specify --backup PATH.");const result=await operations.restoreDataset({root,backup:resolve(options.backup),asNew:Boolean(options["as-new"]),switchToRestored:Boolean(options.switch)});console.log(`RESTORED ${result.directory} DATASET ${result.dataset}`);console.log(result.selected?"Restored dataset selected. Original records were preserved.":"Not selected. Existing records were preserved.");}
    if(command==="init-demo"){const credentials=await consoleOwner(root,{needPassword:true});const demo=await import("./demo.mjs"),result=await demo.initializeDemo({root,appRoot,credentials});console.log(result.alreadyInitialized?"Demo dataset already initialized; nothing changed.":"SIMULATED demo dataset initialized separately. Nothing was added to live records.");console.log("Use mode demo, then Start EcoCircuit. Initialization does not start a persistent server.");}
    }finally{releaseSignals();}
  }else if(command==="help")console.log("EcoCircuit Portable: start | stop | status | setup-owner | mode live|demo [--directory FOLDER] | backup | restore --backup PATH [--as-new --switch] | init-demo | recover-lock\nOptions: --root PATH --app-root PATH --port NUMBER --dataset live|demo --no-browser");
  else throw new Error(`Unknown command: ${command}`);
}

main().catch(error=>{console.error(`EcoCircuit Portable: ${error.message}`);process.exitCode=1;});
