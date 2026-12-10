const CHAOS_RISING = Object.freeze({
  id: "chaos-rising",
  inventoryProtocol: "f09",
  name: "Chaos Rising",
  setCode: "CRI",
  series: "Mega Evolution",
  officialCode: "ME04",
  datasetId: "me4",
  denominator: 86,
  maxCard: 122,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: ["Normal","Reverse Holo","Holo","Other"],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/chaos-rising/package"
});

SetRegistry.register(
  CHAOS_RISING
);
