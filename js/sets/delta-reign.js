const DELTA_REIGN = Object.freeze({
  id: "delta-reign",
  inventoryProtocol: "f09",
  name: "Delta Reign",
  setCode: "DLR",
  series: "Mega Evolution",
  officialCode: "ME06",
  datasetId: "me6",
  denominator: 103,
  maxCard: 141,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: ["Normal", "Reverse Holo", "Holo", "Other"],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/delta-reign/package"
});

SetRegistry.register(
  DELTA_REIGN
);
