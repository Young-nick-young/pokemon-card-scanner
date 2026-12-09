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



function loadSheetData(){

  if(
    !ACTIVE_SET ||
    !ACTIVE_SET.scriptUrl
  ){

    sheetReady = false;

    sheetStatus.textContent =
      "Google Sheet not configured for this set";

    console.error(
      "No scriptUrl configured for:",
      ACTIVE_SET
    );

    updateScanButton();

    return;

  }


  const oldScript =
    document.getElementById(
      "sheetJsonp"
    );

  if(oldScript){
    oldScript.remove();
  }


  const script =
    document.createElement(
      "script"
    );

  script.id =
    "sheetJsonp";


  script.src =
    ACTIVE_SET.scriptUrl +
    "?api=cards" +
    "&callback=receiveCards" +
    "&_=" +
    Date.now();


  script.onerror = ()=>{

    sheetReady = false;

    sheetStatus.textContent =
      "Google Sheet connection failed";

    updateScanButton();

  };


  document.body.appendChild(
    script
  );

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
  return ["mega-evolution","phantasmal-flames","perfect-order",
    "chaos-rising","pitch-black","delta-reign","30th-celebration","30th-c"].includes(setId);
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
       !/^f09-[A-Za-z0-9_-]{16,124}$/.test(pending.transactionId)){
      throw new Error("Unconfirmed inventory update: check the previous transaction before adding another card.");
    }
    if(!window.confirm("A previous identical inventory update was not confirmed. Retry that same transaction (not a new Add/Undo)?")){
      throw new Error("Unconfirmed transaction retained.");
    }
    return pending.transactionId;
  }
  window.localStorage.setItem(F09_PENDING_WRITE_KEY,JSON.stringify({fingerprint,transactionId}));
  return transactionId;
}

function completeF09Write(setId,transactionId,result){
  if(!usesF09InventoryProtocol(setId)) return;
  if(!result || result.transactionId !== transactionId){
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

// One-time reconciliation of the independently verified committed Undo.
// Only its exact fingerprint and transaction ID hash can be acknowledged.
// No network request, quantity change or journal mutation.
async function acknowledgeVerifiedF09Undo(){
  const raw=window.localStorage.getItem(F09_PENDING_WRITE_KEY);
  if(!raw) return false;
  try{
    const p=JSON.parse(raw);
    if(typeof p.fingerprint!=="string" || typeof p.transactionId!=="string") return false;
    const bytes=new TextEncoder().encode(JSON.stringify([p.fingerprint,p.transactionId]));
    const digest=await window.crypto.subtle.digest("SHA-256",bytes);
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    if(hash!=="5526820ec11a7e15e15ab1bb52d8d718246ef6904d7ea16d14fff3566964b73a") return false;
    if(window.localStorage.getItem(F09_PENDING_WRITE_KEY)!==raw) return false;
    if(!window.confirm("Your 30th Celebration Undo is already recorded and your quantity is correct. Remove only this confirmed pending record from the phone? No cards will be added or removed.")) return false;
    if(window.localStorage.getItem(F09_PENDING_WRITE_KEY)!==raw) return false;
    window.localStorage.removeItem(F09_PENDING_WRITE_KEY);
    window.alert("Confirmed transaction reconciled. You can continue testing.");
    return true;
  }catch(e){return false;}
}
// Recovery must run on a blocked Add/Undo as well as a fresh page load.
let f09RecoveryInProgress=false;
async function checkF09PendingOnStartup(){
  if(f09RecoveryInProgress) return false;
  f09RecoveryInProgress=true;
  try{
    if(await acknowledgeVerifiedF09Undo()) return true;
    showF09PendingDetails();
    return false;
  }finally{f09RecoveryInProgress=false;}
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
      inventoryWriteInProgress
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
  transactionId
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


      if(writeTarget.setId === "mega-evolution-promos" || usesF09InventoryProtocol(writeTarget.setId)){parameters.set("undoOf",String(writeTarget.undoOf||""));}
      script.src =
        ACTIVE_SET.scriptUrl +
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

async function addQuantity(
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

  const writeSetId=ACTIVE_SET.id;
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


      completeF09Write(writeSetId,safeTransactionId,result);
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
    inventoryWriteInProgress ||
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
      status.textContent = "Previous Undo confirmed. Tap Add again to continue.";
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
    inventoryWriteInProgress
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
      ((["mega-evolution-promos","ascended-heroes"].includes(itemToUndo.writeTarget?.setId) || usesF09InventoryProtocol(itemToUndo.writeTarget?.setId)) ? {...itemToUndo.writeTarget,undoOf:itemToUndo.transactionId} : itemToUndo.writeTarget) ||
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
      status.textContent = "Previous Undo confirmed. Tap Add again to continue.";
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

setInventoryQuantity(
  1
);

updateConfirmAddButton();

// Show retained pending details on reopening without sending a write.
window.addEventListener('pageshow',checkF09PendingOnStartup);
