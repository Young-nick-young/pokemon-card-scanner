const PHANTASMAL_FLAMES = Object.freeze({
  id: "phantasmal-flames",
  inventoryProtocol: "f09",
  name: "Phantasmal Flames",
  setCode: "PFL",
  series: "Mega Evolution",
  officialCode: "ME02",
  datasetId: "me2",
  denominator: 94,
  maxCard: 130,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: ["Normal","Reverse Holo","Holo","Other"],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/phantasmal-flames/package"
});

SetRegistry.register(
  PHANTASMAL_FLAMES
);
