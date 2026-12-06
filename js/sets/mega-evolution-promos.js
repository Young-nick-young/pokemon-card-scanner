const SET_MEGA_EVOLUTION_PROMOS = Object.freeze({
  id: "mega-evolution-promos",
  name: "Mega Evolution Promo Cards",
  setCode: "MEP",
  series: "Mega Evolution",
  officialCode: "MEP",
  datasetId: "mep",
  denominator: null,
  maxCard: 131,
  expectedRecords: 118,
  imageSet: null,
  scriptUrl: "https://script.google.com/a/macros/ikns.edu.bh/s/AKfycbxzaDPrnUX_a8P7UXxAQ-lWCCbJ9RG_kiXzvUfERWk41cCDhdY5yIr8S1PK9CAD10vv/exec",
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
