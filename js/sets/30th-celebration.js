const THIRTIETH_CELEBRATION = Object.freeze({
  id: "30th-celebration",
  inventoryProtocol: "f09",
  name: "30th Celebration",
  setCode: "30C",
  series: "Mega Evolution",
  officialCode: "30C",
  datasetId: "me55",
  denominator: 128,
  maxCard: 161,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: ["Normal", "Reverse Holo", "Holo", "Other"],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/30th-celebration/package"
});

SetRegistry.register(
  THIRTIETH_CELEBRATION
);
