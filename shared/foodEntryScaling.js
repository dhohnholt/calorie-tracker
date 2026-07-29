import { OZ_TO_G } from "./nutritionScaling.js";

const NUTRITION_FIELDS = [
  "calories",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "sodium_mg",
];

// New entries store grams directly. For older entries, recover total grams
// from quantity labels such as "85g", "3.5oz", or "85g × 2".
export function foodEntryGrams(entry) {
  const item = entry?.items?.[0];
  if (!item) return null;
  if (Number.isFinite(Number(item.grams)) && Number(item.grams) > 0) {
    return Number(item.grams);
  }

  const match = String(item.qty || "")
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*(g|oz)(?:\s*[×x]\s*(\d+(?:\.\d+)?))?$/i);
  if (!match) return null;

  const amount = Number(match[1]);
  const unitFactor = match[2].toLowerCase() === "oz" ? OZ_TO_G : 1;
  const servings = match[3] ? Number(match[3]) : 1;
  return amount * unitFactor * servings;
}

export function rescaleFoodEntryNutrition(entry, previousGrams, nextGrams) {
  const factor = nextGrams / previousGrams;
  return Object.fromEntries(
    NUTRITION_FIELDS.map((field) => [field, (Number(entry[field]) || 0) * factor])
  );
}
