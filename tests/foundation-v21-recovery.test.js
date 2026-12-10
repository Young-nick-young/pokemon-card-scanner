const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('js/inventory.js','utf8'),contract=require('../js/inventory-request.js');
const key='pokemon-scanner-f09-pending-v1',tx='f09-fixture-update-00000000001',original='f09-fixture-original-000000001';
const endpoint='https://script.google.com/a/macros/example.invalid/s/fixture/exec';
const ids=['mega-evolution','phantasmal-flames','perfect-order','chaos-rising','pitch-black','delta-reign','30th-celebration','30th-c','ascended-heroes','mega-evolution-promos','destined-rivals'];
function fixture(selected='delta-reign',pendingSet='30th-celebration',delta=-1){
 const storage=new Map(),calls=[],alerts=[],prompts=[];
 const p={fingerprint:JSON.stringify([pendingSet,'canonical',pendingSet==='30th-celebration'?'30c-001':'dlr-001','holo',delta,delta<0?original:'']),transactionId:tx};
 const raw=JSON.stringify(p);storage.set(key,raw);storage.set('other','unchanged');
 const win={InventoryRequestContract:contract,SetRegistry:{get:id=>ids.includes(id)?{id,scriptUrl:endpoint}:null},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789012'},confirm:m=>{prompts.push(m);return true},alert:m=>alerts.push(m)};
 const receipt=(params,state='COMMITTED',extra={})=>({success:true,result:{protocol:'f09-status-v1',state,setId:params.get('setId'),cardId:params.get('cardId'),variantId:params.get('variantId')==='reverse'?'reverse-holo':params.get('variantId'),quantityDelta:Number(params.get('quantityDelta')),transactionId:params.get('transactionId'),undoOf:params.get('undoOf'),alreadyUndone:false,...extra}});
 let handler=params=>receipt(params);
 const ctx=vm.createContext({ACTIVE_SET:{id:selected,scriptUrl:endpoint},inventoryWriteInProgress:false,lastAdd:null,sessionCount:0,sessionCountElement:{textContent:0},undoButton:{disabled:true},updateConfirmAddButton(){},window:win,URLSearchParams,console:{warn(){},error(){},log(){}},status:{textContent:''},setTimeout:()=>1,clearTimeout(){},document:{createElement:()=>({remove(){this.parentNode=null}}),body:{appendChild(script){script.parentNode=true;const u=new URL(script.src);const p=u.searchParams;calls.push({url:u.origin+u.pathname,api:p.get('api'),id:p.get('transactionId'),set:p.get('setId'),card:p.get('cardId'),delta:p.get('quantityDelta'),undo:p.get('undoOf')});const data=handler(p);if(data)win[p.get('callback')](data);else script.onerror()}}}});
 new vm.Script(src);
 const helpers=src.slice(src.indexOf('// F09 protocol marker'),src.indexOf('/* =====================================================\n   QUANTITY HELPERS'));
 const request=src.slice(src.indexOf('function sendQuantityRequest('),src.indexOf('/* =====================================================\n   SELECT VARIANT'));
 vm.runInContext(helpers+request,ctx);
 return {ctx,win,storage,calls,alerts,prompts,raw,receipt,handler:h=>handler=h,exec:s=>vm.runInContext(s,ctx)};
}
test('all 11 sets retain intended protocol scope',()=>{
 const f=fixture();for(let i=0;i<ids.length;i++){f.ctx.ACTIVE_SET.id=ids[i];assert.equal(f.exec('usesF09InventoryProtocol(ACTIVE_SET.id)'),i<8)}
});
test('committed cross-set Undo recovered using exact original endpoint and no mutation request',async()=>{
 const f=fixture();assert.equal(await f.exec('checkF09PendingOnStartup()'),true);
 assert.equal(f.storage.has(key),false);assert.equal(f.storage.get('other'),'unchanged');
 assert.deepEqual(f.calls,[{url:endpoint,api:'transactionStatus',id:tx,set:'30th-celebration',card:'30c-001',delta:'-1',undo:original}]);
 assert.equal(f.ctx.sessionCount,0);assert.equal(f.prompts.length,1);
});
test('no committed record: explicit same-ID retry and fresh verified receipt before clearing',async()=>{
 const f=fixture();let state='NOT_RECORDED';
 f.handler(p=>{if(p.get('api')==='changeQuantity'){state='COMMITTED';return {success:true,result:{transactionId:tx}}}return f.receipt(p,state)});
 assert.equal(await f.exec('checkF09PendingOnStartup()'),true);
 assert.deepEqual(f.calls.map(x=>x.api),['transactionStatus','changeQuantity','transactionStatus']);
 assert.ok(f.calls.every(x=>x.id===tx&&x.set==='30th-celebration'&&x.undo===original));
 assert.equal(f.storage.has(key),false);
});
test('cancel never clears or retries absent or committed records',async()=>{
 for(const state of ['NOT_RECORDED','COMMITTED']){
 const f=fixture();f.handler(p=>f.receipt(p,state));f.win.confirm=()=>false;
 assert.equal(await f.exec('checkF09PendingOnStartup()'),false);assert.equal(f.calls.length,1);assert.equal(f.storage.get(key),f.raw);
 }
});
test('unknown, old backend, network failure, mismatched receipt and unresolved journal remain pending',async()=>{
 for(const h of [()=>null,()=>({success:false,error:'Unknown API request.'}),()=>({success:false,error:'Journal unresolved'}),(p,f)=>f.receipt(p,'UNKNOWN'),(p,f)=>f.receipt(p,'COMMITTED',{transactionId:'wrong'}),(p,f)=>f.receipt(p,'COMMITTED',{quantityDelta:1}),(p,f)=>f.receipt(p,'COMMITTED',{undoOf:'wrong'})]){
 const f=fixture();f.handler(p=>h(p,f));assert.equal(await f.exec('checkF09PendingOnStartup()'),false);assert.equal(f.storage.get(key),f.raw);assert.equal(f.calls.length,1);
 }
});
test('failed retry, or retry with no committed receipt, never clears',async()=>{
 for(const failed of [true,false]){
 const f=fixture();f.handler(p=>p.get('api')==='changeQuantity'?(failed?{success:false,error:'Rejected'}:{success:true,result:{transactionId:tx}}):f.receipt(p,'NOT_RECORDED'));
 assert.equal(await f.exec('checkF09PendingOnStartup()'),false);assert.equal(f.storage.get(key),f.raw);
 assert.equal(f.calls.length,failed?2:3);assert.ok(f.calls.every(x=>x.id===tx));
 }
});
test('malformed record or changed storage retains everything and sends no retry',async()=>{
 const f=fixture();f.storage.set(key,'bad');assert.equal(await f.exec('checkF09PendingOnStartup()'),false);assert.equal(f.calls.length,0);assert.equal(f.storage.get(key),'bad');
 const g=fixture();g.handler(p=>g.receipt(p,'NOT_RECORDED'));g.win.confirm=()=>{g.storage.set(key,'changed');return true};assert.equal(await g.exec('checkF09PendingOnStartup()'),false);assert.equal(g.calls.length,1);assert.equal(g.storage.get(key),'changed');
});
test('concurrent recovery guard and ongoing write guard',async()=>{
 const f=fixture();assert.deepEqual(await Promise.all([f.exec('checkF09PendingOnStartup()'),f.exec('checkF09PendingOnStartup()')]),[true,false]);assert.equal(f.calls.length,1);
 const g=fixture();g.ctx.inventoryWriteInProgress=true;assert.equal(await g.exec('checkF09PendingOnStartup()'),false);assert.equal(g.calls.length,0);
});
test('recovered Add enables matching Undo only when selected and not already undone',async()=>{
 const f=fixture('delta-reign','delta-reign',1);assert.equal(await f.exec('checkF09PendingOnStartup()'),true);assert.equal(f.ctx.lastAdd.transactionId,tx);assert.equal(f.ctx.sessionCount,1);assert.equal(f.ctx.undoButton.disabled,false);
 const g=fixture('delta-reign','delta-reign',1);g.handler(p=>g.receipt(p,'COMMITTED',{alreadyUndone:true}));assert.equal(await g.exec('checkF09PendingOnStartup()'),true);assert.equal(g.ctx.lastAdd,null);assert.equal(g.ctx.sessionCount,0);
 const h=fixture('delta-reign','30th-celebration',1);assert.equal(await h.exec('checkF09PendingOnStartup()'),true);assert.equal(h.ctx.lastAdd,null);
});
test('confirmed Undo removes matching stale session entry only',async()=>{
 const f=fixture('30th-celebration');f.ctx.lastAdd={transactionId:original,writeTarget:{setId:'30th-celebration'}};f.ctx.sessionCount=1;f.ctx.undoButton.disabled=false;
 assert.equal(await f.exec('checkF09PendingOnStartup()'),true);assert.equal(f.ctx.lastAdd,null);assert.equal(f.ctx.sessionCount,0);assert.equal(f.ctx.undoButton.disabled,true);
});
test('normal Add still persists one ID and clears only matching success; response mismatch retains',async()=>{
 const f=fixture();f.storage.delete(key);f.ctx.target={mode:'canonical',setId:'delta-reign',cardId:'dlr-001',variantId:'normal'};
 f.handler(p=>({success:true,result:{transactionId:p.get('transactionId')}}));
 assert.equal((await f.exec('addQuantity(target,1,createTransactionId())')).transactionId,f.calls[0].id);assert.equal(f.storage.has(key),false);
 f.handler(()=>({success:true,result:{transactionId:'wrong'}}));await assert.rejects(f.exec('addQuantity(target,1,createTransactionId())'),/Unconfirmed/);assert.equal(f.storage.has(key),true);
});
test('existing Add and Undo call recovery on failure, reset card rather than send new write',()=>{
 const paths=src.split('if(await checkF09PendingOnStartup()){');assert.equal(paths.length,3);
 for(const p of paths.slice(1))assert.match(p,/resetInventoryAddControls\(\);\s*resetForNextCard\(\);\s*updateConfirmAddButton\(\);\s*return;/);
 assert.match(src,/window\.addEventListener\('pageshow',checkF09PendingOnStartup\)/);
});
