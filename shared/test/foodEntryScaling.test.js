import assert from "node:assert/strict";
import test from "node:test";
import { foodEntryGrams, rescaleFoodEntryNutrition } from "../foodEntryScaling.js";

test("foodEntryGrams reads explicitly stored total grams", () => {
  assert.equal(foodEntryGrams({ items: [{ grams: 170, qty: "85g × 2" }] }), 170);
});

test("foodEntryGrams recovers grams from older gram and ounce quantity labels", () => {
  assert.equal(foodEntryGrams({ items: [{ qty: "85g × 2" }] }), 170);
  assert.ok(Math.abs(foodEntryGrams({ items: [{ qty: "2oz" }] }) - 56.699) < 0.001);
});

test("foodEntryGrams returns null when an old quantity cannot be converted reliably", () => {
  assert.equal(foodEntryGrams({ items: [{ qty: "2 tbsp" }] }), null);
  assert.equal(foodEntryGrams({ items: [] }), null);
});

test("rescaleFoodEntryNutrition proportionally updates every nutrient", () => {
  const scaled = rescaleFoodEntryNutrition(
    {
      calories: 100,
      protein_g: 10,
      carbs_g: 20,
      fat_g: 5,
      fiber_g: 4,
      sugar_g: 3,
      sodium_mg: 200,
    },
    50,
    75
  );
  assert.deepEqual(scaled, {
    calories: 150,
    protein_g: 15,
    carbs_g: 30,
    fat_g: 7.5,
    fiber_g: 6,
    sugar_g: 4.5,
    sodium_mg: 300,
  });
});
