const RECOGNIZER_URL =
  "https://pokemon-card-recognizer.onrender.com";


/*
  SET SELECTION

  Use the last set selected in the scanner.
  If none has been selected yet, start with Ascended Heroes.

  The shared set selector validates this ID against
  the registered set catalogue before use.
*/

const DEFAULT_SET_ID =
  "ascended-heroes";

const SAVED_SET_ID =
  localStorage.getItem(
    "tcgScannerActiveSet"
  );

const ACTIVE_SET_ID =
  SAVED_SET_ID ||
  DEFAULT_SET_ID;

window.ScannerSetSelection =
  Object.freeze({
    defaultSetId: DEFAULT_SET_ID,
    activeSetId: ACTIVE_SET_ID
  });


/*
  Shared scanner image settings
*/

const UPLOAD_WIDTH = 360;
const UPLOAD_HEIGHT = 483;

// One existing Mega Evolution deployment, shared by its inventory sets.
const MEGA_INVENTORY_SCRIPT_URL = "https://script.google.com/a/macros/ikns.edu.bh/s/AKfycbxzaDPrnUX_a8P7UXxAQ-lWCCbJ9RG_kiXzvUfERWk41cCDhdY5yIr8S1PK9CAD10vv/exec";
