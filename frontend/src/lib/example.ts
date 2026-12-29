import type { ProductData } from "./types";

/** A real back label as our photo reader read it, without the maker's name, for visitors with no pack in hand. */
export const EXAMPLE_PACK: ProductData = {
  source: "sarvam_vision",
  kind: "food",
  product_name: "Cashew biscuits",
  ingredients_text:
    "Whole Wheat Flour (Atta), Edible Vegetable Oil (Rice Bran), Sugar, Cashew Bits (6%), Milk Solids, Custard Powder [Food Colours (INS 102, INS 110, INS 124), Nature Identical Flavouring Substance], Leavening Agents (INS 503 ii, INS 500 ii), Baking Powder, Invert Syrup, Emulsifier (INS 322 from Soy), Iodised Salt, Natural, Nature Identical & Artificial (Vanillin, Milk) Flavouring Substances.",
  allergen_statement: "Contains Wheat, Milk, Soy and Nut",
  additives_tags: ["INS 102", "INS 110", "INS 124", "INS 503 ii", "INS 500 ii", "INS 322"],
  nutrition: {
    basis: "per_100g",
    energy_kcal: 535.9,
    carbohydrates_g: 58.39,
    sugars_g: 21.31,
    added_sugars_g: 19.72,
    protein_g: 7.05,
    fat_g: 30.98,
    saturated_fat_g: 7.23,
    sodium_mg: 79.66,
    fiber_g: 2.34,
    serving_size: "13.5 g",
    serving_size_g: 13.5,
  },
  vision_segments: [],
};
