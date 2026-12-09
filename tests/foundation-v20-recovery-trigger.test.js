const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('js/inventory.js','utf8').replace('5526820ec11a7e15e15ab1bb52d8d718246ef6904d7ea16d14fff3566964b73a',require('node:crypto').createHash('sha256').update(JSON.stringify([JSON.stringify(['30th-celebration','canonical','30c-001','holo',-1,'f09-fixture-original-0000000000000000']),'f09-fixture-undo-0000000000000000'])).digest('hex'));
const contract=require('../js/inventory-request.js');
const ids=['mega-evolution','phantasmal-flames','perfect-order','chaos-rising','pitch-black','delta-reign','30th-celebration','30th-c','ascended-heroes','mega-evolution-promos','destined-rivals'];
function fixture(id){
 const storage=new Map(), calls=[];
 const ctx=vm.createContext({ACTIVE_SET:{id,scriptUrl:'fixture'},console:{warn(){},error(){},log(){}},status:{textContent:''},setTimeout:fn=>{fn()},window:{crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789012'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},confirm:()=>true}});
 const helpers=src.slice(src.indexOf('// F09 protocol marker'),src.indexOf('/* =====================================================\n   QUANTITY HELPERS'));
 const add=src.slice(src.indexOf('async function addQuantity('),src.indexOf('/* =====================================================\n   SELECT VARIANT'));
 new vm.Script(src);
 vm.runInContext(helpers+add,ctx);
 ctx.sendQuantityRequest=async(t,q,tx)=>{calls.push({t,q,tx});return {transactionId:tx}};
 const exec=s=>vm.runInContext(s,ctx);
 ctx.target={mode:'canonical',setId:id,cardId:'fixture-001',variantId:'normal'};
 return {ctx,exec,storage,calls};
}
test('all 11 active sets retain intended protocol boundaries',()=>{for(let i=0;i<ids.length;i++){let f=fixture(ids[i]);assert.equal(f.exec('usesF09InventoryProtocol(ACTIVE_SET.id)'),i<8);assert.equal(f.exec('createTransactionId()').startsWith('f09-'),i<8);}});
test('durable retry returns actual persisted ID; mismatched response retained',async()=>{let f=fixture('perfect-order');const tx='f09-old-1234567890123456';f.ctx.oldTx=tx;assert.equal(f.exec('prepareF09Write(ACTIVE_SET.id,target,1,oldTx)'),tx);assert.throws(()=>f.exec('prepareF09Write(ACTIVE_SET.id,target,2,createTransactionId())'),/Unconfirmed/);f.ctx.sendQuantityRequest=async(t,q,id)=>{f.calls.push(id);return {transactionId:'wrong'}};await assert.rejects(f.exec('addQuantity(target,1,createTransactionId())'),/Unconfirmed/);assert.equal(f.storage.size,1);f.ctx.sendQuantityRequest=async(t,q,id)=>{f.calls.push(id);return {transactionId:id}};const result=await f.exec('addQuantity(target,1,createTransactionId())');assert.equal(result.transactionId,tx);assert.equal(f.storage.size,0);assert.deepEqual(f.calls,[tx,tx]);});
test('Undo routing preserves original ID for standard ASC and MEP; DRI legacy untouched',()=>{assert.match(src,/usesF09InventoryProtocol\(itemToUndo.writeTarget\?\.setId\)/);assert.match(src,/undoOf:itemToUndo.transactionId/);assert.match(src,/result.transactionId : transactionId/);assert.match(src,/usesF09InventoryProtocol\(writeTarget.setId\)/);const asc=contract.buildRequestParameters({writeTarget:{mode:'canonical',setId:'ascended-heroes',cardId:'asc-001',variantId:'normal',undoOf:'prior'},quantityDelta:-1,transactionId:'new',callbackName:'cb',cacheBust:1});assert.equal(asc.undoOf,'prior');const dri=contract.buildRequestParameters({writeTarget:{mode:'legacy',row:13,variant:'normal'},quantityDelta:-1,transactionId:'new',callbackName:'cb',cacheBust:1});assert.equal(dri.change,'-1');assert.equal(dri.undoOf,undefined);});

test('failure diagnostics retain exact pending identity and do not clear it',()=>{
 const f=fixture('delta-reign');
 f.ctx.target={mode:'canonical',setId:'delta-reign',cardId:'dlr-001',variantId:'normal'};
 f.exec('prepareF09Write(ACTIVE_SET.id,target,1,createTransactionId())');
 const before=JSON.stringify([...f.storage]);
 f.ctx.ACTIVE_SET={id:'chaos-rising',scriptUrl:'fixture'};
 assert.throws(()=>f.exec('prepareF09Write(ACTIVE_SET.id,{mode:"canonical",setId:"chaos-rising",cardId:"cri-001",variantId:"normal"},1,createTransactionId())'),/Unconfirmed/);
 const detail=f.exec('describeF09WriteFailure(new Error("Unconfirmed update"))');
 assert.match(detail,/Unconfirmed update.*delta-reign \/ dlr-001 \/ normal \/ 1 \/ f09-/);
 assert.equal(JSON.stringify([...f.storage]),before);
});
test('error without pending and corrupt pending are visible without mutation',()=>{
 const f=fixture('perfect-order');
 assert.equal(f.exec('describeF09WriteFailure(new Error("Unapproved card-specific printing."))'),'Unapproved card-specific printing.');
 f.storage.set('pokemon-scanner-f09-pending-v1','invalid');
 assert.match(f.exec('describeF09WriteFailure(new Error("SHEET_NETWORK_ERROR"))'),/Pending record needs review/);
 assert.equal(f.storage.get('pokemon-scanner-f09-pending-v1'),'invalid');
});

test('read-only dialog shows full transaction and original Undo identity, keeps pending unchanged',()=>{
 const f=fixture('30th-celebration');
 const tx='f09-old-1234567890123456';
 f.ctx.target={mode:'canonical',setId:'30th-celebration',cardId:'30c-001',variantId:'holo',undoOf:tx};
 f.exec('prepareF09Write(ACTIVE_SET.id,target,-1,createTransactionId())');
 const before=JSON.stringify([...f.storage]);let msg='';
 f.ctx.window.alert=s=>{msg=s};
 f.exec('showF09PendingDetails()');
 assert.match(msg,/30c-001/);assert.match(msg,/Change: -1/);assert.match(msg,/Undo of: f09-old-1234567890123456/);
 assert.equal(JSON.stringify([...f.storage]),before);assert.equal(f.calls.length,0);
 f.storage.clear();msg='';f.exec('showF09PendingDetails()');assert.equal(msg,'');
});

const recoveryKey='pokemon-scanner-f09-pending-v1';
const verifiedFingerprint=JSON.stringify(['30th-celebration','canonical','30c-001','holo',-1,'f09-fixture-original-0000000000000000']);
const verifiedPending=JSON.stringify({fingerprint:verifiedFingerprint,transactionId:'f09-fixture-undo-0000000000000000'});
function recoveryFixture(){
 const f=fixture('delta-reign');f.ctx.TextEncoder=TextEncoder;
 f.ctx.window.crypto.subtle=require('node:crypto').webcrypto.subtle;f.ctx.window.alert=()=>{};
 f.storage.set(recoveryKey,verifiedPending);f.storage.set('other-setting','preserve');
 return f;
}
test('verified Undo acknowledgement removes only exact local pending record without network',async()=>{
 const f=recoveryFixture();
 assert.equal(await f.exec('acknowledgeVerifiedF09Undo()'),true);
 assert.equal(f.storage.has(recoveryKey),false);assert.equal(f.storage.get('other-setting'),'preserve');assert.equal(f.calls.length,0);
 assert.equal(await f.exec('acknowledgeVerifiedF09Undo()'),false);
 assert.match(f.exec('prepareF09Write(ACTIVE_SET.id,target,1,createTransactionId())'),/^f09-/);
});
test('different ID or fingerprint is never removed',async()=>{
 for(const p of [{fingerprint:verifiedFingerprint,transactionId:'f09-different-1234567890'},{fingerprint:verifiedFingerprint.replace('holo','normal'),transactionId:'f09-fixture-undo-0000000000000000'}]){
 const f=recoveryFixture();const raw=JSON.stringify(p);f.storage.set(recoveryKey,raw);
 assert.equal(await f.exec('acknowledgeVerifiedF09Undo()'),false);assert.equal(f.storage.get(recoveryKey),raw);assert.equal(f.calls.length,0);
 }
});
test('cancel and changed state preserve pending record',async()=>{
 const f=recoveryFixture();f.ctx.window.confirm=()=>false;
 assert.equal(await f.exec('acknowledgeVerifiedF09Undo()'),false);assert.equal(f.storage.get(recoveryKey),verifiedPending);
 f.ctx.window.confirm=()=>{f.storage.set(recoveryKey,'changed');return true};
 assert.equal(await f.exec('acknowledgeVerifiedF09Undo()'),false);assert.equal(f.storage.get(recoveryKey),'changed');
 assert.equal(f.calls.length,0);
});

test('blocked Add triggers acknowledgement without retry; next deliberate Add may proceed',async()=>{
 const f=recoveryFixture();let confirmations=0;
 f.ctx.window.confirm=()=>{confirmations++;return true};
 await assert.rejects(f.exec('addQuantity(target,1,createTransactionId())'),/Unconfirmed/);
 assert.equal(f.calls.length,0);
 assert.equal(await f.exec('checkF09PendingOnStartup()'),true);
 assert.equal(confirmations,1);assert.equal(f.calls.length,0);assert.equal(f.storage.has(recoveryKey),false);
 await f.exec('addQuantity(target,1,createTransactionId())');
 assert.equal(f.calls.length,1);
});
test('both actual catch paths invoke recovery and stop rather than automatically writing',()=>{
 const catches=src.split('if(await checkF09PendingOnStartup()){');
 assert.equal(catches.length,3);
 for(const c of catches.slice(1)) assert.match(c,/^\s*status\.textContent = [^;]+;\s*updateConfirmAddButton\(\);\s*return;/);
 assert.match(src,/window\.addEventListener\('pageshow',checkF09PendingOnStartup\)/);
});
test('concurrent recovery checks do not prompt twice or alter unrelated pending',async()=>{
 const f=recoveryFixture();let confirmations=0;
 f.ctx.window.confirm=()=>{confirmations++;return true};
 const results=await Promise.all([f.exec('checkF09PendingOnStartup()'),f.exec('checkF09PendingOnStartup()')]);
 assert.deepEqual(results,[true,false]);assert.equal(confirmations,1);assert.equal(f.calls.length,0);
});
