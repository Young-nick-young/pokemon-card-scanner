/* Isolated living-promo frontend contract. No production registration or writes. */
(function(root){
  "use strict";
  const SET="mega-evolution-promos";
  function requireCondition(ok,message){if(!ok)throw new Error(message);}
  function createAdapter(pkg){
    requireCondition(pkg && pkg.setId===SET && pkg.status==="PLAN_ONLY" && Array.isArray(pkg.cards),"Invalid promo package");
    const cards=new Map(), printings=new Map(), rows=new Set(), cardRows=new Set();
    for(const raw of pkg.cards){
      const n=raw.number;
      requireCondition(Number.isInteger(n)&&n>0&&n<=999&&!cards.has(n),"Invalid promo number");
      const id="mep-"+String(n).padStart(3,"0");
      requireCondition(raw.cardId===id && raw.displayNumber==="MEP "+String(n).padStart(3,"0"),"Card identity mismatch");
      requireCondition(typeof raw.name==="string"&&raw.name.trim()&&!/\b(jumbo|oversized|oversize)\b/i.test(raw.name),"Invalid card name");
      requireCondition(typeof raw.referenceImage==="string"&&/^https:\/\//.test(raw.referenceImage),"Missing HTTPS reference");
      requireCondition(Number.isInteger(raw.cardRow)&&raw.cardRow>=13&&!cardRows.has(raw.cardRow),"Invalid card row");
      cardRows.add(raw.cardRow);
      requireCondition(Array.isArray(raw.printings)&&raw.printings.length>0,"No approved printing");
      const choices=[];
      for(const p of raw.printings){
        const prefix=id+":";
        requireCondition(typeof p.printingId==="string"&&p.printingId.startsWith(prefix)&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.printingId.slice(prefix.length))&&p.cardId===id&&!printings.has(p.printingId),"Invalid printing identity");
        requireCondition(Number.isInteger(p.inventoryRow)&&p.inventoryRow>=13&&!rows.has(p.inventoryRow),"Duplicate printing row");
        requireCondition(typeof p.label==="string"&&p.label.trim()&&typeof p.finish==="string"&&p.finish.trim()&&p.finish!=="unknown","Unverified printing");
        rows.add(p.inventoryRow);
        const item=Object.freeze({printingId:p.printingId,cardId:id,label:p.label,finish:p.finish,inventoryRow:p.inventoryRow});
        printings.set(item.printingId,item); choices.push(item);
      }
      cards.set(n,Object.freeze({cardId:id,number:n,displayNumber:raw.displayNumber,name:raw.name,referenceImage:raw.referenceImage,cardRow:raw.cardRow,printings:Object.freeze(choices)}));
    }
    function resolveRecognition(result){
      requireCondition(result&&(!result.set_id||result.set_id===SET),"Wrong recognition set");
      if(result.status!=="matched")return Object.freeze({cards:[],confident:false,automaticPrinting:false});
      requireCondition(result.set_id===SET&&Array.isArray(result.top_matches)&&result.top_matches.length>0,"Invalid recognition response");
      const seen=new Set();
      const matches=result.top_matches.map(m=>{
        requireCondition(Number.isInteger(m.number)&&cards.has(m.number)&&!seen.has(m.number),"Unknown or duplicate recognition identity");
        seen.add(m.number);return cards.get(m.number);
      });
      requireCondition(result.best_match&&result.best_match.number===matches[0].number,"Best match mismatch");
      return Object.freeze({cards:Object.freeze(matches),confident:result.confident===true,automaticPrinting:false});
    }
    function planSelection(cardId,printingId){
      const p=printings.get(printingId);
      requireCondition(p&&p.cardId===cardId,"Explicit valid printing selection required");
      return Object.freeze({setId:SET,cardId,printingId,expectedRow:p.inventoryRow,status:"PLAN_ONLY"});
    }
    return Object.freeze({getCard:n=>cards.get(n),resolveRecognition,planSelection,cardCount:cards.size,printingCount:printings.size});
  }
  const api=Object.freeze({createAdapter});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LivingPromoAdapter=api;
})(typeof window!=="undefined"?window:globalThis);
