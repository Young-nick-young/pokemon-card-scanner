/* Isolated living-promo frontend contract. No production registration or writes. */
(function(root){
  "use strict";
  const SET="mega-evolution-promos";
  const VARIANTS=Object.freeze({"normal":"Normal","reverse-holo":"Reverse Holo","holo":"Holo","cosmos-holo":"Cosmos Holo","prerelease-holo":"Prerelease Holo","staff-holo":"Staff Holo","pokemon-center-holo":"Pokémon Center Holo","pitch-black-stamp":"Pitch Black Stamp","30th-celebration-holo":"30th Celebration Holo","30th-celebration-cosmos":"30th Celebration Cosmos","30th-celebration-pokemon-center":"30th Celebration Pokémon Center","world-championships-normal":"World Championships Normal","world-championships-staff":"World Championships Staff","winner-normal":"Winner Normal","ace-trainer-normal":"Ace Trainer Normal","asia-championship":"Asia Championship (Review)","worlds-top-32":"Worlds Top 32","worlds-top-16":"Worlds Top 16","worlds-quarter-finalist":"Worlds Quarter-Finalist","worlds-semi-finalist":"Worlds Semi-Finalist","worlds-finalist":"Worlds Finalist","worlds-champion":"Worlds Champion","game-on":"Game On"});
  const COLUMNS=Object.freeze({"normal":6,"reverse-holo":7,"holo":8,"cosmos-holo":9,"prerelease-holo":10,"staff-holo":11,"pokemon-center-holo":12,"pitch-black-stamp":13,"30th-celebration-holo":14,"30th-celebration-cosmos":15,"30th-celebration-pokemon-center":16,"world-championships-normal":17,"world-championships-staff":18,"winner-normal":19,"ace-trainer-normal":20,"asia-championship":21,"worlds-top-32":56,"worlds-top-16":57,"worlds-quarter-finalist":58,"worlds-semi-finalist":59,"worlds-finalist":60,"worlds-champion":61,"game-on":62});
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
        requireCondition(p.inventoryRow===raw.cardRow&&Number.isInteger(p.inventoryColumn)&&p.inventoryColumn===COLUMNS[p.variantId]&&p.printingId===id+":"+p.variantId&&p.variantId!=="asia-championship"&&p.label===VARIANTS[p.variantId]&&!rows.has(p.inventoryRow+":"+p.inventoryColumn),"Invalid or duplicate printing cell");
        requireCondition(typeof p.label==="string"&&p.label.trim()&&typeof p.finish==="string"&&p.finish.trim()&&p.finish!=="unknown","Unverified printing");
        rows.add(p.inventoryRow+":"+p.inventoryColumn);
        const item=Object.freeze({printingId:p.printingId,cardId:id,label:p.label,finish:p.finish,inventoryRow:p.inventoryRow,inventoryColumn:p.inventoryColumn,variantId:p.variantId});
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
      return Object.freeze({setId:SET,cardId,printingId,expectedRow:p.inventoryRow,expectedColumn:p.inventoryColumn,variantId:p.variantId,status:"PLAN_ONLY"});
    }
    return Object.freeze({getCard:n=>cards.get(n),resolveRecognition,planSelection,cardCount:cards.size,printingCount:printings.size});
  }
  const api=Object.freeze({createAdapter,VARIANTS,COLUMNS});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  else root.LivingPromoAdapter=api;
})(typeof window!=="undefined"?window:globalThis);
