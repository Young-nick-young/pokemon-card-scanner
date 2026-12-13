function receiveCards(data){

  try{

    if(!Array.isArray(data)){

      throw new Error(
        "Invalid card data"
      );

    }

    if(ACTIVE_SET.id === "ascended-heroes" && ACTIVE_SET.canonicalSheetInventory === true){
      const keys = ["normal","reverse-holo","special-reverse","holo"];
      if(data.length !== 295 || data.reduce((sum,card) => sum + (Array.isArray(card.variants) ? card.variants.length : 0),0) !== 613 || data.some((card,i) => card.setCode !== "ASC" || card.number !== i+1 || card.cardId !== "asc-"+String(i+1).padStart(3,"0") || !Array.isArray(card.variants) || !card.variants.length || new Set(card.variants.map(v=>v.key)).size !== card.variants.length || card.variants.some(v=>!keys.includes(v.key)||typeof v.label !== "string"||!v.label.trim()))) throw new Error("Ascended Heroes catalogue mismatch.");
    }

    cards = data;
    cardMap = {};

    cards.forEach(card=>{

      const number =
        Number(
          card.number ??
          card.cardNumber ??
          card["Card #"]
        );

      if(number){

        cardMap[number] = card;

      }

    });

    sheetReady = true;

    sheetStatus.textContent =
      "✓ Google Sheet connected • " +
      cards.length +
      " cards";

  }catch(error){

    sheetReady = false;

    sheetStatus.textContent =
      "Google Sheet connection failed";

    console.error(error);

  }

  updateScanButton();

}



/* =====================================================
   BULK ADD STATE
===================================================== */

let selectedInventoryVariant = null;

let selectedInventoryRow = null;

let inventoryWriteInProgress = false;

let toastTimer = null;



/* =====================================================
   QUANTITY ELEMENTS
===================================================== */

const inventoryQuantityInput =
  document.getElementById(
    "quantityInput"
  );

const inventoryQuantityMinus =
  document.getElementById(
    "quantityMinus"
  );

const inventoryQuantityPlus =
  document.getElementById(
    "quantityPlus"
  );

const inventoryConfirmAddButton =
  document.getElementById(
    "confirmAddButton"
  );

const inventoryAddToast =
  document.getElementById(
    "addToast"
  );



/* =====================================================
   TRANSACTION ID
===================================================== */

// F09 protocol marker is not a secret or an authentication credential.
function usesF09InventoryProtocol(setId){
  return window.SetRegistry.get(setId)?.inventoryProtocol === "f09";
}

const F09_PENDING_WRITE_KEY = "pokemon-scanner-f09-pending-v1";

function prepareF09Write(setId,writeTarget,change,transactionId){
  if(!usesF09InventoryProtocol(setId)) return transactionId;
  if(!/^f09-[A-Za-z0-9_-]{16,124}$/.test(transactionId)){
    throw new Error("Refresh scanner before inventory update.");
  }
  if(writeTarget.mode === "canonical" && writeTarget.setId !== setId){
    throw new Error("Inventory target does not match selected set.");
  }
  const fingerprint = JSON.stringify([setId,writeTarget.mode,
    writeTarget.cardId || writeTarget.row,writeTarget.variantId || writeTarget.variant,
    change,writeTarget.undoOf || ""]);
  const existing = window.localStorage.getItem(F09_PENDING_WRITE_KEY);
  if(existing){
    const pending = JSON.parse(existing);
    if(pending.fingerprint !== fingerprint ||
       (pending.endpoint!==undefined && pending.endpoint!==window.SetRegistry.get(setId)?.scriptUrl) ||
       !/^f09-[A-Za-z0-9_-]{16,124}$/.test(pending.transactionId)){
      throw new Error("Unconfirmed inventory update: check the previous transaction before adding another card.");
    }
    if(!window.confirm("A previous identical inventory update was not confirmed. Retry that same transaction (not a new Add/Undo)?")){
      throw new Error("Unconfirmed transaction retained.");
    }
    return pending.transactionId;
  }
  const config=window.SetRegistry.get(setId);
  if(!config?.scriptUrl) throw Error("Inventory endpoint unavailable.");
  window.localStorage.setItem(F09_PENDING_WRITE_KEY,JSON.stringify({fingerprint,transactionId,endpoint:config.scriptUrl}));
  return transactionId;
}

function completeF09Write(setId,transactionId,result,target,delta){
  if(!usesF09InventoryProtocol(setId)) return;
  const variant=target.variantId==="reverse"?"reverse-holo":target.variantId;
  if(!result || result.transactionId!==transactionId || result.setId!==setId ||
     result.cardId!==target.cardId || result.variantId!==variant || result.quantityDelta!==delta ||
     !Number.isSafeInteger(result.previousQuantity) || !Number.isSafeInteger(result.newQuantity) ||
     result.previousQuantity<0 || result.newQuantity<0 || result.newQuantity-result.previousQuantity!==delta ||
     typeof result.duplicate!=="boolean" || result.duplicateProtected!==true){
    throw new Error("Unconfirmed inventory transaction response.");
  }
  const pending=JSON.parse(window.localStorage.getItem(F09_PENDING_WRITE_KEY)||"null");
  if(!pending || pending.transactionId!==transactionId){
    throw new Error("Pending inventory transaction changed; stop for reconciliation.");
  }
  window.localStorage.removeItem(F09_PENDING_WRITE_KEY);
}

// Show the actual failure and the retained transaction identity; never clear it here.
function describeF09WriteFailure(error){
  const message=String(error && error.message || "Inventory update failed.").slice(0,240);
  try{
    const pending=JSON.parse(window.localStorage.getItem(F09_PENDING_WRITE_KEY)||"null");
    if(!pending) return message;
    const f=JSON.parse(pending.fingerprint);
    if(!Array.isArray(f)||f.length!==6||!usesF09InventoryProtocol(f[0])||!/^f09-[A-Za-z0-9_-]{16,124}$/.test(pending.transactionId)) return message+" | Pending record needs review.";
    return message+" | Pending: "+f[0]+" / "+f[2]+" / "+f[3]+" / "+f[4]+" / "+pending.transactionId;
  }catch(e){return message+" | Pending record needs review.";}
}

// Native dialog avoids the intentionally single-line scanner status clipping.
function readF09PendingDetails(){
  const raw=window.localStorage.getItem(F09_PENDING_WRITE_KEY);
  if(!raw) return null;
  try{
    const p=JSON.parse(raw), f=JSON.parse(p.fingerprint);
    if(!Array.isArray(f)||f.length!==6||!usesF09InventoryProtocol(f[0])||!/^f09-[A-Za-z0-9_-]{16,124}$/.test(p.transactionId)) return "Pending record needs review.";
    return ["Set: "+f[0],"Card: "+f[2],"Variant: "+f[3],"Change: "+f[4],"Transaction: "+p.transactionId,"Undo of: "+(f[5]||"none")].join("\n");
  }catch(e){return "Pending record needs review.";}
}
function showF09PendingDetails(){
  const detail=readF09PendingDetails();
  if(detail) window.alert("Pending inventory update (read only). Screenshot this message. Do not retry yet.\n\n"+detail);
}

// General standard-set recovery: exact journal status, then explicit same-ID
// retry only when no record exists. No automatic discard or replay.
let f09RecoveryInProgress=false;
function parseF09Pending(raw){
  const p=JSON.parse(raw), f=JSON.parse(p.fingerprint);
  const validId=v=>typeof v==="string"&&/^f09-[A-Za-z0-9_-]{16,124}$/.test(v);
  if(!Array.isArray(f)||f.length!==6||!usesF09InventoryProtocol(f[0])||
     f[1]!=="canonical"||typeof f[2]!=="string"||!/^[a-z0-9]+-\d{3}$/.test(f[2])||
     !["normal","reverse","reverse-holo","holo","other"].includes(f[3])||
     !Number.isSafeInteger(f[4])||!f[4]||Math.abs(f[4])>999||
     !validId(p.transactionId)||(f[4]<0?!validId(f[5]):f[5]!=="")) throw Error("Pending record needs manual review.");
  const config=window.SetRegistry.get(f[0]);
  if(!config||config.id!==f[0]||typeof config.scriptUrl!=="string"||
     !/^https:\/\/script\.google\.com\/(?:a\/macros\/[^/]+\/)?s\/[^/]+\/exec$/.test(config.scriptUrl))
    throw Error("Pending set endpoint unavailable.");
  if(p.endpoint!==undefined && p.endpoint!==config.scriptUrl) throw Error("Pending transaction endpoint changed.");
  if(p.endpoint===undefined && config.inventoryBlockId && config.inventoryBlockId!=="mega-evolution")
    throw Error("Legacy pending record has no verified endpoint.");
  return {target:{mode:"canonical",setId:f[0],cardId:f[2],variantId:f[3],undoOf:f[5]},delta:f[4],tx:p.transactionId,endpoint:config.scriptUrl};
}
function matchesF09Receipt(p,r){
  const canonical=v=>v==="reverse"?"reverse-holo":v;
  return !!r&&r.protocol==="f09-status-v1"&&["COMMITTED","NOT_RECORDED"].includes(r.state)&&
    r.setId===p.target.setId&&r.cardId===p.target.cardId&&r.variantId===canonical(p.target.variantId)&&
    r.quantityDelta===p.delta&&r.transactionId===p.tx&&r.undoOf===p.target.undoOf&&
    typeof r.alreadyUndone==="boolean"&&(!r.alreadyUndone||r.state==="COMMITTED"&&p.delta>0);
}
function reconcileF09Session(p,r){
  // Session-only Undo is restored only on the selected set and never for an
  // already-undone Add. A matching recovered Undo removes its stale button.
  if(p.delta<0){
    if(lastAdd&&lastAdd.transactionId===p.target.undoOf&&lastAdd.writeTarget?.setId===p.target.setId){
      lastAdd=null;sessionCount=Math.max(0,sessionCount+p.delta);
      sessionCountElement.textContent=sessionCount;undoButton.disabled=true;
    }
  }else if(ACTIVE_SET?.id===p.target.setId&&!r.alreadyUndone&&lastAdd?.transactionId!==p.tx){
    lastAdd={row:null,variant:p.target.variantId,quantity:p.delta,transactionId:p.tx,writeTarget:p.target};
    // Positive writes must not carry an undoOf other than empty.
    sessionCount+=p.delta;sessionCountElement.textContent=sessionCount;undoButton.disabled=false;
  }
}
// Web Locks serialize cooperating same-origin browser tabs; the server journal
// remains the authority across devices and browsers without Web Locks.
async function withSharedInventoryBrowserLock_(operation, onBusy){
  if(typeof navigator!=="undefined" && navigator.locks?.request){
    return navigator.locks.request("pokemon-shared-inventory-write",{mode:"exclusive",ifAvailable:true},
      lock=>lock?operation():onBusy());
  }
  return operation();
}
async function checkF09PendingOnStartup(){
  return withSharedInventoryBrowserLock_(()=>checkF09PendingUnlocked_(),()=>false);
}
async function checkF09PendingUnlocked_(){
  if(f09RecoveryInProgress||inventoryWriteInProgress) return false;
  const raw=window.localStorage.getItem(F09_PENDING_WRITE_KEY);
  if(!raw) return false;
  f09RecoveryInProgress=true;
  try{
    updateConfirmAddButton();
    const p=parseF09Pending(raw);
    const unchanged=()=>window.localStorage.getItem(F09_PENDING_WRITE_KEY)===raw;
    const lookup=async()=>{
      const r=await sendQuantityRequest(p.target,p.delta,p.tx,p.endpoint,"transactionStatus");
      if(!matchesF09Receipt(p,r)) throw Error("Unverified transaction status.");
      return r;
    };
    let r=await lookup();
    if(!unchanged()) throw Error("Pending record changed.");
    const label=p.target.setId+" / "+p.target.cardId+" / "+p.target.variantId+" / "+(p.delta>0?"+":"")+p.delta;
    if(r.state==="NOT_RECORDED"){
      if(!window.confirm("Previous inventory update has no committed record yet:\n"+label+"\nRetry only that exact transaction using its original ID? This may complete the original update. Cancel keeps it pending.")) return false;
      if(!unchanged()) throw Error("Pending record changed.");
      // A delayed first request is still safe: existing server replay protection
      // serializes the identical payload and ID. Never use a new ID.
      await sendQuantityRequest(p.target,p.delta,p.tx,p.endpoint,"changeQuantity");
      r=await lookup();
      if(!unchanged()||r.state!=="COMMITTED") throw Error("Original transaction still unconfirmed.");
    }else if(!window.confirm("Previous inventory update is already committed:\n"+label+"\nAcknowledge it without changing inventory?")) return false;
    if(!unchanged()||r.state!=="COMMITTED") throw Error("Pending record changed.");
    window.localStorage.removeItem(F09_PENDING_WRITE_KEY);
    reconcileF09Session(p,r);
    window.alert("Previous inventory update confirmed. Scan your next card; do not repeat the completed operation.");
    return true;
  }catch(e){
    window.alert("Inventory recovery stopped safely: "+String(e.message||e).slice(0,220)+"\nThe pending record is retained. Do not clear scanner data.");
    return false;
  }finally{f09RecoveryInProgress=false;updateConfirmAddButton();}
}

function createTransactionId(){
  const prefix = usesF09InventoryProtocol(ACTIVE_SET && ACTIVE_SET.id) ? "f09-" : "";

  if(
    window.crypto &&
    typeof window.crypto.randomUUID ===
      "function"
  ){

    return prefix + window.crypto.randomUUID();

  }

  return (
    prefix + Date.now().toString(36) +
    "-" +
    Math.random()
      .toString(36)
      .slice(2) +
    "-" +
    Math.random()
      .toString(36)
      .slice(2)
  );

}



/* =====================================================
   QUANTITY HELPERS
===================================================== */

function getInventoryQuantity(){

  if(!inventoryQuantityInput){
    return 1;
  }


  let quantity =
    Number(
      inventoryQuantityInput.value
    );


  if(
    !Number.isFinite(quantity)
  ){

    quantity = 1;

  }


  quantity =
    Math.floor(
      quantity
    );


  quantity =
    Math.max(
      1,
      Math.min(
        999,
        quantity
      )
    );


  inventoryQuantityInput.value =
    String(quantity);


  return quantity;

}



function setInventoryQuantity(
  quantity
){

  if(!inventoryQuantityInput){
    return;
  }


  quantity =
    Number(quantity);


  if(
    !Number.isFinite(quantity)
  ){

    quantity = 1;

  }


  quantity =
    Math.floor(
      quantity
    );


  quantity =
    Math.max(
      1,
      Math.min(
        999,
        quantity
      )
    );


  inventoryQuantityInput.value =
    String(quantity);


  updateConfirmAddButton();

}



function updateConfirmAddButton(){

  if(
    !inventoryConfirmAddButton
  ){
    return;
  }


  const quantity =
    getInventoryQuantity();


  inventoryConfirmAddButton.textContent =
    "ADD " +
    quantity;


  const canonicalInventory =
    window.InventoryRequestContract &&
    typeof window.InventoryRequestContract.usesCanonicalSchemaInventory === "function" &&
    window.InventoryRequestContract.usesCanonicalSchemaInventory(
      ACTIVE_SET
    );


  inventoryConfirmAddButton.disabled =
    (
      !selectedInventoryVariant ||
      (
        !canonicalInventory &&
        !selectedInventoryRow
      ) ||
      inventoryWriteInProgress || f09RecoveryInProgress
    );

}



/* =====================================================
   RESET BULK CONTROLS
===================================================== */

function resetInventoryAddControls(){

  selectedInventoryVariant =
    null;

  selectedInventoryRow =
    null;


  setInventoryQuantity(
    1
  );


  document
    .querySelectorAll(
      ".variantButton"
    )
    .forEach(button=>{

      button.classList.remove(
        "selected"
      );

      button.disabled =
        false;

    });


  updateConfirmAddButton();

}



/* =====================================================
   TOAST
===================================================== */

function showInventoryToast(
  message
){

  if(!inventoryAddToast){
    return;
  }


  if(toastTimer){

    clearTimeout(
      toastTimer
    );

  }


  inventoryAddToast.textContent =
    message;


  inventoryAddToast.classList.add(
    "show"
  );


  toastTimer =
    setTimeout(
      ()=>{

        inventoryAddToast
          .classList.remove(
            "show"
          );

      },
      1600
    );

}



/* =====================================================
   ONE JSONP WRITE ATTEMPT
===================================================== */

function sendQuantityRequest(
  writeTarget,
  change,
  transactionId,
  endpoint = ACTIVE_SET.scriptUrl,
  api = "changeQuantity"
){

  return new Promise(
    (resolve,reject)=>{


      const callbackName =
        "sheetWrite_" +
        Date.now() +
        "_" +
        Math.floor(
          Math.random() * 1000000
        );


      const script =
        document.createElement(
          "script"
        );


      let completed = false;


      function cleanup(){

        if(
          window[callbackName]
        ){

          delete window[
            callbackName
          ];

        }


        if(
          script.parentNode
        ){

          script.remove();

        }

      }


      /*
        Give Apps Script substantially more time.

        The Sheet may finish writing before
        the JSONP response reaches the phone.
      */

      const timeout =
        setTimeout(
          ()=>{

            if(completed){
              return;
            }


            completed = true;

            cleanup();


            reject(
              new Error(
                "SHEET_RESPONSE_TIMEOUT"
              )
            );

          },
          30000
        );


      window[callbackName] =
        function(data){

          if(completed){
            return;
          }


          completed = true;


          clearTimeout(
            timeout
          );


          cleanup();


          if(
            data &&
            data.success === true
          ){

            resolve(
              data.result
            );

          }else{

            reject(
              new Error(
                data &&
                data.error
                  ? data.error
                  : "Google Sheet update failed."
              )
            );

          }

        };


      script.onerror =
        function(){

          if(completed){
            return;
          }


          completed = true;


          clearTimeout(
            timeout
          );


          cleanup();


          reject(
            new Error(
              "SHEET_NETWORK_ERROR"
            )
          );

        };


      const parameters =
        new URLSearchParams(
          window
            .InventoryRequestContract
            .buildRequestParameters({

              writeTarget:
                writeTarget,

              quantityDelta:
                change,

              /*
                CRITICAL:

                The retry uses this SAME transaction ID.

                If Google Sheets already performed
                the first request, the backend will
                recognize the retry and NOT add again.
              */

              transactionId:
                transactionId,

              callbackName:
                callbackName,

              cacheBust:
                Date.now()

            })
        );


      if(window.SetRegistry.get(writeTarget.setId)?.inventoryProtocol === "mep" || usesF09InventoryProtocol(writeTarget.setId)){parameters.set("undoOf",String(writeTarget.undoOf||""));}
      parameters.set("api",api);
      script.src =
        endpoint +
        "?" +
        parameters.toString();


      document.body.appendChild(
        script
      );

    }
  );

}



/* =====================================================
   SAFE SHEET WRITE WITH RETRY
===================================================== */

async function addQuantity(writeTarget,change=1,transactionId=null){
  if(ACTIVE_SET.id==="destined-rivals") return addQuantityUnlocked_(writeTarget,change,transactionId);
  return withSharedInventoryBrowserLock_(()=>addQuantityUnlocked_(writeTarget,change,transactionId),
    ()=>{throw Error("Inventory update active in another scanner tab.");});
}
async function addQuantityUnlocked_(
  writeTarget,
  change = 1,
  transactionId = null
){

  if(
    !ACTIVE_SET ||
    !ACTIVE_SET.scriptUrl
  ){

    throw new Error(
      "Google Sheet backend is not configured for this set."
    );

  }


  /*
    Create the transaction ONCE.

    Every retry must reuse this exact ID.
  */

  if(f09RecoveryInProgress) throw new Error("Inventory recovery in progress.");
  const writeSetId=ACTIVE_SET.id;
  if(writeSetId!=="destined-rivals" && !usesF09InventoryProtocol(writeSetId) &&
     window.localStorage.getItem(F09_PENDING_WRITE_KEY))
    throw Error("Resolve the previous shared inventory transaction before another update.");
  const safeTransactionId=prepareF09Write(writeSetId,writeTarget,change,transactionId || createTransactionId());


  let lastError = null;


  /*
    Maximum:
      Attempt 1
      Attempt 2

    Both carry the SAME transaction ID.
  */

  for(
    let attempt = 1;
    attempt <= 2;
    attempt++
  ){

    try{

      if(attempt === 2){

        status.textContent =
          "Confirming Sheet update...";

        /*
          Brief pause before retry.
        */

        await new Promise(
          resolve =>
            setTimeout(
              resolve,
              1200
            )
        );

      }


      if(ACTIVE_SET.id !== writeSetId) throw new Error("Selected set changed; inventory update stopped.");
      const result =
        await sendQuantityRequest(
          writeTarget,
          change,
          safeTransactionId
        );


      completeF09Write(writeSetId,safeTransactionId,result,writeTarget,change);
      return usesF09InventoryProtocol(writeSetId) ? {...result,transactionId:safeTransactionId} : result;


    }catch(error){

      lastError =
        error;


      console.warn(
        "Sheet write attempt " +
        attempt +
        " failed:",
        error
      );


      /*
        Retry only communication-type failures.

        A genuine backend error such as an
        invalid variant should NOT be retried.
      */

      const retryable =
        (
          error.message ===
            "SHEET_RESPONSE_TIMEOUT" ||
          error.message ===
            "SHEET_NETWORK_ERROR"
        );


      if(
        !retryable ||
        attempt === 2
      ){

        throw error;

      }

    }

  }


  throw (
    lastError ||
    new Error(
      "Google Sheet update failed."
    )
  );

}



/* =====================================================
   SELECT VARIANT
===================================================== */

function chooseVariant(
  variant
){

  if(
    !currentCard ||
    inventoryWriteInProgress
  ){
    return;
  }


  const row =
    getCardRow(
      currentCard
    );

  const canonicalInventory =
    window.InventoryRequestContract &&
    typeof window.InventoryRequestContract.usesCanonicalSchemaInventory === "function" &&
    window.InventoryRequestContract.usesCanonicalSchemaInventory(
      ACTIVE_SET
    );


  if(
    !canonicalInventory &&
    !row
  ){

    status.textContent =
      "Sheet row not found";

    return;

  }


  selectedInventoryVariant =
    variant;

  selectedInventoryRow =
    row || null;


  document
    .querySelectorAll(
      ".variantButton"
    )
    .forEach(button=>{

      const buttonVariant =
        String(
          button.dataset.variant ??
          ""
        );


      if(
        buttonVariant ===
        String(variant)
      ){

        button.classList.add(
          "selected"
        );

      }else{

        button.classList.remove(
          "selected"
        );

      }

    });


  status.textContent =
    "Choose quantity";


  updateConfirmAddButton();

}



/* =====================================================
   CONFIRM BULK ADD
===================================================== */

async function confirmInventoryAdd(){

  const canonicalInventory =
    window.InventoryRequestContract &&
    typeof window.InventoryRequestContract.usesCanonicalSchemaInventory === "function" &&
    window.InventoryRequestContract.usesCanonicalSchemaInventory(
      ACTIVE_SET
    );


  if(
    inventoryWriteInProgress || f09RecoveryInProgress ||
    !currentCard ||
    !selectedInventoryVariant ||
    (
      !canonicalInventory &&
      !selectedInventoryRow
    )
  ){
    return;
  }


  const currentRow =
    getCardRow(
      currentCard
    );


  if(
    !canonicalInventory &&
    (
      !currentRow ||
      Number(currentRow) !==
        Number(selectedInventoryRow)
    )
  ){

    resetInventoryAddControls();

    status.textContent =
      "Tap the card variant again";

    return;

  }


  const quantity =
    getInventoryQuantity();


  let writeTarget;


  try{

    writeTarget =
      window
        .InventoryRequestContract
        .createWriteTarget({

          activeSet:
            ACTIVE_SET,

          card:
            currentCard,

          row:
            selectedInventoryRow,

          variant:
            selectedInventoryVariant

        });

  }catch(error){

    console.error(error);

    status.textContent =
      "Inventory identity unavailable";

    return;

  }


  /*
    Create this ONCE.

    addQuantity() will reuse it if the
    response has to be retried.
  */

  const transactionId =
    createTransactionId();


  inventoryWriteInProgress =
    true;


  updateConfirmAddButton();


  document
    .querySelectorAll(
      ".variantButton"
    )
    .forEach(button=>{

      button.disabled =
        true;

    });


  if(inventoryQuantityMinus){

    inventoryQuantityMinus.disabled =
      true;

  }


  if(inventoryQuantityPlus){

    inventoryQuantityPlus.disabled =
      true;

  }


  document
    .querySelectorAll(
      ".quantityQuickButton"
    )
    .forEach(button=>{

      button.disabled =
        true;

    });


  if(inventoryQuantityInput){

    inventoryQuantityInput.disabled =
      true;

  }


  status.textContent =
    quantity === 1
      ? "Adding to inventory..."
      : "Adding " +
        quantity +
        " cards...";


  try{

    const result =
      await addQuantity(
        writeTarget,
        quantity,
        transactionId
      );


    lastAdd = {

      row:
        selectedInventoryRow,

      variant:
        selectedInventoryVariant,

      quantity:
        quantity,

      transactionId:
        usesF09InventoryProtocol(writeTarget.setId) ? result.transactionId : transactionId,

      writeTarget:
        writeTarget

    };


    undoButton.disabled =
      false;


    sessionCount +=
      quantity;


    sessionCountElement.textContent =
      sessionCount;


    const toastText =
      quantity === 1
        ? "✓ Added 1 card"
        : "✓ Added " +
          quantity +
          " cards";


    showInventoryToast(
      toastText
    );


    addMessage.textContent =
      toastText;


    status.textContent =
      quantity === 1
        ? "✓ Added to inventory"
        : "✓ Added " +
          quantity +
          " to inventory";


    console.log(
      "Confirmed Sheet update:",
      result
    );


    setTimeout(
      ()=>{

        inventoryWriteInProgress =
          false;


        enableInventoryControls();


        resetInventoryAddControls();


        resetForNextCard();

      },
      450
    );


  }catch(error){

    console.error(
      error
    );


    inventoryWriteInProgress =
      false;


    enableInventoryControls();


    /*
      At this stage both attempts failed to
      receive confirmation.

      Do NOT automatically send a third request.
    */

    status.textContent =
      describeF09WriteFailure(error);
    if(await checkF09PendingOnStartup()){
      status.textContent = "Previous inventory update confirmed. Scan next card.";
      resetInventoryAddControls();
      resetForNextCard();
      updateConfirmAddButton();
      return;
    }


    showInventoryToast(
      "⚠ Check Sheet before retrying"
    );


    updateConfirmAddButton();

  }

}



/* =====================================================
   RE-ENABLE CONTROLS
===================================================== */

function enableInventoryControls(){

  document
    .querySelectorAll(
      ".variantButton"
    )
    .forEach(button=>{

      button.disabled =
        false;

    });


  if(inventoryQuantityMinus){

    inventoryQuantityMinus.disabled =
      false;

  }


  if(inventoryQuantityPlus){

    inventoryQuantityPlus.disabled =
      false;

  }


  document
    .querySelectorAll(
      ".quantityQuickButton"
    )
    .forEach(button=>{

      button.disabled =
        false;

    });


  if(inventoryQuantityInput){

    inventoryQuantityInput.disabled =
      false;

  }

}



/* =====================================================
   QUANTITY EVENTS
===================================================== */

if(inventoryQuantityMinus){

  inventoryQuantityMinus
    .addEventListener(
      "click",
      ()=>{

        setInventoryQuantity(
          getInventoryQuantity() - 1
        );

      }
    );

}


if(inventoryQuantityPlus){

  inventoryQuantityPlus
    .addEventListener(
      "click",
      ()=>{

        setInventoryQuantity(
          getInventoryQuantity() + 1
        );

      }
    );

}


document
  .querySelectorAll(
    ".quantityQuickButton"
  )
  .forEach(button=>{

    button.addEventListener(
      "click",
      ()=>{

        const amount =
          Number(
            button.dataset.add
          );


        if(
          Number.isFinite(amount)
        ){

          setInventoryQuantity(
            getInventoryQuantity() +
            amount
          );

        }

      }
    );

  });


if(inventoryQuantityInput){

  inventoryQuantityInput
    .addEventListener(
      "input",
      ()=>{

        updateConfirmAddButton();

      }
    );


  inventoryQuantityInput
    .addEventListener(
      "change",
      ()=>{

        setInventoryQuantity(
          inventoryQuantityInput.value
        );

      }
    );

}


if(inventoryConfirmAddButton){

  inventoryConfirmAddButton
    .addEventListener(
      "click",
      confirmInventoryAdd
    );

}



/* =====================================================
   UNDO
===================================================== */

async function undoLastAdd(){

  if(
    !lastAdd ||
    inventoryWriteInProgress || f09RecoveryInProgress
  ){
    return;
  }


  const itemToUndo =
    lastAdd;


  const undoQuantity =
    Math.max(
      1,
      Number(
        itemToUndo.quantity ??
        1
      )
    );


  const undoTransactionId =
    createTransactionId();


  inventoryWriteInProgress =
    true;


  undoButton.disabled =
    true;


  status.textContent =
    undoQuantity === 1
      ? "Undoing last add..."
      : "Removing " +
        undoQuantity +
        " cards...";


  try{

    await addQuantity(
      ((["mep","asc","f09"].includes(window.SetRegistry.get(itemToUndo.writeTarget?.setId)?.inventoryProtocol)) ? {...itemToUndo.writeTarget,undoOf:itemToUndo.transactionId} : itemToUndo.writeTarget) ||
        window
          .InventoryRequestContract
          .createLegacyWriteTarget(
            itemToUndo.row,
            itemToUndo.variant
          ),
      -undoQuantity,
      undoTransactionId
    );


    lastAdd = null;


    sessionCount =
      Math.max(
        0,
        sessionCount -
        undoQuantity
      );


    sessionCountElement.textContent =
      sessionCount;


    inventoryWriteInProgress =
      false;


    showInventoryToast(
      undoQuantity === 1
        ? "↶ Removed 1 card"
        : "↶ Removed " +
          undoQuantity +
          " cards"
    );


    status.textContent =
      "✓ Last add undone";


    setTimeout(
      ()=>{

        status.textContent =
          "Ready for next card";

      },
      800
    );


  }catch(error){

    console.error(
      error
    );


    inventoryWriteInProgress =
      false;


    undoButton.disabled =
      false;


    status.textContent =
      describeF09WriteFailure(error);
    if(await checkF09PendingOnStartup()){
      status.textContent = "Previous inventory update confirmed. Scan next card.";
      resetInventoryAddControls();
      resetForNextCard();
      updateConfirmAddButton();
      return;
    }


    showInventoryToast(
      "⚠ Check Sheet before retrying"
    );

  }

}



/* =====================================================
   INITIAL QUANTITY STATE
===================================================== */

// inventory.js loads before app.js (which declares ACTIVE_SET).
// Defer the initial render until the later classic scripts have executed.
window.addEventListener('DOMContentLoaded',()=>{
  setInventoryQuantity(1);
  updateConfirmAddButton();
});

// Register recovery immediately; pageshow runs after app.js initializes.
window.addEventListener('pageshow',checkF09PendingOnStartup);
