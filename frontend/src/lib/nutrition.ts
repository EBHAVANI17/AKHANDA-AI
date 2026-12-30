import type { NutritionFacts } from "./types";

export type Level = "low" | "moderate" | "high";

/**
 * UK FSA front-of-pack lines per 100 g and per 100 ml: up to the first number is low, from the second is high.
 * The high lines are the ones in backend/app/services/rule_engine.py.
 */
const LINES = {
  sugars_g: { solid: [5, 22.5], liquid: [2.5, 11.25] },
  saturated_fat_g: { solid: [1.5, 5], liquid: [0.75, 2.5] },
  sodium_mg: { solid: [120, 600], liquid: [120, 300] },
} as const;
export type Judged = keyof typeof LINES;
const FIELDS = ["energy_kcal", "carbohydrates_g", "sugars_g", "added_sugars_g", "protein_g", "fat_g", "saturated_fat_g", "sodium_mg", "fiber_g"] as const;

/** Scales a per-serving table to 100 g or ml. Null when the serving size is unknown, so nothing can be compared. */
export function per100(n: NutritionFacts): NutritionFacts | null {
  if (n.basis !== "per_serving") return n;
  const printed = /(\d+(?:\.\d+)?)\s*(g|ml)\b/i.exec(n.serving_size ?? "");
  const amount = n.serving_size_g || Number(printed?.[1]) || 0;
  if (amount <= 0) return null;
  const scaled = { ...n, basis: /\d\s*ml\b/i.test(n.serving_size ?? "") ? ("per_100ml" as const) : ("per_100g" as const) };
  for (const f of FIELDS) {
    const value = n[f];
    if (typeof value === "number") scaled[f] = Math.round((value * 10000) / amount) / 100;
  }
  return scaled;
}

/** How a value stands against the lines, and how full its bar is: a third of the bar for each level. */
export function judge(field: Judged, value: number, basis: NutritionFacts["basis"]): { level: Level; fill: number } {
  const [low, high] = LINES[field][basis === "per_100ml" ? "liquid" : "solid"];
  if (value <= low) return { level: "low", fill: (value / low) * 33 };
  if (value < high) return { level: "moderate", fill: 34 + ((value - low) / (high - low)) * 32 };
  return { level: "high", fill: Math.min(100, 67 + ((value - high) / high) * 33) };
}
