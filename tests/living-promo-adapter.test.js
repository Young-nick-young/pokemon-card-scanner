const test=require("node:test");
const assert=require("node:assert/strict");
const {createAdapter,VARIANTS,COLUMNS}=require("../js/living-promo-adapter");
const card=(n,row,choices)=>({number:n,cardId:"mep-"+String(n).padStart(3,"0"),displayNumber:"MEP "+String(n).padStart(3,"0"),name:"Test "+n,referenceImage:"https://example.invalid/test.png",cardRow:row,printings:choices.map(([slug,col])=>({printingId:"mep-"+String(n).padStart(3,"0")+":"+slug,cardId:"mep-"+String(n).padStart(3,"0"),label:VARIANTS[slug],finish:"holo",inventoryRow:row,inventoryColumn:col,variantId:slug}))});
const pkg=()=>({setId:"mega-evolution-promos",status:"PLAN_ONLY",cards:[card(1,13,[["holo",8],["staff-holo",11]]),card(120,14,[["holo",8]]),card(118,15,[["holo",8]])]});
const result=n=>({status:"matched",set_id:"mega-evolution-promos",confident:true,best_match:{number:n},top_matches:[{number:n}]});
test("sparse numbers and stable rows",()=>{const a=createAdapter(pkg());assert.equal(a.cardCount,3);assert.equal(a.printingCount,4);assert.equal(a.resolveRecognition(result(120)).cards[0].cardRow,14);assert.equal(a.resolveRecognition(result(118)).cards[0].cardRow,15);assert.equal(a.resolveRecognition(result(1)).automaticPrinting,false);assert.equal(a.planSelection("mep-001","mep-001:staff-holo").expectedRow,13);assert.equal(a.planSelection("mep-001","mep-001:staff-holo").expectedColumn,11);});
test("no implicit or cross-card printing selection",()=>{const a=createAdapter(pkg());assert.throws(()=>a.planSelection("mep-001",undefined));assert.throws(()=>a.planSelection("mep-120","mep-001:staff-holo"));});
test("reject stale and wrong-set matches",()=>{const a=createAdapter(pkg());assert.throws(()=>a.resolveRecognition(result(119)));assert.throws(()=>a.resolveRecognition({...result(1),set_id:"perfect-order"}));});
test("reject wrong row, wrong column or unknown finish",()=>{let p=pkg();p.cards[1].printings[0].inventoryRow=13;assert.throws(()=>createAdapter(p));p=pkg();p.cards[1].printings[0].finish="unknown";assert.throws(()=>createAdapter(p));});
test("candidate plans do not authorize writes",()=>{const a=createAdapter(pkg());assert.equal(a.planSelection("mep-120","mep-120:holo").status,"PLAN_ONLY");assert.equal(a.add,undefined);assert.equal(a.undo,undefined);});

test("wrong variant column rejected",()=>{const p=pkg();p.cards[0].printings[1].inventoryColumn=8;assert.throws(()=>createAdapter(p));});

test("appended Worlds printing targets exact column",()=>{const p=pkg();p.cards.push(card(92,104,[["worlds-champion",61]]));const a=createAdapter(p);assert.equal(a.planSelection("mep-092","mep-092:worlds-champion").expectedColumn,61);});
