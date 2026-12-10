const SET_MEGA_EVOLUTION_PROMOS = Object.freeze({
  id: "mega-evolution-promos",
  inventoryProtocol: "mep",
  name: "Mega Evolution Promo Cards",
  setCode: "MEP",
  series: "Mega Evolution",
  officialCode: "MEP",
  datasetId: "mep",
  denominator: null,
  maxCard: 131,
  expectedRecords: 118,
  imageSet: null,
  scriptUrl: MEGA_INVENTORY_SCRIPT_URL,
  inventorySetIdParam: true,
  variants: [],
  dynamicVariants: false,
  schemaPackageUrl:
    RECOGNIZER_URL +
    "/api/v1/sets/mega-evolution-promos/package"
});

SetRegistry.register(
  SET_MEGA_EVOLUTION_PROMOS
);
