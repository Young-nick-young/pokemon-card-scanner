const PITCH_BLACK = Object.freeze({
  id: "pitch-black",
  inventoryProtocol: "f09",
  name: "Pitch Black",
  setCode: "PBL",
  series: "Mega Evolution",
  officialCode: "ME05",
  datasetId: "me5",
  denominator: 84,
  maxCard: 120,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: ["Normal","Reverse Holo","Holo","Other"],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/pitch-black/package"
});

SetRegistry.register(
  PITCH_BLACK
);
