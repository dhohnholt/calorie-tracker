import { Router } from "express";
import { db } from "../db.js";
import { isNonNegativeFiniteNumber } from "../../../shared/validation.js";

const router = Router();
const NUTRIENT_FIELDS = [
  "calories",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "sodium_mg",
];

function normalize(body) {
  return {
    name: typeof body.name === "string" ? body.name.trim() : "",
    notes: typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null,
    serving_label:
      typeof body.serving_label === "string" && body.serving_label.trim()
        ? body.serving_label.trim()
        : "1 serving",
    ...Object.fromEntries(NUTRIENT_FIELDS.map((field) => [field, Number(body[field] ?? 0)])),
  };
}

function validate(food) {
  const errors = [];
  if (!food.name) errors.push("name is required");
  if (food.name.length > 200) errors.push("name must be 200 characters or fewer");
  if (food.notes && food.notes.length > 1000) errors.push("notes must be 1000 characters or fewer");
  if (food.serving_label.length > 100) errors.push("serving_label must be 100 characters or fewer");
  for (const field of NUTRIENT_FIELDS) {
    if (!isNonNegativeFiniteNumber(food[field])) {
      errors.push(`${field} must be a nonnegative finite number`);
    }
  }
  return errors;
}

router.get("/", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM my_foods WHERE profile_id = ? ORDER BY name COLLATE NOCASE ASC")
    .all(req.profileId);
  res.json(rows);
});

router.post("/", (req, res) => {
  const food = normalize(req.body);
  const errors = validate(food);
  if (errors.length) return res.status(400).json({ error: errors.join("; ") });

  const now = new Date().toISOString();
  try {
    const result = db
      .prepare(
        `INSERT INTO my_foods
          (profile_id, name, notes, serving_label, calories, protein_g, carbs_g, fat_g,
           fiber_g, sugar_g, sodium_mg, created_at, updated_at)
         VALUES
          (@profile_id, @name, @notes, @serving_label, @calories, @protein_g, @carbs_g, @fat_g,
           @fiber_g, @sugar_g, @sodium_mg, @created_at, @updated_at)`
      )
      .run({ ...food, profile_id: req.profileId, created_at: now, updated_at: now });
    const row = db.prepare("SELECT * FROM my_foods WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json(row);
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "A My Food item with that name already exists" });
    }
    throw error;
  }
});

router.put("/:id", (req, res) => {
  const existing = db
    .prepare("SELECT * FROM my_foods WHERE id = ? AND profile_id = ?")
    .get(req.params.id, req.profileId);
  if (!existing) return res.status(404).json({ error: "not found" });

  const food = normalize({ ...existing, ...req.body });
  const errors = validate(food);
  if (errors.length) return res.status(400).json({ error: errors.join("; ") });

  try {
    db.prepare(
      `UPDATE my_foods SET
        name = @name, notes = @notes, serving_label = @serving_label,
        calories = @calories, protein_g = @protein_g, carbs_g = @carbs_g,
        fat_g = @fat_g, fiber_g = @fiber_g, sugar_g = @sugar_g,
        sodium_mg = @sodium_mg, updated_at = @updated_at
       WHERE id = @id AND profile_id = @profile_id`
    ).run({
      ...food,
      id: Number(req.params.id),
      profile_id: req.profileId,
      updated_at: new Date().toISOString(),
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "A My Food item with that name already exists" });
    }
    throw error;
  }

  const row = db.prepare("SELECT * FROM my_foods WHERE id = ?").get(req.params.id);
  res.json(row);
});

router.delete("/:id", (req, res) => {
  const result = db
    .prepare("DELETE FROM my_foods WHERE id = ? AND profile_id = ?")
    .run(req.params.id, req.profileId);
  if (!result.changes) return res.status(404).json({ error: "not found" });
  res.status(204).end();
});

export default router;
