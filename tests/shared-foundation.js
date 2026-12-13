const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const app=fs.readFileSync("js/app.js","utf8");
const init=app.slice(app.indexOf("async function initialize(){"),app.indexOf("/*\n  PWA SERVICE WORKER"));
assert(init.startsWith("async function initialize"));
async function startup(id,adapterOk,ready){
  let calls={schema:0,catalogue:0,camera:0,status:0};
  const ctx={
    ACTIVE_SET:{id,maxCard:295},manualNumber:{},status:{},sheetReady:false,recognizerReady:false,startupReady:false,
    loadActiveSetSchemaAdapter:async()=>{calls.schema++;return adapterOk?{}:null},
    loadSheetData:async()=>{calls.catalogue++;ctx.sheetReady=ready},
    startCamera:async()=>{calls.camera++},checkRecognizer:async()=>{calls.status++;ctx.recognizerReady=true},
    getActiveSetSchemaAdapter:()=>adapterOk?{}:null,getActiveSetDisplayName:()=>id,
    console:{log(){}},updateScanButton(){},setTimeout(){throw Error("unexpected retry")}
  };
  vm.createContext(ctx);await vm.runInContext(init+"\ninitialize()",ctx);
  assert.equal(ctx.startupReady,true);assert.equal(ctx.recognizerReady,true);
  assert.equal(ctx.sheetReady,ready);assert.equal(ctx.manualNumber.max,295);
  return calls;
}
async function scanWrongSet(){
  let shown=0;
  const ctx={ACTIVE_SET:{id:"perfect-order"},RECOGNIZER_URL:"https://fixture.invalid",scanning:false,cameraReady:true,recognizerReady:true,inventoryWriteInProgress:false,f09RecoveryInProgress:false,
    status:{},hideResult(){},updateScanButton(){},captureGuide:async()=>new Blob(["image"]),FormData,AbortController,
    setTimeout:()=>1,clearTimeout(){},console:{error(){}},fetch:async()=>({ok:true,json:async()=>({requested_set:"pitch-black",status:"matched",confident:true,best_match:{number:1}})}),
    currentMatches:[],cardMap:{1:{}},showCard(){shown++},showCandidates(){shown++}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync("js/recognizer.js","utf8"),ctx);
  await vm.runInContext("scanCard()",ctx);
  assert.equal(shown,0);assert.equal(ctx.scanning,false);assert.equal(ctx.status.textContent,"Scan failed — try again");
}
async function cacheTests(){
  const callbacks={},cached=[];
  const scope="https://example.github.io/pokemon-card-scanner/";
  const store={addAll:async urls=>cached.push(...urls),match:async()=>({fixture:true}),put:async()=>{}};
  const deleted=[];
  const ctx={self:{registration:{scope},addEventListener:(k,v)=>callbacks[k]=v},URL,Set,caches:{open:async()=>store,keys:async()=>["unrelated","tcg-scanner-v34-phase1-cleanup","tcg-scanner-v35-foundation-candidate"],delete:async k=>deleted.push(k)},fetch:async()=>{throw Error("unexpected network")}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync("service-worker.js","utf8"),ctx);
  let p;callbacks.install({waitUntil:x=>p=x});await p;
  const scripts=[...fs.readFileSync("index.html","utf8").matchAll(/<script src="(\.\/js\/[^"]+)"><\/script>/g)].map(m=>new URL(m[1],scope).href);
  assert.equal(scripts.length,22);assert.deepEqual([...cached].sort(),scripts.sort());
  callbacks.activate({waitUntil:x=>p=x});await p;assert.deepEqual(deleted,["tcg-scanner-v34-phase1-cleanup"]);
  for(const [url,method,handled] of [[cached[0],"GET",true],[cached[0],"POST",false],[scope+"index.html","GET",false],[scope+"js/app.js","GET",false],["https://script.google.com/macros/s/fixture/exec?api=changeQuantity","GET",false],["https://pokemon-card-recognizer.onrender.com/api/v1/sets/perfect-order/package","GET",false]]){
    let result;callbacks.fetch({request:{url,method},respondWith:x=>result=x});
    assert.equal(!!result,handled);if(result)assert.equal((await result).fixture,true);
  }
}
async function inventoryTests(){
  const registrySource=fs.readFileSync("js/set-registry.js","utf8"),configSource=fs.readFileSync("js/config.js","utf8");
  const local=new Map(),storage={getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
  const ctx={window:{},localStorage:storage,console,confirm:()=>true};
  ctx.window.localStorage=storage;ctx.window.confirm=()=>true;
  vm.createContext(ctx);vm.runInContext(configSource+"\n"+registrySource,ctx);
  const setFiles=fs.readdirSync("js/sets").filter(p=>p.endsWith(".js"));
  // The browser resolves window properties as globals. Explicitly mirror them in VM.
  ctx.SetRegistry=ctx.window.SetRegistry;
  for(const file of setFiles)vm.runInContext(fs.readFileSync("js/sets/"+file,"utf8"),ctx);
  const sets=ctx.window.SetRegistry.getAll();
  assert.equal(sets.length,11);
  assert.equal(sets.filter(s=>s.inventoryBlockId==="mega-evolution").length,10);
  assert.equal(ctx.window.SetRegistry.get("destined-rivals").inventoryBlockId,undefined);
  assert.throws(()=>ctx.window.SetRegistry.register({id:"bad",name:"Bad",series:"Fixture",setCode:"BAD",inventoryProtocol:"f09",inventoryBlockId:"missing"}),/Unknown inventory block/);
  assert.throws(()=>ctx.window.SetRegistry.register({id:"bad2",name:"Bad",series:"Fixture",setCode:"BAD",inventoryProtocol:"f09",inventoryBlockId:"mega-evolution",scriptUrl:"https://wrong.invalid"}),/endpoint mismatch/);
  const inventory=fs.readFileSync("js/inventory.js","utf8");
  vm.runInContext(inventory.slice(inventory.indexOf("function usesF09InventoryProtocol"),inventory.indexOf("function createTransactionId")),ctx);
  const tx="f09-abcdefghijklmnop",target={mode:"canonical",setId:"perfect-order",cardId:"por-001",variantId:"reverse"};
  const key="pokemon-scanner-f09-pending-v1";
  assert.equal(ctx.prepareF09Write("perfect-order",target,1,tx),tx);
  const pending=JSON.parse(storage.getItem(key));
  assert.equal(pending.endpoint,ctx.window.SetRegistry.get("perfect-order").scriptUrl);
  const good={transactionId:tx,setId:"perfect-order",cardId:"por-001",variantId:"reverse-holo",quantityDelta:1,previousQuantity:0,newQuantity:1,duplicate:false,duplicateProtected:true};
  for(const wrong of [{setId:"pitch-black"},{cardId:"por-002"},{variantId:"holo"},{quantityDelta:2},{newQuantity:2},{duplicateProtected:false}]){
    assert.throws(()=>ctx.completeF09Write("perfect-order",tx,{...good,...wrong},target,1),/Unconfirmed/);
    assert.notEqual(storage.getItem(key),null);
  }
  assert.throws(()=>ctx.parseF09Pending(JSON.stringify({...pending,endpoint:"https://wrong.invalid"})),/endpoint changed/);
  assert.equal(ctx.parseF09Pending(JSON.stringify(pending)).target.cardId,"por-001");
  ctx.completeF09Write("perfect-order",tx,good,target,1);assert.equal(storage.getItem(key),null);
  let ran=0,busy=0;
  ctx.navigator={locks:{request:async(name,opts,fn)=>{assert.equal(name,"pokemon-shared-inventory-write");assert.equal(opts.ifAvailable,true);return fn(null)}}};
  await ctx.withSharedInventoryBrowserLock_(()=>ran++,()=>busy++);assert.equal(ran,0);assert.equal(busy,1);
  ctx.navigator.locks.request=async(name,opts,fn)=>fn({});
  await ctx.withSharedInventoryBrowserLock_(()=>ran++,()=>busy++);assert.equal(ran,1);assert.equal(busy,1);
}
(async()=>{
  assert.deepEqual(await startup("perfect-order",true,true),{schema:1,catalogue:1,camera:1,status:0});
  assert.deepEqual(await startup("perfect-order",false,false),{schema:1,catalogue:1,camera:1,status:1});
  assert.deepEqual(await startup("ascended-heroes",false,false),{schema:1,catalogue:1,camera:1,status:1});
  assert.deepEqual(await startup("destined-rivals",true,true),{schema:1,catalogue:1,camera:1,status:1});
  await scanWrongSet();await cacheTests();await inventoryTests();
  console.log("PASS: startup paths, wrong-set guard, exact static cache, live-request bypass, block binding and transaction receipts");
})().catch(e=>{console.error(e);process.exitCode=1});
