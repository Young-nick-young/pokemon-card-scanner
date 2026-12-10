const ASCENDED_HEROES = {

  id: "ascended-heroes",
  inventoryProtocol: "asc",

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
    MEGA_INVENTORY_SCRIPT_URL,

  /*
    Ascended Heroes uses card-specific
    variant buttons supplied by the Sheet.
  */

  dynamicVariants: true,
  inventorySetIdParam: true,
  canonicalSheetInventory: true,

  getVariants(card) {

    if (
      card &&
      Array.isArray(card.variants) &&
      card.variants.length > 0
    ) {

      return card.variants;

    }

    return [];

  }

};

SetRegistry.register(
  ASCENDED_HEROES
);
