"use strict";
const card=(n,row,choices)=>({number:n,cardId:"mep-"+String(n).padStart(3,"0"),displayNumber:"MEP "+String(n).padStart(3,"0"),name:"Test card "+n,referenceImage:"https://example.invalid/test.png",cardRow:row,printings:choices.map(([slug,label,col])=>({printingId:"mep-"+String(n).padStart(3,"0")+":"+slug,cardId:"mep-"+String(n).padStart(3,"0"),label,finish:"holo",inventoryRow:row,inventoryColumn:col,variantId:slug}))});
const adapter=LivingPromoAdapter.createAdapter({setId:"mega-evolution-promos",status:"PLAN_ONLY",cards:[card(1,13,[["holo","Holo",8],["staff-holo","Staff Holo",11]]),card(120,14,[["holo","Holo",8]]),card(118,15,[["holo","Holo",8]])]});
const scans=document.querySelector("#scans"), variants=document.querySelector("#variants"), confirm=document.querySelector("#confirm"), target=document.querySelector("#target");
let current=null,selected=null;
function button(text,fn){const b=document.createElement("button");b.type="button";b.textContent=text;b.addEventListener("click",fn);return b;}
for(const n of [1,118,120])scans.append(button("Simulate MEP "+String(n).padStart(3,"0"),()=>{
  const result=adapter.resolveRecognition({status:"matched",set_id:"mega-evolution-promos",confident:true,best_match:{number:n},top_matches:[{number:n}]});
  current=result.cards[0];selected=null;confirm.disabled=true;target.textContent="";variants.replaceChildren();document.querySelector("#result").hidden=false;
  document.querySelector("#card").textContent=current.displayNumber+" — "+current.name;
  for(const p of current.printings){const b=button(p.label,()=>{selected=p.printingId;for(const el of variants.children)el.setAttribute("aria-pressed",String(el===b));confirm.disabled=false;target.textContent="";});b.setAttribute("aria-pressed","false");variants.append(b);}
}));
confirm.addEventListener("click",()=>{if(!current||!selected)return;const plan=adapter.planSelection(current.cardId,selected);target.textContent="Simulation only — nothing saved.\n"+JSON.stringify(plan,null,2);});
