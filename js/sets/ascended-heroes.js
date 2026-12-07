const ASCENDED_HEROES = {

  id: "ascended-heroes",

  name: "Ascended Heroes",

  setCode: "ASC",

  series: "Mega Evolution",

  denominator: 217,

  maxCard: 295,

  /*
    Ascended Heroes images come from
    the card data returned by the Sheet.
  */

  imageSet: null,

  scriptUrl:
    "https://script.google.com/a/macros/ikns.edu.bh/s/AKfycbxzaDPrnUX_a8P7UXxAQ-lWCCbJ9RG_kiXzvUfERWk41cCDhdY5yIr8S1PK9CAD10vv/exec",

  /*
    Ascended Heroes uses card-specific
    variant buttons supplied by the Sheet.
  */

  dynamicVariants: true,

  getVariants(card) {

    if (
      card &&
      Array.isArray(card.variants) &&
      card.variants.length > 0
    ) {

      const columns = {normal:7, reverse:8, special:9, holo:10};
      return card.variants.filter(v => v && typeof v === "object" &&
        Object.prototype.hasOwnProperty.call(columns,v.key) &&
        v.column === columns[v.key] && typeof v.label === "string" && v.label.trim());

    }

    return [];

  }

};

SetRegistry.register(
  ASCENDED_HEROES
);
